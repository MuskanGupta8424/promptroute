'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, LogOut } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { useApp } from '@/components/AppProvider';
import { ModelId, PreferredLanguage, ResponseTone, UserPreferences } from '@/lib/types';

export default function PreferencesPage() {
  const router = useRouter();
  const { user, savePreferences, signOut } = useApp();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [draft, setDraft] = useState<Partial<UserPreferences>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const defaultModel: ModelId =
    draft.defaultModel ?? user?.preferences.defaultModel ?? 'gpt-4o-mini';
  const tone: ResponseTone =
    draft.tone ?? user?.preferences.tone ?? 'technical';
  const language: PreferredLanguage =
    draft.language ?? user?.preferences.language ?? 'en';
  const enableCache: boolean =
    draft.enableCache ?? user?.preferences.enableCache ?? true;
  const enableFallback: boolean =
    draft.enableFallback ?? user?.preferences.enableFallback ?? true;
  const theme: 'light' | 'dark' =
    draft.theme ?? user?.preferences.theme ?? 'light';

  const setDefaultModel = (v: ModelId) =>
    setDraft((prev) => ({ ...prev, defaultModel: v }));
  const setTone = (v: ResponseTone) =>
    setDraft((prev) => ({ ...prev, tone: v }));
  const setLanguage = (v: PreferredLanguage) =>
    setDraft((prev) => ({ ...prev, language: v }));
  const setEnableCache = (v: boolean) =>
    setDraft((prev) => ({ ...prev, enableCache: v }));
  const setEnableFallback = (v: boolean) =>
    setDraft((prev) => ({ ...prev, enableFallback: v }));
  const setTheme = (v: 'light' | 'dark') =>
    setDraft((prev) => ({ ...prev, theme: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMessage(null);
    try {
      await savePreferences({
        defaultModel,
        tone,
        language,
        enableCache,
        enableFallback,
        theme,
      });
      setDraft({});
      setSaveMessage('Preferences saved to PostgreSQL.');
      setTimeout(() => setSaveMessage(null), 3000);
    } catch {
      setSaveMessage('Unable to save preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-[260px_minmax(0,1fr)] bg-light-surface dark:bg-dark-surface">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="flex flex-col min-h-screen bg-light-surface dark:bg-dark-surface min-w-0">
        <header className="sticky top-0 z-20 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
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
                User Preferences
              </h1>
              {/* <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                PUT /api/users/me/preferences · Stored in PostgreSQL
              </span> */}
            </div>
          </div>
        </header>

        <div className="p-gutter-md lg:p-gutter-lg max-w-3xl w-full mx-auto flex flex-col gap-gutter-lg">
          {/* Profile Identity Card */}
          <section
            aria-label="Account identity"
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
          >
            <div className="flex items-center gap-gutter-md">
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-headline text-title-md">
                {user?.initials || 'ML'}
              </span>
              <div className="flex flex-col">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {user?.name || 'Maya Lin'}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {user?.email || 'maya.lin@promptroute.dev'} · JWT authenticated
                </p>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                Session active
              </span>
              <Link
                href="/login"
                className="px-3 py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container whitespace-nowrap"
              >
                Switch account
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-[14px] h-[14px]" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </section>

          {/* Preferences Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
            <section
              aria-label="Routing and generation defaults"
              className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
            >
              <header className="flex flex-col gap-1">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Model &amp; Response Defaults
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Applied automatically when you start a new chat in PromptRoute.
                </p>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Default model
                  </span>
                  <select
                    value={defaultModel}
                    onChange={(e) => setDefaultModel(e.target.value as ModelId)}
                    className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="gpt-4o-mini">Fast · gpt-4o-mini</option>
                    <option value="claude-3.5-sonnet">
                      Balanced · claude-3.5-sonnet
                    </option>
                    <option value="o3-mini">Reasoning · o3-mini</option>
                    <option value="rag-minilm">RAG · FastAPI MiniLM</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Response tone
                  </span>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as ResponseTone)}
                    className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="technical">Technical &amp; concise</option>
                    <option value="neutral">Neutral</option>
                    <option value="detailed">Detailed with examples</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Preferred language
                  </span>
                  <select
                    value={language}
                    onChange={(e) =>
                      setLanguage(e.target.value as PreferredLanguage)
                    }
                    className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="en">English (en)</option>
                    <option value="es">Spanish (es)</option>
                    <option value="de">German (de)</option>
                    <option value="ja">Japanese (ja)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Workspace appearance
                  </span>
                  <select
                    value={theme}
                    onChange={(e) =>
                      setTheme(e.target.value as 'light' | 'dark')
                    }
                    className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="light">Light surface</option>
                    <option value="dark">Dark surface</option>
                  </select>
                </label>
              </div>
            </section>

                       <section
              aria-label="Cache and fallback behavior"
              className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
            >
              <header className="flex flex-col gap-1">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Redis Cache &amp; Fallback Policy
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Control how the router handles repeated queries and provider timeouts.
                </p>
              </header>

              <div className="flex flex-col gap-gutter-md">
                {/* 1. Redis Cache Checkbox */}
                <label className="flex items-center justify-between gap-gutter-md cursor-pointer">
                  <div className="flex flex-col">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Enable Redis prompt caching
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Return cached completions in under 20 ms for normalized SHA-256 matches (TTL 3600s).
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableCache}
                    onChange={(e) => setEnableCache(e.target.checked)}
                    className="mt-1 rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                </label>

                {/* 2. Fallback Checkbox */}
                <label className="flex items-center justify-between gap-gutter-md cursor-pointer pt-gutter-sm border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <div className="flex flex-col">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Automatic fallback retry
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Automatically switch to the fallback model if the primary provider fails or times out.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableFallback}
                    onChange={(e) => setEnableFallback(e.target.checked)}
                    className="mt-1 rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                </label>
              </div>
            </section>

            <div className="flex items-center justify-between gap-gutter-md">
              {saveMessage && (
                <span
                  role="status"
                  className="font-label text-label-md text-success"
                >
                  {saveMessage}
                </span>
              )}
              <div className="ml-auto flex items-center gap-gutter-sm">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <span>{isSaving ? 'Saving...' : 'Save preferences'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
