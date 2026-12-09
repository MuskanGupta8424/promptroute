import { RagChunk, RagDocument } from './types';

const DEFAULT_ARCHITECTURE_CHUNKS: string[] = [
  'PromptRoute Architecture Overview: PromptRoute is an intelligent LLM routing gateway with semantic caching, retrieval-augmented generation (RAG), and telemetry logging.',
  'Request Pipeline Step 1: Incoming POST /api/chat requests pass through JWT authentication and a sliding-window rate limiter capped at 60 requests per minute per user.',
  'Request Pipeline Step 2: Prompt normalization trims leading/trailing whitespace and converts text to lowercase before computing a SHA-256 digest.',
  'Redis Cache Key Format: Normalized prompts are stored under keys formatted as cache:<model>:<sha256_hex> with a default Time-To-Live (TTL) of 3600 seconds.',
  'Cache Hit Behavior: When Redis returns a cached payload and bypass_cache is false, the router streams the cached response over Server-Sent Events in under 20 ms with zero upstream token cost.',
  'Cache Bypass Rules: Requests with an attached PDF document or Fresh Answer enabled automatically bypass Redis lookup so answers reflect uploaded document context or fresh model reasoning.',
  'PostgreSQL Logging Schema: Every completed request writes an immutable row to interaction_logs containing prompt_hash, model, cache_hit, input_tokens, output_tokens, and latency_ms.',
  'Composite B-Tree Indexing: The index idx_logs_created_cache on interaction_logs (created_at DESC) INCLUDE (cache_hit, model, latency_ms) allows index-only scans for GET /api/stats/summary.',
  'Server-Sent Events Framing: Responses stream incrementally as SSE events (meta, chunk, done) so the UI renders tokens in real time and supports mid-stream cancellation via AbortController.',
  'Fallback Provider Policy: If the primary upstream model times out or returns a transient 5xx error and automatic fallback is enabled, PromptRoute retries once via claude-3.5-haiku.',
  'FastAPI RAG Pipeline: POST /api/documents accepts PDF uploads, splits extracted text into overlapping 450-character chunks, and generates 384-dimensional embeddings.',
  'Embedding Model Specification: The RAG service uses sentence-transformers/all-MiniLM-L6-v2 producing L2-normalized 384-dim dense vectors for cosine similarity retrieval.',
  'Top-K Context Retrieval: For RAG queries, the retriever selects the top 4 highest-scoring document chunks and injects them into the system prompt before streaming.',
  'Model Tier Routing: Fast tier (gpt-4o-mini) targets sub-500ms latency for short Q&A; Balanced tier (claude-3.5-sonnet) handles code & synthesis; Reasoning tier (o3-mini) handles deep multi-step logic.',
  'User Preferences Storage: PUT /api/users/me/preferences persists default_model, response_tone (technical, neutral, detailed), preferred_language, and cache/fallback toggles.',
  'Security & Password Hashing: User credentials are salted and hashed using cryptographic key derivation before persistence; session tokens are signed with HMAC-SHA256.',
  'Telemetry KPIs: The usage dashboard aggregates total requests, Redis cache hit percentage, average latency across hits vs misses, and fallback trigger rate over 24h, 7d, and 30d windows.',
  'Markdown Export: Conversations can be exported directly from the workspace toolbar as clean Markdown files preserving model attribution, timestamps, and code blocks.',
  'Route Inspector Telemetry: Each assistant message updates the right-hand Route Inspector with execution path steps, Redis lookup latency, token counts, and full cache key.',
  'React Stream Cleanup: The useStreamChat hook aborts active fetch streams on unmount or when the user clicks Stop stream, preventing stale state updates.',
  'Chunk Overlap Rationale: A 60-character overlap between consecutive PDF chunks preserves sentence boundaries and cross-paragraph references during vector retrieval.',
  'Token Accounting: Cache hits record input tokens for accounting while reporting 0 upstream output tokens consumed from the LLM provider.',
  'Latency Benchmarks: Typical Redis HIT latency is 2–15 ms; Fast tier MISS latency averages 420 ms; RAG retrieval adds ~90 ms for embedding and similarity ranking.',
  'Operational Resilience: Failed upstream calls propagate structured error events over SSE rather than masking outages, allowing users to retry or inspect route diagnostics.',
];

