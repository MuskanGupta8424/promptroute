import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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

interface PersistedState {
  users: Record<string, StoredUser>;
  chatsByUser: Record<string, ChatThread[]>;
  logs: InteractionLog[];
  cache: Record<string, CacheEntry>;
  documents: Record<string, RagDocument>;
  nextLogNumber: number;
  nextChatNumericId: number;
}

const STATE_FILE = path.join('/tmp', 'promptroute-state-v1.json');

export function buildCacheKey(model: ModelId, prompt: string): {
  fullKey: string;
  shortHash: string;
} {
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

function createInitialChats(): ChatThread[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pg-index',
      numericId: 12,
      title: 'PostgreSQL index tuning for interaction_logs',
      group: 'today',
      updatedAt: now,
      model: 'gpt-4o-mini',
      messages: [
        {
          id: 'msg-pg-1',
          role: 'user',
          content: 'How should I index interaction_logs in PostgreSQL for fast daily cache-hit queries?',
          model: 'gpt-4o-mini',
          createdAt: now,
          timestampLabel: '21:42',
        },
        {
          id: 'msg-pg-2',
          role: 'assistant',
          content:
            'For the admin dashboard\'s daily requests and cache-hit rate aggregations, add a composite B-tree index with `created_at` as the leading key and `cache_hit` included so PostgreSQL can satisfy `GET /api/stats/summary` via an index-only scan.\n\n```sql\n-- sql · schema.sql\nCREATE INDEX idx_logs_created_cache\n  ON interaction_logs (created_at DESC)\n  INCLUDE (cache_hit, model, latency_ms);\n```',
          model: 'gpt-4o-mini',
          createdAt: now,
          timestampLabel: '21:42',
          cacheStatus: 'HIT',
          latencyMs: 14,
          cacheKey: 'cache:gpt-4o-mini:9f82a1c4e8b0',
          inputTokens: 34,
          outputTokens: 0,
          ttlSeconds: 3600,
          feedback: null,
        },
        {
          id: 'msg-pg-3',
          role: 'user',
          content: 'Show how router.service.js normalizes and hashes prompts before checking Redis.',
          model: 'gpt-4o-mini',
          createdAt: now,
          timestampLabel: '21:44',
        },
        {
          id: 'msg-pg-4',
          role: 'assistant',
          content:
            'Before calling the LLM provider, `hash.js` trims whitespace and lowercases the prompt so minor casing differences still share a Redis entry. If a PDF document is attached, the router skips Redis and forwards directly to the FastAPI RAG pipeline.\n\n```javascript\n// javascript · utils/hash.js\nconst crypto = require(\'crypto\');\n\nfunction buildCacheKey(model, prompt) {\n  const normalized = prompt.trim().toLowerCase();\n  const digest = crypto.createHash(\'sha256\').update(normalized).digest(\'hex\');\n  return `cache:${model}:${digest}`;\n}\n```',
          model: 'gpt-4o-mini',
          createdAt: now,
          timestampLabel: '21:44',
          cacheStatus: 'MISS',
          latencyMs: 742,
          cacheKey: 'cache:gpt-4o-mini:e3b0c44298fc',
          inputTokens: 48,
          outputTokens: 318,
          ttlSeconds: 3600,
          feedback: null,
        },
      ],
    },
    {
      id: 'sse-hooks',
      numericId: 11,
      title: 'React SSE stream cleanup',
      group: 'today',
      updatedAt: now,
      model: 'claude-3.5-sonnet',
      messages: [
        {
          id: 'msg-sse-1',
          role: 'user',
          content: 'How should useStreamChat clean up an active ReadableStream when a component unmounts?',
          model: 'claude-3.5-sonnet',
          createdAt: now,
          timestampLabel: '18:15',
        },
        {
          id: 'msg-sse-2',
          role: 'assistant',
          content:
            'Attach an `AbortController` to every `fetch("/api/chat")` call and store it in a `useRef`. Call `controllerRef.current?.abort()` inside the `useEffect` cleanup and ignore `AbortError` exceptions in your catch handler.\n\n```typescript\nconst controller = new AbortController();\nconst res = await fetch(\'/api/chat\', {\n  method: \'POST\',\n  signal: controller.signal,\n  body: JSON.stringify(payload),\n});\n```',
          model: 'claude-3.5-sonnet',
          createdAt: now,
          timestampLabel: '18:15',
          cacheStatus: 'MISS',
          latencyMs: 684,
          cacheKey: 'cache:claude-3.5-sonnet:4c18ab90de11',
          inputTokens: 42,
          outputTokens: 194,
          ttlSeconds: 3600,
          feedback: 'up',
        },
      ],
    },
    {
      id: 'rag-pdf',
      numericId: 10,
      title: 'PDF RAG MiniLM chunking',
      group: 'week',
      updatedAt: now,
      model: 'rag-minilm',
      messages: [
        {
          id: 'msg-rag-1',
          role: 'user',
          content: 'What chunk size and overlap work best for all-MiniLM-L6-v2 on technical PDFs?',
          model: 'rag-minilm',
          createdAt: now,
          timestampLabel: 'Tue',
        },
        {
          id: 'msg-rag-2',
          role: 'assistant',
          content:
            'Because `all-MiniLM-L6-v2` has a 256-word-piece sequence limit and outputs 384-dimensional vectors, keep chunks around 450 characters (~90–110 tokens) with a 60-character overlap so code signatures and sentence boundaries stay intact.',
          model: 'rag-minilm',
          createdAt: now,
          timestampLabel: 'Tue',
          cacheStatus: 'BYPASS',
          latencyMs: 510,
          cacheKey: 'rag:doc-promptroute-arch:4a71d9c022be',
          inputTokens: 612,
          outputTokens: 240,
          ragFilename: 'PromptRoute_Architecture.pdf',
          ragChunkCount: 24,
          feedback: null,
        },
      ],
    },
    {
      id: 'redis-sha',
      numericId: 9,
      title: 'Redis SHA-256 key format',
      group: 'week',
      updatedAt: now,
      model: 'o3-mini',
      messages: [
        {
          id: 'msg-redis-1',
          role: 'user',
          content: 'Why namespace Redis keys by model prefix before the SHA-256 prompt digest?',
          model: 'o3-mini',
          createdAt: now,
          timestampLabel: 'Mon',
        },
        {
          id: 'msg-redis-2',
          role: 'assistant',
          content:
            'Prefixing with `cache:<model>:<sha256>` prevents cross-tier cache collisions when switching between `gpt-4o-mini` and `o3-mini` on the same prompt, and allows targeted pattern invalidation per provider.',
          model: 'o3-mini',
          createdAt: now,
          timestampLabel: 'Mon',
          cacheStatus: 'HIT',
          latencyMs: 11,
          cacheKey: 'cache:o3-mini:8e91f0201b33',
          inputTokens: 29,
          outputTokens: 0,
          ttlSeconds: 3600,
          feedback: null,
        },
      ],
    },
  ];
}

