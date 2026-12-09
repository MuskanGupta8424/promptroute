
import crypto from 'node:crypto';
import { sql } from './db';
import { computeInitials, hashPassword } from './auth';
import { createDefaultRagDocument } from './rag';
import {
  CacheStatus,
  ChatMessage,
  ChatThread,
  InteractionLog,
  ModelId,
  RagDocument,
  UsageStatsSummary,
  UserAccount,
  UserPreferences,
} from './types';
import { redis } from './redis';

interface StoredUser extends UserAccount {
  passwordHash: string;
}

interface CacheEntry {
  key: string;
  model: ModelId;
  response: string;
  inputTokens: number;
  outputTokens: number;
  expiresAt: number;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  initials: string;
  password_hash: string;
  preferences: UserPreferences | string;
}

interface ChatRow {
  id: string;
  numeric_id: number | string;
  title: string;
  chat_group: 'today' | 'week';
  updated_at: Date | string;
  model: string;
}

interface MessageRow {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  created_at: Date | string;
  timestamp_label: string;
  metadata: Record<string, unknown> | string | null;
}

interface LogRow {
  id: string;
  log_number: number | string;
  prompt_hash: string;
  model: string;
  cache_status: CacheStatus;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number;
  created_at: Date | string;
}

interface DocumentRow {
  id: string;
  filename: string;
  size_bytes: number | string;
  chunk_count: number;
  embedding_dim: number;
  chunks: RagDocument['chunks'] | string;
  uploaded_at: Date | string;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  defaultModel: 'gpt-4o-mini',
  tone: 'technical',
  language: 'en',
  enableCache: true,
  enableFallback: true,
  theme: 'light',
};

function parseJson<T>(value: T | string): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

function toPublicUser(row: UserRow): UserAccount {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    initials: row.initials,
    preferences: parseJson(row.preferences),
  };
}

function toStoredUser(row: UserRow): StoredUser {
  return {
    ...toPublicUser(row),
    passwordHash: row.password_hash,
  };
}

function toChatMessage(row: MessageRow): ChatMessage {
  const metadata = row.metadata ? parseJson(row.metadata) : {};

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    model: row.model as ChatMessage['model'],
    createdAt: new Date(row.created_at).toISOString(),
    timestampLabel: row.timestamp_label,
    cacheStatus: metadata.cacheStatus as CacheStatus | undefined,
    latencyMs: metadata.latencyMs as number | undefined,
    cacheKey: metadata.cacheKey as string | undefined,
    inputTokens: metadata.inputTokens as number | undefined,
    outputTokens: metadata.outputTokens as number | undefined,
    ttlSeconds: metadata.ttlSeconds as number | undefined,
    ragFilename: metadata.ragFilename as string | undefined,
    ragChunkCount: metadata.ragChunkCount as number | undefined,
    feedback: metadata.feedback as 'up' | 'down' | null | undefined,
  };
}

