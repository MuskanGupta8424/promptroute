export type ModelId = 'gpt-4o-mini' | 'claude-3.5-sonnet' | 'o3-mini' | 'rag-minilm' | 'dall-e-3';

export type ResponseTone = 'technical' | 'neutral' | 'detailed';
export type PreferredLanguage = 'en' | 'es' | 'de' | 'ja';

export interface UserPreferences {
  defaultModel: ModelId;
  tone: ResponseTone;
  language: PreferredLanguage;
  enableCache: boolean;
  enableFallback: boolean;
  theme?: 'light' | 'dark';
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  initials: string;
  preferences: UserPreferences;
}

export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS' | 'FALLBACK';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: ModelId | 'claude-3.5-haiku';
  createdAt: string;
  timestampLabel: string;
  cacheStatus?: CacheStatus;
  latencyMs?: number;
  cacheKey?: string;
  inputTokens?: number;
  outputTokens?: number;
  ttlSeconds?: number;
  ragFilename?: string;
  ragChunkCount?: number;
  feedback?: 'up' | 'down' | null;
}

export interface ChatThread {
  id: string;
  numericId: number;
  title: string;
  group: 'today' | 'week';
  updatedAt: string;
  model: ModelId;
  messages: ChatMessage[];
}

export interface InteractionLog {
  id: string;
  logNumber: number;
  promptHash: string;
  model: string;
  cacheStatus: CacheStatus;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  createdAt: string;
}

export interface RagChunk {
  index: number;
  text: string;
}

export interface RagDocument {
  id: string;
  filename: string;
  sizeBytes: number;
  chunkCount: number;
  embeddingDim: number;
  chunks: RagChunk[];
  uploadedAt: string;
}

export interface InspectorTelemetry {
  logNumber: number;
  status: 'Cache hit' | 'Cache miss' | 'RAG bypass' | 'Fallback' | 'Streaming';
  rateLimitRemaining: number;
  rateLimitLimit: number;
  redisStatus: string;
  model: string;
  postgresStatus: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cacheKey: string;
}

export interface UsageStatsSummary {
  range: '7d' | '30d' | '24h';
  totalRequests: number;
  requestsDeltaPct: string;
  cacheHitRate: number;
  cacheHits: number;
  cacheMisses: number;
  avgLatencyMs: number;
  avgHitLatencyMs: number;
  fallbackTriggers: number;
  fallbackRate: number;
  requestsPerDay: {
    labels: string[];
    hits: number[];
    misses: number[];
  };
  latencyPerModel: {
    labels: string[];
    values: number[];
  };
  usagePerModel: {
    labels: string[];
    values: number[];
  };
  recentLogs: InteractionLog[];
}
