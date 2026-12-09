import OpenAI from 'openai';
import {
  ChatMessage,
  ModelId,
  PreferredLanguage,
  RagChunk,
  ResponseTone,
} from './types';
import { encodingForModel } from "js-tiktoken";

// ── Client ──────────────────────────────────────────────────────
let client: OpenAI | null = null;

function getClient(): OpenAI {
  const apiKey = process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY;
  const baseURL = process.env.LLM_BASE_URL;

  if (!apiKey) {
    throw new Error(
      'LLM_API_KEY is not configured. Add it in Settings > Secrets.'
    );
  }
  if (!baseURL) {
    throw new Error(
      'LLM_BASE_URL is not configured. Example: https://openrouter.ai/api/v1'
    );
  }

  if (!client) {
    client = new OpenAI({
      apiKey,
      baseURL,
      // Disable SDK-internal retries so our own backoff is authoritative.
      maxRetries: 0,
      // Long timeout for slow upstreams; our fallback handles true hangs.
      timeout: 60_000,
      defaultHeaders: {
        // Optional attribution headers used by OpenRouter (harmless elsewhere)
        'HTTP-Referer': process.env.LLM_APP_URL ?? 'http://localhost:3000',
        'X-Title': 'PromptRoute',
      },
    });
  }
  return client;
}

// ── Model chain ─────────────────────────────────────────────────
const PRIMARY_MODEL =
  process.env.LLM_PRIMARY_MODEL ?? 'openai/gpt-oss-120b';
const FALLBACK_MODEL =
  process.env.LLM_FALLBACK_MODEL ?? 'openai/gpt-oss-20b';

export interface ModelUsedInfo {
  model: string;
  wasFallback: boolean;
}

// ── Error classification ────────────────────────────────────────
function getErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;

  const err = error as {
    status?: number;
    code?: number | string;
    response?: { status?: number };
  };

  // OpenAI SDK: HTTP status on `err.status`
  if (typeof err.status === 'number') return err.status;

  // Some providers expose it on `err.response.status`
  if (typeof err.response?.status === 'number') return err.response.status;

  if (typeof err.code === 'number') return err.code;

  // Provider-specific string codes → canonical HTTP status
  if (typeof err.code === 'string') {
    const map: Record<string, number> = {
      rate_limit_exceeded: 429,
      rate_limit_error: 429,
      insufficient_quota: 429,
      model_not_found: 404,
      context_length_exceeded: 400,
      invalid_request_error: 400,
      server_error: 500,
      service_unavailable: 503,
    };
    return map[err.code] ?? null;
  }

  return null;
}

// Transient — retry same model with exponential backoff
function isRetryableError(error: unknown): boolean {
  const status = getErrorStatus(error);
  return [429, 500, 502, 503, 504].includes(status ?? 0);
}