function createInitialState(): PersistedState {
  const defaultPrefs: UserPreferences = {
    defaultModel: 'gpt-4o-mini',
    tone: 'technical',
    language: 'en',
    enableCache: true,
    enableFallback: true,
    theme: 'light',
  };

  const maya: StoredUser = {
    id: 'user-maya',
    name: 'Maya Lin',
    email: 'maya.lin@promptroute.dev',
    initials: 'ML',
    passwordHash: hashPassword('promptroute123'),
    preferences: defaultPrefs,
  };

  const defaultDoc = createDefaultRagDocument();
  const initialChats = createInitialChats();

  const now = Date.now();
  const initialLogs: InteractionLog[] = [
    {
      id: 'log-4812',
      logNumber: 4812,
      promptHash: '9f82a1c4e8b0',
      model: 'gpt-4o-mini',
      cacheStatus: 'HIT',
      inputTokens: 34,
      outputTokens: 0,
      latencyMs: 14,
      createdAt: new Date(now - 1000 * 60 * 12).toISOString(),
    },
    {
      id: 'log-4811',
      logNumber: 4811,
      promptHash: 'e3b0c44298fc',
      model: 'gpt-4o-mini',
      cacheStatus: 'MISS',
      inputTokens: 48,
      outputTokens: 318,
      latencyMs: 742,
      createdAt: new Date(now - 1000 * 60 * 18).toISOString(),
    },
    {
      id: 'log-4810',
      logNumber: 4810,
      promptHash: '4a71d9c022be',
      model: 'rag-minilm',
      cacheStatus: 'BYPASS',
      inputTokens: 612,
      outputTokens: 240,
      latencyMs: 510,
      createdAt: new Date(now - 1000 * 60 * 44).toISOString(),
    },
    {
      id: 'log-4809',
      logNumber: 4809,
      promptHash: '7c20f813a419',
      model: 'claude-3.5-haiku',
      cacheStatus: 'FALLBACK',
      inputTokens: 92,
      outputTokens: 410,
      latencyMs: 1180,
      createdAt: new Date(now - 1000 * 60 * 95).toISOString(),
    },
  ];

  // Seed Redis-style cache entries for the initial messages so re-sending works immediately as a HIT
  const firstPrompt = initialChats[0].messages[0].content;
  const firstKey = buildCacheKey('gpt-4o-mini', firstPrompt).fullKey;
  const secondPrompt = initialChats[0].messages[2].content;
  const secondKey = buildCacheKey('gpt-4o-mini', secondPrompt).fullKey;

  const cache: Record<string, CacheEntry> = {
    [firstKey]: {
      key: firstKey,
      model: 'gpt-4o-mini',
      response: initialChats[0].messages[1].content,
      inputTokens: 34,
      outputTokens: 165,
      expiresAt: now + 3600 * 1000 * 24,
    },
    [secondKey]: {
      key: secondKey,
      model: 'gpt-4o-mini',
      response: initialChats[0].messages[3].content,
      inputTokens: 48,
      outputTokens: 318,
      expiresAt: now + 3600 * 1000 * 24,
    },
  };

  return {
    users: {
      [maya.id]: maya,
    },
    chatsByUser: {
      [maya.id]: initialChats,
    },
    logs: initialLogs,
    cache,
    documents: {
      [defaultDoc.id]: defaultDoc,
    },
    nextLogNumber: 4813,
    nextChatNumericId: 13,
  };
}

