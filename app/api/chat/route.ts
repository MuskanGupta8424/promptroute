import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { getActiveUserIdFromCookies } from '@/lib/auth';
import { streamPromptRouteCompletion } from '@/lib/llm';
import { retrieveTopChunks } from '@/lib/rag';
import { generateImage } from '@/lib/image';
import {
  appendMessagesToChat,
  buildCacheKey,
  estimateTokens,
  getPublicUser,
  getRagDocument,
  getUserChat,
  lookupPromptCache,
  recordInteractionLog,
  writePromptCache,
} from '@/lib/server-store';
import { ChatMessage, CacheStatus, ModelId } from '@/lib/types';
import { ratelimit } from '@/lib/ratelimit'; 

// ── SSE Helpers ─────────────────────────────────────────────────
function formatSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(
    `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  );
}

function formatNowLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export async function POST(req: NextRequest) {
  let body: {
    chatId?: string;
    message?: string;
    model?: ModelId;
    bypassCache?: boolean;
    documentId?: string | null;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON request body.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const prompt = (body.message || '').trim();
  const chatId = body.chatId || 'pg-index';
  const model: ModelId = body.model || 'gpt-4o-mini';
  const bypassCache = Boolean(body.bypassCache);
  const documentId = body.documentId || null;
  const isRag = Boolean(documentId) || model === 'rag-minilm';

  if (!prompt) {
    return new Response(
      JSON.stringify({ error: 'Prompt message cannot be empty.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const userId = await getActiveUserIdFromCookies();

  if (!userId) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

   const { success, limit, reset, remaining } = await ratelimit.limit(userId);

  if (!success) {
    return Response.json(
      { error: 'Rate limit exceeded. Please wait a minute before trying again.' },
      { status: 429 }
    );
  }

  const user = await getPublicUser(userId);
  if (!user) {
    return Response.json({ error: 'User not found.' }, { status: 404 });
  }

  const existingChat = await getUserChat(userId, chatId);
  if (!existingChat) {
    return Response.json({ error: 'Chat not found.' }, { status: 404 });
  }

  const history = existingChat.messages;
  const { fullKey, shortHash } = buildCacheKey(model, prompt);
  const inputTokens = estimateTokens(prompt);
  const startTime = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // ═══════════════════════════════════════════════════════════════
        // 🖼️ IMAGE GENERATION INTERCEPT (Inserted Here)
        // ═══════════════════════════════════════════════════════════════
        if (model === ('dall-e-3' as ModelId)) {
          controller.enqueue(
            formatSseEvent('meta', {
              cacheStatus: 'MISS',
              cacheKey: 'image-gen',
              redisStatus: 'BYPASS · Image',
              model,
            })
          );

          try {
            const imageUrl = await generateImage(prompt);
            const markdownImage = `![Generated Image](${imageUrl})`;
            
            // Send the image URL as a markdown chunk
            controller.enqueue(formatSseEvent('chunk', { text: markdownImage }));

            const latencyMs = Date.now() - startTime;
            const nowIso = new Date().toISOString();
            const label = formatNowLabel();

            const userMsg: ChatMessage = {
              id: `msg-${crypto.randomUUID().slice(0, 8)}`,
              role: 'user',
              content: prompt,
              model,
              createdAt: nowIso,
              timestampLabel: label,
            };

            const assistantMsg: ChatMessage = {
              id: `msg-${crypto.randomUUID().slice(0, 8)}`,
              role: 'assistant',
              content: markdownImage,
              model,
              createdAt: nowIso,
              timestampLabel: label,
              cacheStatus: 'MISS',
              latencyMs,
              cacheKey: 'image-gen',
              inputTokens,
              outputTokens: 0,
              feedback: null,
            };

            // Save to Neon
            const updatedThread = await appendMessagesToChat(userId, chatId, userMsg, assistantMsg);
            const log = await recordInteractionLog({
              userId: userId,     // 👈 Pass karein
              chatId: chatId,  
              promptHash: shortHash,
              model,
              cacheStatus: 'MISS',
              inputTokens,
              outputTokens: 0,
              latencyMs,
            });

            controller.enqueue(
              formatSseEvent('done', {
                cacheStatus: 'MISS',
                latencyMs,
                inputTokens,
                outputTokens: 0,
                cacheKey: 'image-gen',
                logNumber: log.logNumber,
                userMessage: userMsg,
                assistantMessage: assistantMsg,
                chat: updatedThread,
              })
            );
            
            controller.close();
            return; // Stop execution here so it doesn't fall through to text generation
          } catch (err) {
            console.error('Image generation failed:', err);
            controller.enqueue(formatSseEvent('error', { error: 'Image generation failed.' }));
            controller.close();
            return;
          }
        }
        // ═══════════════════════════════════════════════════════════════

        // ── 2. Check Redis cache with real latency (Text Flow) ─────────
        let cached = null;
        let redisLatencyMs = 0;

        if (!isRag && !bypassCache && user.preferences.enableCache) {
          const cacheStart = Date.now();
          cached = await lookupPromptCache(model, prompt);
          redisLatencyMs = Math.max(1, Date.now() - cacheStart);
        }

        // ── 3. Handle Cache HIT ────────────────────────────────────────
        if (cached) {
          // ... (Keep the exact same HIT logic you already have) ...
          const cacheKey = cached.key;
          controller.enqueue(formatSseEvent('meta', { cacheStatus: 'HIT', cacheKey, redisStatus: `HIT · ${redisLatencyMs} ms`, model }));
          const words = cached.response.split(' ');
          for (let i = 0; i < words.length; i++) {
            const token = (i === 0 ? '' : ' ') + words[i];
            controller.enqueue(formatSseEvent('chunk', { text: token }));
            await new Promise((resolve) => setTimeout(resolve, 8));
          }

          const latencyMs = Math.max(8, Math.min(18, Date.now() - startTime));
          const nowIso = new Date().toISOString();
          const label = formatNowLabel();
          const userMsg: ChatMessage = { id: `msg-${crypto.randomUUID().slice(0, 8)}`, role: 'user', content: prompt, model, createdAt: nowIso, timestampLabel: label };
          const assistantMsg: ChatMessage = { id: `msg-${crypto.randomUUID().slice(0, 8)}`, role: 'assistant', content: cached.response, model, createdAt: nowIso, timestampLabel: label, cacheStatus: 'HIT', latencyMs, cacheKey, inputTokens: cached.inputTokens, outputTokens: 0, ttlSeconds: 3600, feedback: null };
          
          const updatedThread = await appendMessagesToChat(userId, chatId, userMsg, assistantMsg);
            const log = await recordInteractionLog({userId: userId,  chatId: chatId, promptHash: shortHash, model, cacheStatus: 'HIT', inputTokens: cached.inputTokens, outputTokens: 0, latencyMs });
          
          controller.enqueue(formatSseEvent('done', { cacheStatus: 'HIT', latencyMs, inputTokens: cached.inputTokens, outputTokens: 0, cacheKey, logNumber: log.logNumber, userMessage: userMsg, assistantMessage: assistantMsg, chat: updatedThread }));
          controller.close();
          return;
        }

        // ── 4. Handle Cache MISS or RAG ────────────────────────────────
        const ragDoc = isRag ? await getRagDocument(documentId) : null;
        const ragChunks = ragDoc ? retrieveTopChunks(prompt, ragDoc, 4) : undefined;
        let cacheStatus: CacheStatus = isRag ? 'BYPASS' : 'MISS';
        const effectiveKey = isRag ? `rag:${ragDoc?.id || 'default'}:${shortHash}` : fullKey;

        controller.enqueue(formatSseEvent('meta', { cacheStatus, cacheKey: effectiveKey, redisStatus: isRag ? 'BYPASS · RAG' : `MISS · ${redisLatencyMs} ms`, model, ragFilename: ragDoc?.filename, ragChunkCount: ragChunks?.length, rateLimitRemaining: remaining, rateLimitLimit: limit, }));

        // ── 5. Generate AI Response ────────────────────────────────────
        let fullResponse = '';
        let usedFallback = false;
        let fallbackModelName: string | undefined;

        for await (const textChunk of streamPromptRouteCompletion({
          model, prompt, history, tone: user.preferences.tone, language: user.preferences.language, ragChunks, ragFilename: ragDoc?.filename, enableFallback: user.preferences.enableFallback,
          onModelUsed: ({ model: usedModel, wasFallback }) => { if (wasFallback) { usedFallback = true; fallbackModelName = usedModel; } },
        })) {
          fullResponse += textChunk;
          controller.enqueue(formatSseEvent('chunk', { text: textChunk }));
        }

        if (usedFallback) cacheStatus = 'FALLBACK';
        const latencyMs = Math.max(120, Date.now() - startTime);
        const outputTokens = estimateTokens(fullResponse);
        const ragInputTokens = ragChunks ? inputTokens + estimateTokens(ragChunks.map((c) => c.text).join(' ')) : inputTokens;

        // ── 6. Save to Redis (Cache Miss) ──────────────────────────────
        if (!isRag && user.preferences.enableCache && fullResponse.trim().length > 0) {
          await writePromptCache({ model, prompt, response: fullResponse, inputTokens: ragInputTokens, outputTokens, ttlSeconds: 3600 });
        }

        // ── 7. Save to PostgreSQL ──────────────────────────────────────
        const nowIso = new Date().toISOString();
        const label = formatNowLabel();
        const userMsg: ChatMessage = { id: `msg-${crypto.randomUUID().slice(0, 8)}`, role: 'user', content: prompt, model, createdAt: nowIso, timestampLabel: label };
        const assistantMsg: ChatMessage = { id: `msg-${crypto.randomUUID().slice(0, 8)}`, role: 'assistant', content: fullResponse, model, createdAt: nowIso, timestampLabel: label, cacheStatus, latencyMs, cacheKey: effectiveKey, inputTokens: ragInputTokens, outputTokens, ttlSeconds: 3600, ragFilename: ragDoc?.filename, ragChunkCount: ragChunks?.length, feedback: null };

        const updatedThread = await appendMessagesToChat(userId, chatId, userMsg, assistantMsg);
        const log = await recordInteractionLog({userId: userId,  chatId: chatId, promptHash: shortHash, model, cacheStatus, inputTokens: ragInputTokens, outputTokens, latencyMs });

        // ── 8. Send Done Event ─────────────────────────────────────────
        controller.enqueue(formatSseEvent('done', {
          cacheStatus, latencyMs, inputTokens: ragInputTokens, outputTokens, cacheKey: effectiveKey, logNumber: log.logNumber,
          rateLimitRemaining: remaining, rateLimitLimit: limit,
          ragFilename: ragDoc?.filename, ragChunkCount: ragChunks?.length, fallbackModel: usedFallback ? fallbackModelName : undefined,
          userMessage: userMsg, assistantMessage: assistantMsg, chat: updatedThread,
        }));

        controller.close();
      } catch (err) {
        console.error('Chat streaming error:', err);
        const message = err instanceof Error ? err.message : 'Upstream request failed.';
        controller.enqueue(formatSseEvent('error', { error: message }));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}