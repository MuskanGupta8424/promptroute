import type { Metadata } from 'next';
import {
  Instrument_Sans,
  Plus_Jakarta_Sans,
  Spline_Sans_Mono,
} from 'next/font/google';
import { AppProvider } from '@/components/AppProvider';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-plus-jakarta-sans',
});

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-instrument-sans',
});

const splineSansMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-spline-sans-mono',
});

export const metadata: Metadata = {
  title: 'PromptRoute — AI Prompt Router & Workspace',
  description:
    'AI prompt routing workspace with streaming responses, SHA-256 prompt caching, PDF RAG retrieval, and usage telemetry.',
  openGraph: {
    title: 'PromptRoute — AI Prompt Router & Workspace',
    description:
      'AI prompt routing workspace with streaming responses, SHA-256 prompt caching, PDF RAG retrieval, and usage telemetry.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PromptRoute — AI Prompt Router & Workspace',
    description:
      'AI prompt routing workspace with streaming responses, SHA-256 prompt caching, PDF RAG retrieval, and usage telemetry.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${instrumentSans.variable} ${splineSansMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body antialiased"
        suppressHydrationWarning
      >
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