// Keep singleton in globalThis across Next.js hot module / route evaluations
const globalForStore = globalThis as unknown as {
  __promptRouteState?: PersistedState;
};

function loadState(): PersistedState {
  if (globalForStore.__promptRouteState) {
    return globalForStore.__promptRouteState;
  }
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && parsed.users && parsed.chatsByUser) {
        globalForStore.__promptRouteState = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to initial state
  }
  const initial = createInitialState();
  globalForStore.__promptRouteState = initial;
  saveState(initial);
  return initial;
}

function saveState(state: PersistedState): void {
  globalForStore.__promptRouteState = state;
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function getPublicUser(userId: string): UserAccount {
  const state = loadState();
  const found = state.users[userId] || state.users['user-maya'];
  return {
    id: found.id,
    name: found.name,
    email: found.email,
    initials: found.initials,
    preferences: found.preferences,
  };
}

export function findUserByEmail(email: string): StoredUser | null {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  const users = Object.values(state.users);
  return users.find((u) => u.email.toLowerCase() === normalized) || null;
}

export function getStoredUserById(userId: string): StoredUser | null {
  const state = loadState();
  return state.users[userId] || null;
}

export function createUserAccount(params: {
  name: string;
  email: string;
  password: string;
}): UserAccount {
  const state = loadState();
  const normalizedEmail = params.email.trim().toLowerCase();
  const id = `user-${crypto.randomUUID().slice(0, 8)}`;
  const newUser: StoredUser = {
    id,
    name: params.name.trim(),
    email: normalizedEmail,
    initials: computeInitials(params.name),
    passwordHash: hashPassword(params.password),
    preferences: {
      defaultModel: 'gpt-4o-mini',
      tone: 'technical',
      language: 'en',
      enableCache: true,
      enableFallback: true,
      theme: 'light',
    },
  };
  state.users[id] = newUser;
  state.chatsByUser[id] = createInitialChats();
  saveState(state);
  return getPublicUser(id);
}

export function updateUserPreferences(
  userId: string,
  prefs: Partial<UserPreferences>
): UserAccount {
  const state = loadState();
  const user = state.users[userId] || state.users['user-maya'];
  user.preferences = {
    ...user.preferences,
    ...prefs,
  };
  saveState(state);
  return getPublicUser(user.id);
}

export function listUserChats(userId: string): ChatThread[] {
  const state = loadState();
  if (!state.chatsByUser[userId]) {
    state.chatsByUser[userId] = createInitialChats();
    saveState(state);
  }
  return state.chatsByUser[userId];
}

export function getUserChat(userId: string, chatId: string): ChatThread | null {
  const chats = listUserChats(userId);
  return chats.find((c) => c.id === chatId) || null;
}

export function createUserChat(userId: string, title?: string, model?: ModelId): ChatThread {
  const state = loadState();
  const user = state.users[userId] || state.users['user-maya'];
  const chats = listUserChats(user.id);
  const numericId = state.nextChatNumericId++;
  const now = new Date().toISOString();
  const thread: ChatThread = {
    id: `chat-${numericId}-${crypto.randomBytes(2).toString('hex')}`,
    numericId,
    title: title?.trim() || 'New PromptRoute conversation',
    group: 'today',
    updatedAt: now,
    model: model || user.preferences.defaultModel,
    messages: [],
  };
  chats.unshift(thread);
  state.chatsByUser[user.id] = chats;
  saveState(state);
  return thread;
}

export function appendMessagesToChat(
  userId: string,
  chatId: string,
  userMessage: ChatMessage,
  assistantMessage: ChatMessage
): ChatThread {
  const state = loadState();
  const chats = listUserChats(userId);
  let thread = chats.find((c) => c.id === chatId);
  if (!thread) {
    thread = createUserChat(userId, userMessage.content.slice(0, 48), userMessage.model as ModelId);
  }
  if (thread.messages.length === 0 && thread.title === 'New PromptRoute conversation') {
    const cleanTitle = userMessage.content.replace(/\s+/g, ' ').trim();
    thread.title = cleanTitle.length > 48 ? `${cleanTitle.slice(0, 45)}...` : cleanTitle;
  }
  thread.model = userMessage.model as ModelId;
  thread.messages.push(userMessage, assistantMessage);
  thread.updatedAt = new Date().toISOString();
  saveState(state);
  return thread;
}

export function updateMessageFeedback(
  userId: string,
  chatId: string,
  messageId: string,
  feedback: 'up' | 'down' | null
): ChatMessage | null {
  const state = loadState();
  const chats = listUserChats(userId);
  const thread = chats.find((c) => c.id === chatId);
  if (!thread) return null;
  const msg = thread.messages.find((m) => m.id === messageId);
  if (!msg) return null;
  msg.feedback = feedback;
  saveState(state);
  return msg;
}

export function deleteUserChat(userId: string, chatId: string): boolean {
  const state = loadState();
  const chats = listUserChats(userId);
  const idx = chats.findIndex((c) => c.id === chatId);
  if (idx === -1) return false;
  chats.splice(idx, 1);
  saveState(state);
  return true;
}

export function lookupPromptCache(model: ModelId, prompt: string): CacheEntry | null {
  const state = loadState();
  const { fullKey } = buildCacheKey(model, prompt);
  const entry = state.cache[fullKey];
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    delete state.cache[fullKey];
    saveState(state);
    return null;
  }
  return entry;
}

