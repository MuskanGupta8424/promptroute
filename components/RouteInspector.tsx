'use client';

import React from 'react';
import { InspectorTelemetry } from '@/lib/types';

interface RouteInspectorProps {
  visible: boolean;
  telemetry: InspectorTelemetry;
  fallbackEnabled?: boolean;
}

export default function RouteInspector({
  visible,
  telemetry,
  fallbackEnabled = true,
}: RouteInspectorProps) {
  if (!visible) return null;

  const isHit = telemetry.status === 'Cache hit';
  const isRag = telemetry.status === 'RAG bypass';

  return (
    <aside
      aria-label="Route and cache inspector"
      className="hidden lg:flex flex-col gap-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-l border-light-outline-variant dark:border-dark-outline-variant p-gutter-md min-h-screen"
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
          Route inspector
        </h2>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          log #{telemetry.logNumber}
        </span>
      </div>

      {/* Pipeline Trace Card */}
      <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
        <header className="flex items-center justify-between">
          <h3 className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Execution path
          </h3>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm ${
              isHit
                ? 'bg-success-container text-on-success-container'
                : isRag
                ? 'bg-light-surface-variant text-light-primary'
                : 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {telemetry.status}
          </span>
        </header>

        <ol className="flex flex-col gap-gutter-sm pt-1">
          <li className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full bg-success mt-1 shrink-0"
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                JWT &amp; Rate limit
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {telemetry.rateLimitRemaining}/{telemetry.rateLimitLimit}
            </span>
          </li>
          <li className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full mt-1 shrink-0 ${
                  isHit
                    ? 'bg-success'
                    : isRag
                    ? 'bg-warning'
                    : 'bg-light-outline dark:bg-dark-outline'
                }`}
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                Redis lookup
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {telemetry.redisStatus}
            </span>
          </li>
          <li className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary mt-1 shrink-0"
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                LLM router
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {telemetry.model}
            </span>
          </li>
          <li className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full bg-success mt-1 shrink-0"
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                PostgreSQL log
              </span>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {telemetry.postgresStatus}
            </span>
          </li>
        </ol>
      </article>

      {/* Telemetry Card */}
      <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
        <header>
          <h3 className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Last completion
          </h3>
        </header>
        <dl className="grid grid-cols-2 gap-gutter-sm">
          <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
            <dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Latency
            </dt>
            <dd className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {telemetry.latencyMs} ms
            </dd>
          </div>
          <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low">
            <dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tokens
            </dt>
            <dd className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {telemetry.inputTokens} / {telemetry.outputTokens}
            </dd>
          </div>
          <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low col-span-2">
            <dt className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Redis cache key
            </dt>
            <dd
              title={telemetry.cacheKey}
              className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface truncate"
            >
              {telemetry.cacheKey}
            </dd>
          </div>
        </dl>
      </article>

      {/* Fallback & Provider Config */}
      <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
        <header className="flex items-center justify-between">
          <h3 className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Fallback policy
          </h3>
          <span
            className={`font-mono text-mono-sm ${
              fallbackEnabled
                ? 'text-success'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {fallbackEnabled ? 'Ready' : 'Disabled'}
          </span>
        </header>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Retries once on timeout via{' '}
          <code className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
            claude-3.5-haiku
          </code>{' '}
          using identical SSE framing.
        </p>
      </article>
    </aside>
  );
}
