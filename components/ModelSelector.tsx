'use client';

import React from 'react';
import { ModelId } from '@/lib/types';

interface ModelSelectorProps {
  value: ModelId;
  onChange: (model: ModelId) => void;
  disabled?: boolean;
}

export default function ModelSelector({
  value,
  onChange,
  disabled = false,
}: ModelSelectorProps) {
  return (
    <label className="flex items-center gap-1.5">
      <span className="sr-only">Select LLM model</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as ModelId)}
        className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant pl-3 pr-8 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary disabled:opacity-60 cursor-pointer"
      >
        <option value="gpt-4o-mini">Fast · gpt-4o-mini</option>
        <option value="claude-3.5-sonnet">Balanced · claude-3.5-sonnet</option>
        <option value="o3-mini">Reasoning · o3-mini</option>
        <option value="rag-minilm">RAG · FastAPI MiniLM</option>
        <option value="dall-e-3">Image Gen · DALL-E 3</option>
      </select>
    </label>
  );
}