export function writePromptCache(params: {
  model: ModelId;
  prompt: string;
  response: string;
  inputTokens: number;
  outputTokens: number;
  ttlSeconds?: number;
}): string {
  const state = loadState();
  const { fullKey } = buildCacheKey(params.model, params.prompt);
  const ttl = params.ttlSeconds ?? 3600;
  state.cache[fullKey] = {
    key: fullKey,
    model: params.model,
    response: params.response,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    expiresAt: Date.now() + ttl * 1000,
  };
  saveState(state);
  return fullKey;
}

export function recordInteractionLog(params: {
  promptHash: string;
  model: string;
  cacheStatus: CacheStatus;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}): InteractionLog {
  const state = loadState();
  const logNumber = state.nextLogNumber++;
  const log: InteractionLog = {
    id: `log-${logNumber}`,
    logNumber,
    promptHash: params.promptHash,
    model: params.model,
    cacheStatus: params.cacheStatus,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    latencyMs: params.latencyMs,
    createdAt: new Date().toISOString(),
  };
  state.logs.unshift(log);
  if (state.logs.length > 50) {
    state.logs = state.logs.slice(0, 50);
  }
  saveState(state);
  return log;
}

export function saveRagDocument(doc: RagDocument): RagDocument {
  const state = loadState();
  state.documents[doc.id] = doc;
  saveState(state);
  return doc;
}