export function createDefaultRagDocument(): RagDocument {
  return {
    id: 'doc-promptroute-arch',
    filename: 'PromptRoute_Architecture.pdf',
    sizeBytes: 1468006,
    chunkCount: DEFAULT_ARCHITECTURE_CHUNKS.length,
    embeddingDim: 384,
    chunks: DEFAULT_ARCHITECTURE_CHUNKS.map((text, index) => ({ index, text })),
    uploadedAt: new Date().toISOString(),
  };
}

function decodePdfLiteralStrings(raw: string): string {
  const extracted: string[] = [];
  // Extract text inside PDF Tj / TJ string literals (...)
  const parenRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(raw)) !== null) {
    const cleaned = match[1]
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\([()\\])/g, '$1')
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .trim();
    if (cleaned.length >= 3 && /[a-zA-Z]{2,}/.test(cleaned)) {
      extracted.push(cleaned);
    }
  }
  return extracted.join(' ');
}

export function extractTextFromBuffer(buffer: Buffer, filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv') || lower.endsWith('.json')) {
    return buffer.toString('utf8');
  }

  const rawLatin = buffer.toString('latin1');
  const pdfStrings = decodePdfLiteralStrings(rawLatin);
  if (pdfStrings.length > 80) {
    return pdfStrings;
  }

  // Fallback: extract printable ASCII runs (for simple/uncompressed PDFs or text-bearing binaries)
  const asciiRuns = rawLatin.match(/[A-Za-z0-9 ,.;:!?'"()\-_/]{12,}/g) || [];
  const filtered = asciiRuns.filter(
    (run) =>
      !/^(obj|endobj|stream|endstream|xref|trailer|startxref|FlateDecode|Type|Font|Page|Catalog)/.test(
        run.trim()
      )
  );
  const combined = filtered.join(' ').replace(/\s+/g, ' ').trim();
  if (combined.length > 40) {
    return combined;
  }

  return `Document "${filename}" uploaded (${Math.round(buffer.length / 1024)} KB). Binary/compressed PDF streams detected; indexed metadata and filename context for RAG retrieval.`;
}

export function chunkText(text: string, chunkSize = 460, overlap = 60): RagChunk[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return [{ index: 0, text: 'Empty document.' }];
  }

  const chunks: RagChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < normalized.length && index < 200) {
    let end = Math.min(start + chunkSize, normalized.length);
    if (end < normalized.length) {
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastSpace > start + chunkSize * 0.5) {
        end = lastSpace;
      }
    }
    const slice = normalized.slice(start, end).trim();
    if (slice) {
      chunks.push({ index, text: slice });
      index++;
    }
    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

export function retrieveTopChunks(
  query: string,
  document: RagDocument,
  topK = 4
): RagChunk[] {
  const queryTerms = new Set(tokenize(query));
  if (queryTerms.size === 0 || document.chunks.length === 0) {
    return document.chunks.slice(0, topK);
  }

  const scored = document.chunks.map((chunk) => {
    const chunkTokens = tokenize(chunk.text);
    if (chunkTokens.length === 0) return { chunk, score: 0 };

    let hits = 0;
    for (const token of chunkTokens) {
      if (queryTerms.has(token)) hits++;
    }

    // Cosine-style length-normalized score
    const score = hits / Math.sqrt(chunkTokens.length * queryTerms.size);
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK);

  // If no lexical overlap at all, still return leading chunks for general document summaries
  if (top.every((item) => item.score === 0)) {
    return document.chunks.slice(0, topK);
  }

  return top.map((item) => item.chunk);
}
