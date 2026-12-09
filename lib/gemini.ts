import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ChatMessage, ModelId, PreferredLanguage, RagChunk, ResponseTone } from './types';

let client: GoogleGenAI | null = null;

// ── Model chain ─────────────────────────────────────────────────
const PRIMARY_MODEL = 'gemini-3.7-flash';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export interface ModelUsedInfo {
  model: string;
  wasFallback: boolean;
}

function getErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const err = error as {
    status?: number;
    code?: number | string;
    error?: { code?: number; status?: string };
  };
  const status = Number(err.status ?? err.code ?? err.error?.code);
  if (Number.isFinite(status)) return status;
  if (err.error?.status === 'UNAVAILABLE') return 503;
  if (err.error?.status === 'RESOURCE_EXHAUSTED') return 429;
  return null;
}

// Transient: retry same model after backoff
function isRetryableError(error: unknown): boolean {
  const status = getErrorStatus(error);
  return [429, 500, 502, 503, 504].includes(status ?? 0);
}

// Model-level: retrying same model is pointless — jump to fallback
function shouldTriggerFallback(error: unknown): boolean {
  const status = getErrorStatus(error);
  return [400, 404, 405].includes(status ?? 0);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return client;
}

function getThinkingLevelForModel(model: ModelId): ThinkingLevel {
  switch (model) {
    case 'gpt-4o-mini':      return ThinkingLevel.LOW;
    case 'claude-3.5-sonnet': return ThinkingLevel.MEDIUM;
    case 'o3-mini':           return ThinkingLevel.HIGH;
    case 'rag-minilm':
    default:                  return ThinkingLevel.LOW;
  }
}

function buildSystemInstruction(options: {
  model: ModelId;
  tone: ResponseTone;
  language: PreferredLanguage;
  ragChunks?: RagChunk[];
  ragFilename?: string;
}): string {
  const toneGuide: Record<ResponseTone, string> = {
    technical: 'Be technical, crisp, and concise. Use fenced code blocks with language tags when showing code or SQL.',
    neutral:   'Be clear, balanced, and straightforward.',
    detailed:  'Provide thorough explanations with concrete examples and step-by-step code snippets.',
  };
  const langMap: Record<PreferredLanguage, string> = {
    en: 'English', es: 'Spanish', de: 'German', ja: 'Japanese',
  };

  let instruction = `You are PromptRoute, an expert engineering assistant routing requests for the "${options.model}" tier.
Tone: ${toneGuide[options.tone]}
Respond in ${langMap[options.language]}.
Format code snippets with standard Markdown fenced blocks.`;

  if (options.ragChunks && options.ragChunks.length > 0) {
    const contextBlock = options.ragChunks
      .map((c) => `[Chunk #${c.index + 1}] ${c.text}`)
      .join('\n\n');
    instruction += `\n\nRAG Context retrieved from "${options.ragFilename ?? 'uploaded document'}" (all-MiniLM-L6-v2 top ${options.ragChunks.length} chunks):\n${contextBlock}\n\nGround your answer in these retrieved chunks and cite chunk numbers when relevant. If the answer is not in the document, state that clearly.`;
  }
  return instruction;
}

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
  const ai = getGeminiClient();
  const thinkingLevel = getThinkingLevelForModel(params.model);

  const systemInstruction = buildSystemInstruction({
    model: params.model,
    tone: params.tone,
    language: params.language,
    ragChunks: params.ragChunks,
    ragFilename: params.ragFilename,
  });

  const recentHistory = params.history.slice(-8).map((msg) => ({
    role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
    parts: [{ text: msg.content }],
  }));

  const contents = [
    ...recentHistory,
    { role: 'user' as const, parts: [{ text: params.prompt }] },
  ];

  const maxRetries = 2;
  const enableFallback = params.enableFallback !== false;

  const modelChain: Array<{ name: string; isFallback: boolean }> = [
    { name: PRIMARY_MODEL, isFallback: false },
  ];
  if (enableFallback) {
    modelChain.push({ name: FALLBACK_MODEL, isFallback: true });
  }

  let lastError: unknown = null;

  for (let modelIndex = 0; modelIndex < modelChain.length; modelIndex++) {
    const { name: modelName, isFallback } = modelChain[modelIndex];
    const label = isFallback ? 'fallback' : 'primary';

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let hasStreamedContent = false;

      try {
        console.log(`Gemini [${label}:${modelName}] attempt ${attempt + 1}/${maxRetries + 1}`);

        const stream = await ai.models.generateContentStream({
          model: modelName,
          contents,
          config: { systemInstruction, thinkingConfig: { thinkingLevel } },
        });

        let notified = false;

        for await (const chunk of stream) {
          if (!notified) {
            params.onModelUsed?.({ model: modelName, wasFallback: isFallback });
            notified = true;
          }
          if (chunk.text) {
            hasStreamedContent = true;
            yield chunk.text;
          }
        }

        if (!notified) {
          params.onModelUsed?.({ model: modelName, wasFallback: isFallback });
        }
        return;
      } catch (error) {
        if (hasStreamedContent) {
          throw error;
        }

        const retryable = isRetryableError(error);
        const fallbackWorthy = shouldTriggerFallback(error);

        // Model-level failure + we have a fallback → skip retries, try fallback
        if (!retryable && fallbackWorthy && !isFallback && enableFallback) {
          console.warn(
            `Gemini [${label}:${modelName}] model-level failure (${getErrorStatus(error)}). Skipping retries, moving to fallback.`
          );
          lastError = error;
          break;
        }

        if (!retryable) {
          console.error(`Gemini [${label}:${modelName}] non-retryable:`, error);
          throw error;
        }

        if (attempt === maxRetries) {
          lastError = error;
          if (isFallback) throw lastError;
          break;
        }

        const waitTime = 1000 * Math.pow(2, attempt);
        console.warn(`Gemini [${label}:${modelName}] temporarily unavailable. Retrying in ${waitTime}ms...`);
        await delay(waitTime);
      }
    }
  }

  throw lastError ?? new Error('All models in the fallback chain failed.');
}