export function getRagDocument(docId?: string | null): RagDocument {
  const state = loadState();
  if (docId && state.documents[docId]) {
    return state.documents[docId];
  }
  return state.documents['doc-promptroute-arch'] || createDefaultRagDocument();
}

export function getUsageStatsSummary(range: '7d' | '30d' | '24h'): UsageStatsSummary {
  const state = loadState();
  // Delta from newly recorded live requests beyond the 4 initial seeded logs
  const extraLogs = state.logs.slice(0, Math.max(0, state.logs.length - 4));
  const extraHits = extraLogs.filter((l) => l.cacheStatus === 'HIT').length;
  const extraMisses = extraLogs.filter((l) => l.cacheStatus !== 'HIT').length;
  const extraFallbacks = extraLogs.filter((l) => l.cacheStatus === 'FALLBACK').length;

  const baseByRange = {
    '7d': {
      total: 4812,
      hits: 3291,
      misses: 1521,
      avgLatency: 284,
      avgHitLatency: 14,
      fallbacks: 19,
      delta: '+14.2%',
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      dailyHits: [410, 480, 520, 495, 560, 402, 424],
      dailyMisses: [195, 220, 240, 215, 260, 190, 201],
      modelUsage: [2540, 1180, 692, 400],
    },
    '30d': {
      total: 19420,
      hits: 13610,
      misses: 5810,
      avgLatency: 268,
      avgHitLatency: 13,
      fallbacks: 64,
      delta: '+22.8%',
      labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
      dailyHits: [3120, 3390, 3540, 3560],
      dailyMisses: [1480, 1420, 1490, 1420],
      modelUsage: [10420, 4690, 2710, 1600],
    },
    '24h': {
      total: 748,
      hits: 526,
      misses: 222,
      avgLatency: 249,
      avgHitLatency: 12,
      fallbacks: 2,
      delta: '+6.4%',
      labels: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'],
      dailyHits: [42, 34, 96, 128, 132, 94],
      dailyMisses: [18, 14, 41, 56, 54, 39],
      modelUsage: [398, 184, 108, 58],
    },
  }[range];

  const totalRequests = baseByRange.total + extraLogs.length;
  const cacheHits = baseByRange.hits + extraHits;
  const cacheMisses = baseByRange.misses + extraMisses;
  const cacheHitRate = Number(((cacheHits / totalRequests) * 100).toFixed(1));
  const fallbackTriggers = baseByRange.fallbacks + extraFallbacks;
  const fallbackRate = Number(((fallbackTriggers / totalRequests) * 100).toFixed(2));

  // Reflect live increments in the last bucket and model bars
  const hitsSeries = [...baseByRange.dailyHits];
  const missesSeries = [...baseByRange.dailyMisses];
  hitsSeries[hitsSeries.length - 1] += extraHits;
  missesSeries[missesSeries.length - 1] += extraMisses;

  const modelUsage = [...baseByRange.modelUsage];
  for (const l of extraLogs) {
    if (l.model === 'gpt-4o-mini') modelUsage[0]++;
    else if (l.model === 'claude-3.5-sonnet') modelUsage[1]++;
    else if (l.model === 'rag-minilm') modelUsage[2]++;
    else if (l.model === 'o3-mini') modelUsage[3]++;
  }

  return {
    range,
    totalRequests,
    requestsDeltaPct: baseByRange.delta,
    cacheHitRate,
    cacheHits,
    cacheMisses,
    avgLatencyMs: baseByRange.avgLatency,
    avgHitLatencyMs: baseByRange.avgHitLatency,
    fallbackTriggers,
    fallbackRate,
    requestsPerDay: {
      labels: baseByRange.labels,
      hits: hitsSeries,
      misses: missesSeries,
    },
    latencyPerModel: {
      labels: ['Redis Cache', 'gpt-4o-mini', 'rag-minilm', 'claude-3.5-sonnet', 'o3-mini'],
      values: [14, 420, 510, 890, 1420],
    },
    usagePerModel: {
      labels: ['gpt-4o-mini', 'claude-3.5-sonnet', 'rag-minilm', 'o3-mini'],
      values: modelUsage,
    },
    recentLogs: state.logs.slice(0, 8),
  };
}
