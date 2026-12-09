'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GitFork, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { useApp } from '@/components/AppProvider';

export default function RegisterPage() {
  const router = useRouter();
  const { refreshSession, refreshChats } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.includes('@') || password.length < 8) {
      setError(
        'Enter your name, a valid email, and a password of at least 8 characters.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to register account.');
        return;
      }

      await Promise.all([refreshSession(), refreshChats()]);
      router.push('/');
    } catch {
      setError('Unable to reach registration service.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-gutter-md lg:p-gutter-lg bg-light-surface dark:bg-dark-surface">
      <div className="w-full max-w-md flex flex-col gap-gutter-lg">
        {/* Brand Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
          >
            <GitFork className="w-[24px] h-[24px]" aria-hidden="true" />
          </Link>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Create your PromptRoute account
          </h1>
          {/* <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Start routing prompts with Redis caching and PostgreSQL logs.
          </p> */}
        </header>

        {/* Auth Card */}
        <section
          aria-label="Registration form"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
        >
          {error && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-md"
            >
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-gutter-md"
            noValidate
          >
            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Full name
              </span>
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maya Lin"
                className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Email address
              </span>
              <div className="relative flex items-center">
                <Mail
                  aria-hidden="true"
                  className="w-[17px] h-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
                />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya.lin@promptroute.dev"
                  className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-gutter-md py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </div>
            </label>

            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Password
              </span>
              <div className="relative flex items-center">
                <Lock
                  aria-hidden="true"
                  className="w-[17px] h-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-10 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-[17px] h-[17px]" aria-hidden="true" />
                  ) : (
                    <Eye className="w-[17px] h-[17px]" aria-hidden="true" />
                  )}
                </button>
              </div>
              {/* <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Salted and hashed before storing in PostgreSQL
              </span> */}
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change disabled:opacity-60 cursor-pointer"
            >
              <span>
                {isSubmitting ? 'Creating account...' : 'Create account'}
              </span>
            </button>
          </form>

          <footer className="pt-gutter-sm border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-center">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Already have an account?{' '}
              <Link
                href="/login"
                className="font-label text-label-lg text-light-primary dark:text-dark-primary hover:underline"
              >
                Sign in
              </Link>
            </p>
          </footer>
        </section>
      </div>
    </main>
  );
}
