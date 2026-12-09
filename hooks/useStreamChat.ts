'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CacheStatus,
  ChatMessage,
  ChatThread,
  InspectorTelemetry,
  ModelId,
} from '@/lib/types';

interface SendPromptParams {
  chatId: string;
  message: string;
  model: ModelId;
  bypassCache: boolean;
  documentId?: string | null;
  onUserMessageCreated: (msg: ChatMessage) => void;
  onStreamUpdate: (partialContent: string, meta?: Partial<ChatMessage>) => void;
  onComplete: (result: {
    chat: ChatThread;
    telemetry: InspectorTelemetry;
  }) => void;
  onError: (errorMessage: string) => void;
}

export function useStreamChat(initialTelemetry?: InspectorTelemetry) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [telemetry, setTelemetry] = useState<InspectorTelemetry>(
    initialTelemetry || {
      logNumber: 4812,
      status: 'Cache miss',
      rateLimitRemaining: 58,
      rateLimitLimit: 60,
      redisStatus: 'MISS · 3 ms',
      model: 'gpt-4o-mini',
      postgresStatus: 'Saved',
      latencyMs: 742,
      inputTokens: 48,
      outputTokens: 318,
      cacheKey: 'cache:gpt-4o-mini:e3b0c44298fc',
    }
  );

  const abortControllerRef = useRef<AbortController | null>(null);

  const stopStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const sendPrompt = useCallback(async (params: SendPromptParams) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const optimisticUserMsg: ChatMessage = {
      id: `temp-user-${Date.now()}`,
      role: 'user',
      content: params.message,
      model: params.model,
      createdAt: new Date().toISOString(),
      timestampLabel: nowLabel,
    };
    params.onUserMessageCreated(optimisticUserMsg);

    setTelemetry((prev) => ({
      ...prev,
      status: 'Streaming',
      model: params.model,
      postgresStatus: 'Pending',
    }));

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: params.chatId,
          message: params.message,
          model: params.model,
          bypassCache: params.bypassCache,
          documentId: params.documentId || null,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errBody = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
         // 🛑 Handle Rate Limit specifically
        if (response.status === 429) {
          throw new Error(errBody.error || 'Rate limit exceeded. Please slow down.');
        }
        throw new Error(errBody.error || `Request failed with status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';
      let currentMeta: {
        cacheStatus?: CacheStatus;
        cacheKey?: string;
        redisStatus?: string;
        ragFilename?: string;
        ragChunkCount?: number;
      } = {};

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          let eventName = 'message';
          let dataLine = '';

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }

          if (!dataLine) continue;
          const parsed = JSON.parse(dataLine);

          if (eventName === 'meta') {
            currentMeta = parsed;
            setTelemetry((prev) => ({
              ...prev,
              status:
                parsed.cacheStatus === 'HIT'
                  ? 'Cache hit'
                  : parsed.cacheStatus === 'FALLBACK'
                  ? 'Fallback'
                  : parsed.cacheStatus === 'BYPASS'
                  ? 'RAG bypass'
                  : 'Cache miss',
              redisStatus: parsed.redisStatus || prev.redisStatus,
              cacheKey: parsed.cacheKey || prev.cacheKey,
              model: parsed.model || prev.model,
            }));
            params.onStreamUpdate(accumulatedText, {
              cacheStatus: parsed.cacheStatus,
              cacheKey: parsed.cacheKey,
              ragFilename: parsed.ragFilename,
              ragChunkCount: parsed.ragChunkCount,
            });
          } else if (eventName === 'chunk') {
            accumulatedText += parsed.text || '';
            params.onStreamUpdate(accumulatedText, {
              cacheStatus: currentMeta.cacheStatus,
              cacheKey: currentMeta.cacheKey,
              ragFilename: currentMeta.ragFilename,
              ragChunkCount: currentMeta.ragChunkCount,
            });
          } else if (eventName === 'done') {
            const nextTelemetry: InspectorTelemetry = {
              logNumber: parsed.logNumber,
              status:
                parsed.cacheStatus === 'HIT'
                  ? 'Cache hit'
                  : parsed.cacheStatus === 'FALLBACK'
                  ? 'Fallback'   
                  : parsed.cacheStatus === 'BYPASS'
                  ? 'RAG bypass'
                  : 'Cache miss',
              // rateLimitRemaining: Math.max(1, 58 - ((parsed.logNumber - 4812) % 50)),
              // rateLimitLimit: 60,
              rateLimitRemaining: parsed.rateLimitRemaining ?? 60,
              rateLimitLimit: parsed.rateLimitLimit ?? 60,
              redisStatus:
                parsed.cacheStatus === 'HIT'
                  ? 'HIT · 2 ms'
                  : parsed.cacheStatus === 'BYPASS'
                  ? 'BYPASS · RAG'
                  : 'MISS · 3 ms',
              model: params.model,
              postgresStatus: 'Saved',
              latencyMs: parsed.latencyMs,
              inputTokens: parsed.inputTokens,
              outputTokens: parsed.outputTokens,
              cacheKey: parsed.cacheKey,
            };
            setTelemetry(nextTelemetry);
            params.onComplete({
              chat: parsed.chat,
              telemetry: nextTelemetry,
            });
          } else if (eventName === 'error') {
            throw new Error(parsed.error || 'Streaming error occurred.');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setIsStreaming(false);
        return;
      }
      params.onError(
        err instanceof Error ? err.message : 'Unable to complete prompt stream.'
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }, []);

  return {
    isStreaming,
    telemetry,
    setTelemetry,
    sendPrompt,
    stopStream,
  };
}
