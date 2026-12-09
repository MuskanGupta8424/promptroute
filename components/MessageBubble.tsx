'use client';

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import { Bot, Zap, Copy, Check, ThumbsUp, ThumbsDown, FileText, Loader2, ImageIcon } from 'lucide-react';
import { ChatMessage } from '@/lib/types';

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  onFeedback?: (messageId: string, feedback: 'up' | 'down') => void;
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const rawText = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-([\w-]+)/.exec(className || '');
  const language = langMatch ? langMatch[1] : 'code';

  // Detect optional comment header like "-- sql · schema.sql" or "// javascript · utils/hash.js"
  const lines = rawText.split('\n');
  let headerLabel = language;
  let codeBody = rawText;
  if (
    lines.length > 1 &&
    (lines[0].startsWith('-- ') || lines[0].startsWith('// ')) &&
    lines[0].includes('·')
  ) {
    headerLabel = lines[0].replace(/^(--|\/\/)\s*/, '').trim();
    codeBody = lines.slice(1).join('\n');
  }

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(codeBody).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-md bg-light-inverse-surface dark:bg-dark-surface-container-lowest text-light-inverse-on-surface dark:text-dark-on-surface overflow-hidden my-2 border border-light-outline-variant/20">
      <div className="flex items-center justify-between px-3 py-2 border-b border-light-outline-variant/20">
        <span className="font-mono text-mono-sm text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant">
          {headerLabel}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded text-light-inverse-on-surface dark:text-dark-on-surface hover:bg-light-surface/10 font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer"
        >
          {copied ? (
            <Check className="w-[14px] h-[14px]" aria-hidden="true" />
          ) : (
            <Copy className="w-[14px] h-[14px]" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy snippet'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-mono-md leading-relaxed">
        <code>{codeBody}</code>
      </pre>
    </div>
  );
}

export default function MessageBubble({
  message,
  isStreaming = false,
  onFeedback,
}: MessageBubbleProps) {
  // 👇 Detect if this is an image model
const isImageModel = String(message.model).includes('dall') || String(message.model) === 'image-gen';
const isGeneratingImage = isImageModel && isStreaming && !message.content;

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-xl rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-gutter-md py-3 flex flex-col gap-1">
          <p className="font-body text-body-md text-pretty whitespace-pre-wrap">
            {message.content}
          </p>
          <span className="font-mono text-mono-sm text-light-on-primary/80 dark:text-dark-on-primary/80 self-end tabular-nums">
            {message.timestampLabel} · {message.model}
          </span>
        </div>
      </div>
    );
  }

  const isHit = message.cacheStatus === 'HIT';
  const isRag = message.cacheStatus === 'BYPASS';

  return (
    <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
      <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary">
            <Bot className="w-[15px] h-[15px]" aria-hidden="true" />
          </span>
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            PromptRoute · {message.model}
          </span>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {isStreaming ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md">
              {isImageModel ? 'Generating image...' : 'Streaming SSE...'}
            </span>
          ) : isHit ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums"
            >
              <Zap className="w-[14px] h-[14px]" aria-hidden="true" />
              <span>Cache hit · {message.latencyMs ?? 14} ms</span>
            </span>
          ) : isRag ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary font-label text-label-md tabular-nums">
              <FileText className="w-[14px] h-[14px]" aria-hidden="true" />
              <span>
                RAG · {message.latencyMs ?? 510} ms
              </span>
            </span>
          ) : isImageModel ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-primary-container text-on-primary-container font-label text-label-md tabular-nums">
              <ImageIcon className="w-[14px] h-[14px]" aria-hidden="true" />
              <span>Image · {message.latencyMs ?? 3500} ms</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md tabular-nums">
              Cache miss · {message.latencyMs ?? 610} ms
            </span>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
        <div className="font-body text-body-md text-pretty max-w-prose space-y-3 leading-relaxed">
          {isGeneratingImage ? (
            // 👇 Show a loading spinner while the image is generating
            <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant italic py-4">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Painting pixels... (this may take a few seconds)</span>
            </div>
          ) : (
            <Markdown
              components={{
                p({ children }) {
                  return <p className="font-body text-body-md text-pretty">{children}</p>;
                },
                pre({ children }) {
                  return <>{children}</>;
                },
                // 👇 Add the image renderer here to constrain size
                img({ src, alt }) {
                   if (!src || src === '') return null;
                  return (
                    <img
                      src={src}
                      alt={alt || 'Generated Image'}
                      className="max-w-full h-auto rounded-lg border border-light-outline-variant dark:border-dark-outline-variant my-3 shadow-sm"
                      style={{ maxHeight: '400px' }}
                    />
                  );
                },
                code({ className, children }) {
                  const isBlock =
                    Boolean(className?.startsWith('language-')) ||
                    String(children ?? '').includes('\n');
                  if (isBlock) {
                    return <CodeBlock className={className}>{children}</CodeBlock>;
                  }
                  return (
                    <code className="font-mono text-mono-md bg-light-surface-container dark:bg-dark-surface-container px-1.5 py-0.5 rounded-sm">
                      {children}
                    </code>
                  );
                },
                ul({ children }) {
                  return <ul className="list-disc pl-5 space-y-1">{children}</ul>;
                },
                ol({ children }) {
                  return <ol className="list-decimal pl-5 space-y-1">{children}</ol>;
                },
              }}
            >
              {message.content || (isStreaming ? (isImageModel ? '' : 'Connecting to route...') : '')}
            </Markdown>
          )}
        </div>
      </div>

      {!isStreaming && (
        <footer className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate max-w-[75%]">
            {isImageModel
              ? `Image Generation · 0 upstream tok · TTL ${message.ttlSeconds ?? 3600}s`
              : isHit
              ? `key: ${message.cacheKey || 'cache'} · 0 upstream tok`
              : isRag
              ? `${message.ragFilename || 'PDF'} · ${message.ragChunkCount ?? 4} chunks · ${message.inputTokens ?? 0} in · ${message.outputTokens ?? 0} out tok`
              : `${message.inputTokens ?? 0} in · ${message.outputTokens ?? 0} out tok · TTL ${message.ttlSeconds ?? 3600}s`}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onFeedback?.(message.id, 'up')}
              aria-label="Thumbs up"
              aria-pressed={message.feedback === 'up'}
              className={`inline-flex items-center justify-center w-7 h-7 rounded transition-colors cursor-pointer ${
                message.feedback === 'up'
                  ? 'bg-success-container text-on-success-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface'
              }`}
            >
              <ThumbsUp className="w-[15px] h-[15px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onFeedback?.(message.id, 'down')}
              aria-label="Thumbs down"
              aria-pressed={message.feedback === 'down'}
              className={`inline-flex items-center justify-center w-7 h-7 rounded transition-colors cursor-pointer ${
                message.feedback === 'down'
                  ? 'bg-light-error-container text-light-on-error-container'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface'
              }`}
            >
              <ThumbsDown className="w-[15px] h-[15px]" aria-hidden="true" />
            </button>
          </div>
        </footer>
      )}
    </article>
  );
}