function toInteractionLog(row: LogRow): InteractionLog {
  return {
    id: row.id,
    logNumber: Number(row.log_number),
    promptHash: row.prompt_hash,
    model: row.model,
    cacheStatus: row.cache_status,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    latencyMs: row.latency_ms,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toRagDocument(row: DocumentRow): RagDocument {
  return {
    id: row.id,
    filename: row.filename,
    sizeBytes: Number(row.size_bytes),
    chunkCount: row.chunk_count,
    embeddingDim: row.embedding_dim,
    chunks: parseJson(row.chunks),
    uploadedAt: new Date(row.uploaded_at).toISOString(),
  };
}

function getTimestampLabel(date: string): string {
  return new Date(date).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function buildCacheKey(
  model: ModelId,
  prompt: string
): { fullKey: string; shortHash: string } {
  const normalized = prompt.trim().toLowerCase();
  const digest = crypto.createHash('sha256').update(normalized).digest('hex');

  return {
    fullKey: `cache:${model}:${digest.slice(0, 12)}`,
    shortHash: digest.slice(0, 12),
  };
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 4));
}

// USERS

export async function getPublicUser(
  userId: string
): Promise<UserAccount | null> {
  const rows = await sql`
    SELECT id, name, email, initials, password_hash, preferences
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;

  return rows.length ? toPublicUser(rows[0] as unknown as UserRow) : null;
}

export async function findUserByEmail(
  email: string
): Promise<StoredUser | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const rows = await sql`
    SELECT id, name, email, initials, password_hash, preferences
    FROM users
    WHERE LOWER(email) = ${normalizedEmail}
    LIMIT 1
  `;

  return rows.length ? toStoredUser(rows[0] as unknown as UserRow) : null;
}

export async function getStoredUserById(
  userId: string
): Promise<StoredUser | null> {
  const rows = await sql`
    SELECT id, name, email, initials, password_hash, preferences
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;

  return rows.length ? toStoredUser(rows[0] as unknown as UserRow) : null;
}

export async function createUserAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<UserAccount> {
  const id = `user-${crypto.randomUUID()}`;
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();
  const initials = computeInitials(name);
  const passwordHash = hashPassword(params.password);

  const rows = await sql`
    INSERT INTO users (
      id, name, email, initials, password_hash, preferences
    )
    VALUES (
      ${id},
      ${name},
      ${email},
      ${initials},
      ${passwordHash},
      ${JSON.stringify(DEFAULT_PREFERENCES)}::jsonb
    )
    RETURNING id, name, email, initials, password_hash, preferences
  `;

  return toPublicUser(rows[0] as unknown as UserRow);
}

export async function updateUserPreferences(
  userId: string,
  prefs: Partial<UserPreferences>
): Promise<UserAccount> {
  const existing = await getPublicUser(userId);

  if (!existing) {
    throw new Error('User not found.');
  }

  const updatedPreferences = {
    ...existing.preferences,
    ...prefs,
  };

  const rows = await sql`
    UPDATE users
    SET preferences = ${JSON.stringify(updatedPreferences)}::jsonb
    WHERE id = ${userId}
    RETURNING id, name, email, initials, password_hash, preferences
  `;

  if (!rows.length) {
    throw new Error('Unable to update user preferences.');
  }

  return toPublicUser(rows[0] as unknown as UserRow);
}

// CHATS AND MESSAGES

async function getMessagesForChat(chatId: string): Promise<ChatMessage[]> {
  const rows = await sql`
    SELECT id, role, content, model, created_at, timestamp_label, metadata
    FROM messages
    WHERE chat_id = ${chatId}
    ORDER BY created_at ASC
  `;

  return rows.map((row) => toChatMessage(row as unknown as MessageRow));
}

export async function listUserChats(
  userId: string
): Promise<ChatThread[]> {
  const chatRows = await sql`
    SELECT id, numeric_id, title, chat_group, updated_at, model
    FROM chats
    WHERE user_id = ${userId}
    ORDER BY updated_at DESC
  `;

  const chats: ChatThread[] = [];

  for (const rawRow of chatRows) {
    const row = rawRow as unknown as ChatRow;

    chats.push({
      id: row.id,
      numericId: Number(row.numeric_id),
      title: row.title,
      group: row.chat_group,
      updatedAt: new Date(row.updated_at).toISOString(),
      model: row.model as ModelId,
      messages: await getMessagesForChat(row.id),
    });
  }

  return chats;
}

export async function getUserChat(
  userId: string,
  chatId: string
): Promise<ChatThread | null> {
  const rows = await sql`
    SELECT id, numeric_id, title, chat_group, updated_at, model
    FROM chats
    WHERE id = ${chatId} AND user_id = ${userId}
    LIMIT 1
  `;

  if (!rows.length) return null;

  const row = rows[0] as unknown as ChatRow;

  return {
    id: row.id,
    numericId: Number(row.numeric_id),
    title: row.title,
    group: row.chat_group,
    updatedAt: new Date(row.updated_at).toISOString(),
    model: row.model as ModelId,
    messages: await getMessagesForChat(row.id),
  };
}

export async function createUserChat(
  userId: string,
  title?: string,
  model?: ModelId
): Promise<ChatThread> {
  const user = await getPublicUser(userId);

  if (!user) {
    throw new Error('User not found.');
  }

  const id = `chat-${crypto.randomUUID()}`;
  const selectedModel = model || user.preferences.defaultModel;
  const chatTitle = title?.trim() || 'New PromptRoute conversation';

  const rows = await sql`
    INSERT INTO chats (id, user_id, title, chat_group, model)
    VALUES (
      ${id},
      ${userId},
      ${chatTitle},
      'today',
      ${selectedModel}
    )
    RETURNING id, numeric_id, title, chat_group, updated_at, model
  `;

  const row = rows[0] as unknown as ChatRow;

  return {
    id: row.id,
    numericId: Number(row.numeric_id),
    title: row.title,
    group: row.chat_group,
    updatedAt: new Date(row.updated_at).toISOString(),
    model: row.model as ModelId,
    messages: [],
  };
}

export async function appendMessagesToChat(
  userId: string,
  chatId: string,
  userMessage: ChatMessage,
  assistantMessage: ChatMessage
): Promise<ChatThread> {
  let thread = await getUserChat(userId, chatId);

  if (!thread) {
    thread = await createUserChat(
      userId,
      userMessage.content.slice(0, 48),
      userMessage.model as ModelId
    );
  }

  let title = thread.title;

  if (
    thread.messages.length === 0 &&
    title === 'New PromptRoute conversation'
  ) {
    const cleanTitle = userMessage.content.replace(/\s+/g, ' ').trim();
    title =
      cleanTitle.length > 48
        ? `${cleanTitle.slice(0, 45)}...`
        : cleanTitle || title;
  }

  await sql`
    INSERT INTO messages (
      id, chat_id, role, content, model,
      created_at, timestamp_label, metadata
    )
    VALUES (
      ${userMessage.id},
      ${thread.id},
      ${userMessage.role},
      ${userMessage.content},
      ${userMessage.model},
      ${userMessage.createdAt},
      ${userMessage.timestampLabel || getTimestampLabel(userMessage.createdAt)},
      ${JSON.stringify({
        cacheStatus: userMessage.cacheStatus,
        latencyMs: userMessage.latencyMs,
        cacheKey: userMessage.cacheKey,
        inputTokens: userMessage.inputTokens,
        outputTokens: userMessage.outputTokens,
        ttlSeconds: userMessage.ttlSeconds,
        ragFilename: userMessage.ragFilename,
        ragChunkCount: userMessage.ragChunkCount,
        feedback: userMessage.feedback,
      })}::jsonb
    )
  `;

  await sql`
    INSERT INTO messages (
      id, chat_id, role, content, model,
      created_at, timestamp_label, metadata
    )
    VALUES (
      ${assistantMessage.id},
      ${thread.id},
      ${assistantMessage.role},
      ${assistantMessage.content},
      ${assistantMessage.model},
      ${assistantMessage.createdAt},
      ${assistantMessage.timestampLabel || getTimestampLabel(assistantMessage.createdAt)},
      ${JSON.stringify({
        cacheStatus: assistantMessage.cacheStatus,
        latencyMs: assistantMessage.latencyMs,
        cacheKey: assistantMessage.cacheKey,
        inputTokens: assistantMessage.inputTokens,
        outputTokens: assistantMessage.outputTokens,
        ttlSeconds: assistantMessage.ttlSeconds,
        ragFilename: assistantMessage.ragFilename,
        ragChunkCount: assistantMessage.ragChunkCount,
        feedback: assistantMessage.feedback,
      })}::jsonb
    )
  `;

  await sql`
    UPDATE chats
    SET title = ${title},
        model = ${userMessage.model},
        updated_at = NOW(),
        chat_group = 'today'
    WHERE id = ${thread.id} AND user_id = ${userId}
  `;

  const updatedThread = await getUserChat(userId, thread.id);

  if (!updatedThread) {
    throw new Error('Chat could not be loaded after saving messages.');
  }

  return updatedThread;
}

export async function updateMessageFeedback(
  userId: string,
  chatId: string,
  messageId: string,
  feedback: 'up' | 'down' | null
): Promise<ChatMessage | null> {
  const rows = await sql`
    UPDATE messages AS m
    SET metadata = COALESCE(m.metadata, '{}'::jsonb)
      || jsonb_build_object('feedback', ${feedback}::text)
    FROM chats AS c
    WHERE m.chat_id = c.id
      AND c.user_id = ${userId}
      AND c.id = ${chatId}
      AND m.id = ${messageId}
    RETURNING
      m.id, m.role, m.content, m.model,
      m.created_at, m.timestamp_label, m.metadata
  `;

  return rows.length
    ? toChatMessage(rows[0] as unknown as MessageRow)
    : null;
}

// lib/server-store.ts

export async function deleteUserChat(
  userId: string,
  chatId: string
): Promise<boolean> {
  try {
    // 1. Logs delete karne ki koshish karein (agar column exist karta hai toh)
    try {
      await sql`
        DELETE FROM interaction_logs
        WHERE chat_id = ${chatId}
      `;
    } catch (logError) {
      // Agar chat_id column nahi hai, toh warning dekar aage badh jayein
      console.warn('Could not delete interaction logs (schema mismatch):', logError);
    }

    // 2. Ab chat delete karein (Cascade se messages apne aap delete ho jayenge)
    const rows = await sql`
      DELETE FROM chats
      WHERE id = ${chatId} AND user_id = ${userId}
      RETURNING id
    `;

    return rows.length > 0;
  } catch (error) {
    console.error('Failed to delete chat:', error);
    throw error;
  }
}

// PROMPT CACHE

export async function lookupPromptCache(
  model: ModelId,
  prompt: string
): Promise<CacheEntry | null> {
  const { fullKey } = buildCacheKey(model, prompt);

  try {
    // 🚀 Fetch from Redis
    const cached = await redis.get<CacheEntry>(fullKey);
    return cached || null;
  } catch (error) {
    console.warn('Redis cache lookup failed:', error);
    return null; // Fallback gracefully if Redis is down
  }
}

export async function writePromptCache(params: {
  model: ModelId;
  prompt: string;
  response: string;
  inputTokens: number;
  outputTokens: number;
  ttlSeconds?: number;
}): Promise<string> {
  const { fullKey } = buildCacheKey(params.model, params.prompt);
  const ttl = Math.max(1, params.ttlSeconds ?? 3600);

  const cacheEntry: CacheEntry = {
    key: fullKey,
    model: params.model,
    response: params.response,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    expiresAt: Date.now() + ttl * 1000,
  };

  try {
    // 🚀 Save to Redis with auto-expiration (TTL)
    await redis.set(fullKey, cacheEntry, { ex: ttl });
  } catch (error) {
    console.warn('Redis cache write failed:', error);
  }

  return fullKey;
}

// INTERACTION LOGS
export async function recordInteractionLog(params: {
  userId: string;
  chatId: string;
  promptHash: string;
  model: string;
  cacheStatus: CacheStatus;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}): Promise<InteractionLog> {
  const id = `log-${crypto.randomUUID()}`;

  // 🛑 Notice: No JS comments inside the backticks!
  const rows = await sql`
    INSERT INTO interaction_logs (
      id, user_id, chat_id, prompt_hash, model, cache_status,
      input_tokens, output_tokens, latency_ms
    )
    VALUES (
      ${id},
      ${params.userId},
      ${params.chatId},
      ${params.promptHash},
      ${params.model},
      ${params.cacheStatus},
      ${params.inputTokens},
      ${params.outputTokens},
      ${params.latencyMs}
    )
    RETURNING
      id, log_number, prompt_hash, model, cache_status,
      input_tokens, output_tokens, latency_ms, created_at
  `;

  return toInteractionLog(rows[0] as unknown as LogRow);
}

// RAG DOCUMENTS
export async function saveRagDocument(
  doc: RagDocument
): Promise<RagDocument> {
  await sql`
    INSERT INTO rag_documents (
      id, filename, size_bytes, chunk_count,
      embedding_dim, chunks, uploaded_at
    )
    VALUES (
      ${doc.id},
      ${doc.filename},
      ${doc.sizeBytes},
      ${doc.chunkCount},
      ${doc.embeddingDim},
      ${JSON.stringify(doc.chunks)}::jsonb,
      ${doc.uploadedAt}
    )
    ON CONFLICT (id)
    DO UPDATE SET
      filename = EXCLUDED.filename,
      size_bytes = EXCLUDED.size_bytes,
      chunk_count = EXCLUDED.chunk_count,
      embedding_dim = EXCLUDED.embedding_dim,
      chunks = EXCLUDED.chunks,
      uploaded_at = EXCLUDED.uploaded_at
  `;

  return doc;
}

export async function getRagDocument(
  docId?: string | null
): Promise<RagDocument> {
  const requestedId = docId || 'doc-promptroute-arch';

  const rows = await sql`
    SELECT id, filename, size_bytes, chunk_count,
           embedding_dim, chunks, uploaded_at
    FROM rag_documents
    WHERE id = ${requestedId}
    LIMIT 1
  `;

  if (rows.length) {
    return toRagDocument(rows[0] as unknown as DocumentRow);
  }

  // 🛑 NEW FIX: If a specific document was requested but not found, throw an error.
  // Do not silently fall back to the default PDF.
  if (docId && docId !== 'doc-promptroute-arch') {
    throw new Error(
      `RAG document "${docId}" not found in database. Did the upload API save it?`
    );
  }

  // Only fall back to creating the default if no specific ID was requested
  const defaultDocument = createDefaultRagDocument();
  await saveRagDocument(defaultDocument);

  return defaultDocument;
}

export async function listRagDocuments(): Promise<Partial<RagDocument>[]> {
  const rows = await sql`
    SELECT id, filename, chunk_count, uploaded_at 
    FROM rag_documents 
    ORDER BY uploaded_at DESC
  `;
  return rows.map((row) => ({
    id: row.id,
    filename: row.filename,
    chunkCount: row.chunk_count,
    uploadedAt: new Date(row.uploaded_at).toISOString(),
  }));
}

export async function deleteRagDocument(docId: string): Promise<boolean> {
  const rows = await sql`
    DELETE FROM rag_documents
    WHERE id = ${docId}
    RETURNING id
  `;
  return rows.length > 0;
}
// USAGE ANALYTICS
export async function getUsageStatsSummary(
  range: '7d' | '30d' | '24h'
): Promise<UsageStatsSummary> {
  const now = Date.now();

  const durationMs =
    range === '24h'
      ? 24 * 60 * 60 * 1000
      : range === '7d'
        ? 7 * 24 * 60 * 60 * 1000
        : 30 * 24 * 60 * 60 * 1000;

  const start = new Date(now - durationMs);
  const previousStart = new Date(now - durationMs * 2);

  const rows = await sql`
    SELECT
      id, log_number, prompt_hash, model, cache_status,
      input_tokens, output_tokens, latency_ms, created_at
    FROM interaction_logs
    WHERE created_at >= ${start.toISOString()}
    ORDER BY created_at DESC
  `;

  const previousRows = await sql`
    SELECT COUNT(*)::int AS total
    FROM interaction_logs
    WHERE created_at >= ${previousStart.toISOString()}
      AND created_at < ${start.toISOString()}
  `;

  const logs = rows.map((row) =>
    toInteractionLog(row as unknown as LogRow)
  );

  const totalRequests = logs.length;
  const cacheHits = logs.filter((log) => log.cacheStatus === 'HIT').length;
  const cacheMisses = totalRequests - cacheHits;
  const fallbackTriggers = logs.filter(
    (log) => log.cacheStatus === 'FALLBACK'
  ).length;

  const average = (values: number[]) =>
    values.length
      ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
      : 0;

  const hitLogs = logs.filter((log) => log.cacheStatus === 'HIT');

  const previousTotal = Number(previousRows[0]?.total || 0);
  const requestsDeltaPct =
    previousTotal === 0
      ? totalRequests === 0
        ? '0%'
        : 'N/A'
      : `${(((totalRequests - previousTotal) / previousTotal) * 100).toFixed(1)}%`;

  const bucketCount = range === '24h' ? 6 : range === '7d' ? 7 : 4;
  const bucketDuration = durationMs / bucketCount;

  const labels =
    range === '24h'
      ? ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00']
      : range === '7d'
        ? Array.from({ length: 7 }, (_, index) => {
            const date = new Date(start.getTime() + index * bucketDuration);
            return date.toLocaleDateString('en-US', { weekday: 'short' });
          })
        : ['Period 1', 'Period 2', 'Period 3', 'Period 4'];

  const hits = Array(bucketCount).fill(0) as number[];
  const misses = Array(bucketCount).fill(0) as number[];

  for (const log of logs) {
    const elapsed = new Date(log.createdAt).getTime() - start.getTime();
    const index = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(elapsed / bucketDuration))
    );

    if (log.cacheStatus === 'HIT') {
      hits[index]++;
    } else {
      misses[index]++;
    }
  }

  const modelStats = new Map<string, { count: number; latency: number }>();

  for (const log of logs) {
    const current = modelStats.get(log.model) || { count: 0, latency: 0 };
    current.count++;
    current.latency += log.latencyMs;
    modelStats.set(log.model, current);
  }

  const modelLabels = Array.from(modelStats.keys());
  const usageValues = modelLabels.map(
    (model) => modelStats.get(model)!.count
  );
  const latencyValues = modelLabels.map((model) => {
    const stat = modelStats.get(model)!;
    return Math.round(stat.latency / stat.count);
  });

  return {
    range,
    totalRequests,
    requestsDeltaPct,
    cacheHitRate:
      totalRequests > 0
        ? Number(((cacheHits / totalRequests) * 100).toFixed(1))
        : 0,
    cacheHits,
    cacheMisses,
    avgLatencyMs: average(logs.map((log) => log.latencyMs)),
    avgHitLatencyMs: average(hitLogs.map((log) => log.latencyMs)),
    fallbackTriggers,
    fallbackRate:
      totalRequests > 0
        ? Number(((fallbackTriggers / totalRequests) * 100).toFixed(2))
        : 0,
    requestsPerDay: {
      labels,
      hits,
      misses,
    },
    latencyPerModel: {
      labels: modelLabels,
      values: latencyValues,
    },
    usagePerModel: {
      labels: modelLabels,
      values: usageValues,
    },
    recentLogs: logs.slice(0, 8),
  };
}
