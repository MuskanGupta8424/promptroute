'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Menu, TrendingUp, Zap, Gauge, GitFork } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { UsageStatsSummary } from '@/lib/types';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend
);

export default function UsageDashboardPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [range, setRange] = useState<'7d' | '30d' | '24h'>('7d');
  const [stats, setStats] = useState<UsageStatsSummary | null>(null);
  const loading = !stats || stats.range !== range;

  const requestsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const latencyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelUsageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheRateCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/stats/summary?range=${range}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: UsageStatsSummary) => {
        if (active) {
          setStats(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [range]);

  useEffect(() => {
    if (!stats) return;

    const isDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');
    const textColor = isDark ? '#C4C5D5' : '#444653';
    const gridColor = isDark ? '#272A2D' : '#E6E8EB';

    Chart.defaults.font.family = 'var(--font-body), "Instrument Sans", sans-serif';
    Chart.defaults.color = textColor;

    const charts: Chart[] = [];

    if (requestsCanvasRef.current) {
      charts.push(
        new Chart(requestsCanvasRef.current, {
          type: 'bar',
          data: {
            labels: stats.requestsPerDay.labels,
            datasets: [
              {
                label: 'Redis Cache Hit',
                data: stats.requestsPerDay.hits,
                backgroundColor: '#0F766E',
                borderRadius: 4,
              },
              {
                label: 'LLM Miss',
                data: stats.requestsPerDay.misses,
                backgroundColor: '#1E40AF',
                borderRadius: 4,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { stacked: true, grid: { display: false } },
              y: { stacked: true, grid: { color: gridColor } },
            },
            plugins: { legend: { position: 'bottom' } },
          },
        })
      );
    }

    if (latencyCanvasRef.current) {
      charts.push(
        new Chart(latencyCanvasRef.current, {
          type: 'bar',
          data: {
            labels: stats.latencyPerModel.labels,
            datasets: [
              {
                label: 'Avg Latency (ms)',
                data: stats.latencyPerModel.values,
                backgroundColor: [
                  '#0F766E',
                  '#1E40AF',
                  '#3755C3',
                  '#526FDE',
                  '#BA0035',
                ],
                borderRadius: 4,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { color: gridColor } },
              y: { grid: { display: false } },
            },
            plugins: { legend: { display: false } },
          },
        })
      );
    }

    if (modelUsageCanvasRef.current) {
      charts.push(
        new Chart(modelUsageCanvasRef.current, {
          type: 'bar',
          data: {
            labels: stats.usagePerModel.labels,
            datasets: [
              {
                label: 'Queries',
                data: stats.usagePerModel.values,
                backgroundColor: '#00288E',
                borderRadius: 6,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { grid: { display: false } },
              y: { grid: { color: gridColor } },
            },
            plugins: { legend: { display: false } },
          },
        })
      );
    }

    if (cacheRateCanvasRef.current) {
      const missRate = Number((100 - stats.cacheHitRate).toFixed(1));
      charts.push(
        new Chart(cacheRateCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels: [
              `Cache Hit (${stats.cacheHitRate}%)`,
              `Cache Miss (${missRate}%)`,
            ],
            datasets: [
              {
                data: [stats.cacheHits, stats.cacheMisses],
                backgroundColor: ['#0F766E', isDark ? '#323538' : '#E0E3E6'],
                borderWidth: 0,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: { position: 'bottom' } },
          },
        })
      );
    }

    return () => {
      for (const c of charts) c.destroy();
    };
  }, [stats]);

  const rangeLabel =
    range === '30d'
      ? 'Last 30 days'
      : range === '24h'
      ? 'Last 24 hours'
      : 'Last 7 days';

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-[260px_minmax(0,1fr)] bg-light-surface dark:bg-dark-surface">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="flex flex-col min-h-screen bg-light-surface dark:bg-dark-surface min-w-0">
        <header className="sticky top-0 z-20 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open chat sidebar"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <Menu className="w-[20px] h-[20px]" aria-hidden="true" />
            </button>
            <div className="flex flex-col">
              <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Usage &amp; Cache Telemetry
              </h1>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {/* GET /api/stats/summary  */}
                · {rangeLabel} 
                {/* · PostgreSQL + Redis */}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <label className="flex items-center gap-1.5">
              <span className="sr-only">Time range</span>
              <select
                value={range}
                onChange={(e) =>
                  setRange(e.target.value as '7d' | '30d' | '24h')
                }
                className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant pl-3 pr-8 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary cursor-pointer"
              >
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="24h">Last 24 hours</option>
              </select>
            </label>
          </div>
        </header>

        <div className="p-gutter-md lg:p-gutter-lg max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
          {/* Top KPI Row */}
          <section
            aria-label="Summary metrics"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
          >
            <article className="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Total requests
                </span>
                <TrendingUp
                  className="w-[18px] h-[18px] text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {loading || !stats
                    ? '—'
                    : stats.totalRequests.toLocaleString()}
                </span>
                <span className="font-mono text-mono-sm text-success tabular-nums">
                  {stats?.requestsDeltaPct || '+14.2%'}
                </span>
              </div>
            </article>

            <article className="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Redis cache hit rate
                </span>
                <Zap
                  className="w-[18px] h-[18px] text-success"
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {loading || !stats ? '—' : `${stats.cacheHitRate}%`}
                </span>
                <span className="font-mono text-mono-sm text-success tabular-nums">
                  {stats ? `${stats.cacheHits.toLocaleString()} hits` : '—'}
                </span>
              </div>
            </article>

            <article className="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Average latency
                </span>
                <Gauge
                  className="w-[18px] h-[18px] text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {loading || !stats ? '—' : `${stats.avgLatencyMs} ms`}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {stats ? `${stats.avgHitLatencyMs} ms hit` : '—'}
                </span>
              </div>
            </article>

            <article className="h-full rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fallback triggers
                </span>
                <GitFork
                  className="w-[18px] h-[18px] text-warning"
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {loading || !stats ? '—' : stats.fallbackTriggers}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {stats ? `${stats.fallbackRate}%` : '—'}
                </span>
              </div>
            </article>
          </section>

          {/* Chart.js Grid */}
          <section
            aria-label="Usage charts"
            className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md"
          >
            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Requests per day
                </h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cache hits vs LLM misses
                </span>
              </header>
              <div className="h-64 w-full">
                <canvas
                  ref={requestsCanvasRef}
                  aria-label="Requests per day chart"
                />
              </div>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Average latency per model (ms)
                </h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Lower is faster
                </span>
              </header>
              <div className="h-64 w-full">
                <canvas
                  ref={latencyCanvasRef}
                  aria-label="Average latency per model chart"
                />
              </div>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Usage per model
                </h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {stats
                    ? `${stats.totalRequests.toLocaleString()} total queries`
                    : '—'}
                </span>
              </header>
              <div className="h-64 w-full">
                <canvas
                  ref={modelUsageCanvasRef}
                  aria-label="Usage per model chart"
                />
              </div>
            </article>

            <article className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Cache hit rate
                </h2>
                <span className="font-mono text-mono-sm text-success tabular-nums">
                  {stats ? `${stats.cacheHitRate}% overall` : '—'}
                </span>
              </header>
              <div className="h-64 w-full flex items-center justify-center">
                <canvas
                  ref={cacheRateCanvasRef}
                  aria-label="Cache hit rate chart"
                />
              </div>
            </article>
          </section>

          {/* Recent interaction_logs Table */}
          <section
            aria-label="Recent interaction logs"
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
          >
            <header className="px-gutter-md py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Recent interaction_logs
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                PostgreSQL · latest {stats?.recentLogs.length ?? 4} rows
              </span>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <th className="px-gutter-md py-2.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      Prompt hash
                    </th>
                    <th className="px-gutter-md py-2.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      Model
                    </th>
                    <th className="px-gutter-md py-2.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      Cache
                    </th>
                    <th className="px-gutter-md py-2.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      Tokens
                    </th>
                    <th className="px-gutter-md py-2.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      Latency
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                  {(stats?.recentLogs || []).map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-light-surface-container-low/50 dark:hover:bg-dark-surface-container/50"
                    >
                      <td className="px-gutter-md py-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {log.promptHash}
                      </td>
                      <td className="px-gutter-md py-3 font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {log.model}
                      </td>
                      <td className="px-gutter-md py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm ${
                            log.cacheStatus === 'HIT'
                              ? 'bg-success-container text-on-success-container'
                              : log.cacheStatus === 'FALLBACK'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {log.cacheStatus}
                        </span>
                      </td>
                      <td className="px-gutter-md py-3 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {log.inputTokens} / {log.outputTokens}
                      </td>
                      <td className="px-gutter-md py-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {log.latencyMs.toLocaleString()} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
