# 🚀 PromptRoute - GenAI Gateway & Chat Interface

PromptRoute is a production-ready, full-stack GenAI chat application that intelligently routes user queries to the best LLM pipeline. It features automated model fallbacks, Redis semantic caching, Document Q&A (RAG), AI image generation, and comprehensive E2E testing.

## 🌟 Key Features

*   **Smart LLM Routing & Fallback:** Automatically retries failed requests and falls back to a secondary model (e.g., `gpt-oss-120b` to `gpt-oss-20b`) if the primary provider times out or hits rate limits.
*   **High-Speed Redis Caching:** Intercepts repeated prompts and serves cached responses in under **20ms**, saving API costs and improving latency.
*   **Context Window Management:** Uses `js-tiktoken` to dynamically truncate chat history, ensuring requests never exceed the LLM's token limits.
*   **Retrieval-Augmented Generation (RAG):** Upload PDFs/TXTs, which are chunked, embedded, and used to ground the LLM's responses.
*   **AI Image Generation:** Supports automatic image generation using magic commands (e.g., `--create a cyberpunk cat`) via Pollinations/HuggingFace APIs.
*   **Rate Limiting:** Sliding-window rate limiter (60 req/min) using Upstash Redis to prevent API abuse.
*   **Usage Dashboard:** Real-time telemetry with Chart.js showing cache hit rates, latency, and model usage.
*   **Robust E2E Testing:** Full Playwright test suite covering authentication, chat flow, RAG deletion, and error handling.

## 🛠️ Tech Stack

*   **Frontend:** Next.js 15 (App Router), React, Tailwind CSS, Lucide Icons, Chart.js
*   **Backend:** Next.js API Routes (Node.js), Server-Sent Events (SSE) for streaming
*   **Database:** PostgreSQL (Neon) for users, chats, messages, and interaction logs
*   **Caching:** Upstash Redis for prompt caching and rate limiting
*   **AI Providers:** OpenAI-compatible SDK (Groq/OpenRouter for text), HuggingFace/Pollinations (for images)
*   **Testing:** Playwright (Hybrid strategy: Mocked UI tests + Real E2E tests)

## 🚀 Getting Started (Local Setup)

### 1. Clone the repository
```bash
git clone https://github.com/MuskanGupta8424/promptroute.git
cd promptroute