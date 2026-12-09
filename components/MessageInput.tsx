'use client';

import React, { useState } from 'react';
import { Paperclip, ArrowUp, Square, FileText, X } from 'lucide-react';

interface MessageInputProps {
  isStreaming: boolean;
  attachedRagFilename: string | null;
  bypassCache: boolean;
  onToggleBypassCache: (checked: boolean) => void;
  onOpenRagModal: () => void;
  onRemoveRag: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
  selectedModel?: string; 
}

export default function MessageInput({
  isStreaming,
  attachedRagFilename,
  bypassCache,
  onToggleBypassCache,
  onOpenRagModal,
  onRemoveRag,
  onSend,
  onStop,
  selectedModel
}: MessageInputProps) {
  const [value, setValue] = useState('');
  const placeholderText = selectedModel === 'dall-e-3' 
  ? "Describe the image you want to generate..." 
  : "Ask a question or paste code...";


  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) {
      onStop();
      return;
    }
    const trimmed = value.trim();
    if (!trimmed) return;
    setValue('');
    onSend(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) return;
      const trimmed = value.trim();
      if (!trimmed) return;
      setValue('');
      onSend(trimmed);
    }
  };

  return (
    <footer className="sticky bottom-0 z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-gutter-md">
      <form
        onSubmit={handleSubmit}
        className="max-w-3xl mx-auto rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-gutter-sm shadow-sm"
      >
        {/* Attached RAG PDF Bar */}
        {attachedRagFilename && (
          <div className="flex items-center justify-between gap-gutter-sm px-2.5 py-1.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <FileText
                className="w-[16px] h-[16px] text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                {attachedRagFilename} · RAG active
              </span>
            </div>
            <button
              type="button"
              onClick={onRemoveRag}
              aria-label="Remove attached PDF"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface cursor-pointer"
            >
              <X className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>
          </div>
        )}

        <label htmlFor="prompt-input" className="sr-only">
          Prompt message
        </label>
        <textarea
          id="prompt-input"
          rows={2}
          value={value}
          // disabled={isStreaming}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholderText}
          className="w-full resize-none border-0 bg-transparent p-1 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0 disabled:opacity-60"
        />

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={onOpenRagModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface font-label text-label-md transition-colors duration-state-change ease-state-change whitespace-nowrap cursor-pointer"
            >
              <Paperclip className="w-[15px] h-[15px]" aria-hidden="true" />
              <span>Attach PDF</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
              <input
                type="checkbox"
                checked={bypassCache}
                onChange={(e) => onToggleBypassCache(e.target.checked)}
                className="rounded-sm border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span>Fresh answer</span>
            </label>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <span className="hidden sm:inline font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
              SSE stream
            </span>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isStreaming ? (
                <>
                  <span>Stop stream</span>
                  <Square className="w-[14px] h-[14px]" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>Send prompt</span>
                  <ArrowUp className="w-[16px] h-[16px]" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </footer>
  );
}