// Model-level — retrying same model won't help; jump to fallback
function shouldTriggerFallback(error: unknown): boolean {
  const status = getErrorStatus(error);
  return [400, 401, 403, 404, 405].includes(status ?? 0);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── System prompt builder ───────────────────────────────────────
function buildSystemInstruction(options: {
  model: ModelId;
  tone: ResponseTone;
  language: PreferredLanguage;
  ragChunks?: RagChunk[];
  ragFilename?: string;
}): string {
  const toneGuide: Record<ResponseTone, string> = {
    technical:
      'Be technical, crisp, and concise. Use fenced code blocks with language tags when showing code or SQL.',
    neutral: 'Be clear, balanced, and straightforward.',
    detailed:
      'Provide thorough explanations with concrete examples and step-by-step code snippets.',
  };

  const langMap: Record<PreferredLanguage, string> = {
    en: 'English',
    es: 'Spanish',
    de: 'German',
    ja: 'Japanese',
  };

  let instruction = `You are PromptRoute, an expert engineering assistant routing requests for the "${options.model}" tier.
Tone: ${toneGuide[options.tone]}
Respond in ${langMap[options.language]}.
Format code snippets with standard Markdown fenced blocks.`;

  if (options.ragChunks && options.ragChunks.length > 0) {
    const contextBlock = options.ragChunks
      .map((c) => `[Chunk #${c.index + 1}] ${c.text}`)
      .join('\n\n');
    instruction += `\n\nRAG Context retrieved from "${
      options.ragFilename ?? 'uploaded document'
    }" (all-MiniLM-L6-v2 top ${
      options.ragChunks.length
    } chunks):\n${contextBlock}\n\nGround your answer in these retrieved chunks and cite chunk numbers when relevant. If the answer is not in the document, state that clearly.`;
  }

  return instruction;
}

// ── Message construction ────────────────────────────────────────
type OpenAIMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;

function buildMessages(params: {
  systemInstruction: string;
  history: ChatMessage[];
  prompt: string;
}): OpenAIMessage[] {
  const recent = params.history.slice(-8).map<OpenAIMessage>((msg) => ({
    role: msg.role === 'assistant' ? 'assistant' : 'user',
    content: msg.content,
  }));

  return [
    { role: 'system', content: params.systemInstruction },
    ...recent,
    { role: 'user', content: params.prompt },
  ];
}

// ── Main streaming function with fallback chain ─────────────────
export async function* streamPromptRouteCompletion(params: {
  model: ModelId;
  prompt: string;
  history: ChatMessage[];
  tone: ResponseTone;
  language: PreferredLanguage;
  ragChunks?: RagChunk[];
  ragFilename?: string;
  enableFallback?: boolean;
  onModelUsed?: (info: ModelUsedInfo) => void;
}): AsyncGenerator<string, void, unknown> {
  const ai = getClient();
   const enc = encodingForModel("gpt-4");

  const systemInstruction = buildSystemInstruction({
    model: params.model,
    tone: params.tone,
    language: params.language,
    ragChunks: params.ragChunks,
    ragFilename: params.ragFilename,
  });

   // 🧠 CONTEXT WINDOW MANAGEMENT
  // 1. Calculate fixed token costs
  const systemTokens = enc.encode(systemInstruction).length;
  const promptTokens = enc.encode(params.prompt).length;
  // gpt-oss-120b ka max context 128k hai, but to be safe (aur fast response ke liye), 
  // hum history ke liye sirf 2500 tokens allow karenge.
  const MAX_HISTORY_TOKENS = 2500; 
  let currentHistoryTokens = 0;
  
  const truncatedHistory: ChatMessage[] = [];
  
  // 2. Iterate backwards (newest to oldest) so we keep the most recent context
  for (let i = params.history.length - 1; i >= 0; i--) {
    const msg = params.history[i];
    const msgTokens = enc.encode(msg.content).length;
    
    if (currentHistoryTokens + msgTokens > MAX_HISTORY_TOKENS) {
      break; // Stop adding older messages if limit reached
    }
    
    truncatedHistory.unshift(msg); // Add to the beginning
    currentHistoryTokens += msgTokens;
  }

  console.log(`Token Usage: System(${systemTokens}) + Prompt(${promptTokens}) + History(${currentHistoryTokens})`);
  console.log(`Included ${truncatedHistory.length} of ${params.history.length} history messages.`);

  // 3. Build messages using truncatedHistory instead of slice(-8)
  const recentHistory = truncatedHistory.map((msg) => ({
  role: (msg.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user',
  content: msg.content,
}));

  const messages = [
    { role: 'system'as const , content: systemInstruction },
    ...recentHistory,
    { role: 'user' as const, content: params.prompt },
  ];

  // const messages = buildMessages({
  //   systemInstruction,
  //   history: params.history,
  //   prompt: params.prompt,
  // });

  const maxRetries = 2;
  const enableFallback = params.enableFallback !== false;

  const modelChain: Array<{ name: string; isFallback: boolean }> = [
    { name: PRIMARY_MODEL, isFallback: false },
  ];
  if (enableFallback && FALLBACK_MODEL !== PRIMARY_MODEL) {
    modelChain.push({ name: FALLBACK_MODEL, isFallback: true });
  }

  let lastError: unknown = null;

  for (let modelIndex = 0; modelIndex < modelChain.length; modelIndex++) {
    const { name: modelName, isFallback } = modelChain[modelIndex];
    const label = isFallback ? 'fallback' : 'primary';

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let hasStreamedContent = false;

      try {
        console.log(
          `LLM [${label}:${modelName}] attempt ${attempt + 1}/${maxRetries + 1}`
        );

        const stream = await ai.chat.completions.create({
          model: modelName,
          messages,
          stream: true,
          // Temperature can be tuned here; omitted means provider default.
          // temperature: 0.7,
        });

        let notified = false;

        for await (const chunk of stream) {
          if (!notified) {
            params.onModelUsed?.({ model: modelName, wasFallback: isFallback });
            notified = true;
          }

          const delta = chunk.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            hasStreamedContent = true;
            yield delta;
          }
        }

        // Empty stream — still tell the caller which model was used
        if (!notified) {
          params.onModelUsed?.({ model: modelName, wasFallback: isFallback });
        }

        return; // success
      } catch (error) {
        // Never restart once tokens already reached the client
        if (hasStreamedContent) {
          throw error;
        }

        const retryable = isRetryableError(error);
        const fallbackWorthy = shouldTriggerFallback(error);

        // Model-level failure + we still have a fallback to try → skip retries
        if (!retryable && fallbackWorthy && !isFallback && enableFallback) {
          console.warn(
            `LLM [${label}:${modelName}] model-level failure (${getErrorStatus(
              error
            )}). Skipping retries, moving to fallback.`
          );
          lastError = error;
          break; // exit retry loop → next model in chain
        }

        // Truly non-recoverable (bad request body, etc.)
        if (!retryable) {
          console.error(
            `LLM [${label}:${modelName}] non-retryable:`,
            error
          );
          throw error;
        }

        // Retries exhausted for this model
        if (attempt === maxRetries) {
          lastError = error;
          console.warn(
            `LLM [${label}:${modelName}] exhausted ${maxRetries + 1} attempts.`
          );
          if (isFallback) throw lastError;
          break; // move to next model
        }

        let waitTime = 1000 * Math.pow(2, attempt);
        const headers = (error as { headers?: Record<string, string> })?.headers;
        const retryAfter = headers?.['retry-after'];

        if (retryAfter) {
          const seconds = parseInt(retryAfter, 10);
          if (!isNaN(seconds)) {
            waitTime = seconds * 1000; // Convert seconds to milliseconds
            console.warn(`API requested wait time: ${seconds} seconds.`);
          }
        }

        console.warn(
          `LLM [${label}:${modelName}] temporarily unavailable. Retrying in ${waitTime}ms...`
        );
        await delay(waitTime);
      }
    }
  }

  throw lastError ?? new Error('All models in the fallback chain failed.');
}