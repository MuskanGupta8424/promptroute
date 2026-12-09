'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Download, PanelRight, GitFork } from 'lucide-react';
import { useApp } from './AppProvider';
import { useStreamChat } from '@/hooks/useStreamChat';
import { ChatMessage, ModelId } from '@/lib/types';
import Sidebar from './Sidebar';
import ModelSelector from './ModelSelector';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';
import RouteInspector from './RouteInspector';
import RagUploadModal from './RagUploadModal';

export default function ChatWindow() {
  const { user, chats, activeChatId, setChats } = useApp();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [ragModalOpen, setRagModalOpen] = useState(false);
  const [attachedRagDoc, setAttachedRagDoc] = useState<{
    id: string;
    filename: string;
    chunkCount: number;
  } | null>(null);
  const [bypassCache, setBypassCache] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || chats[0] || null,
    [chats, activeChatId]
  );

  const [modelOverride, setModelOverride] = useState<{
    chatId: string;
    model: ModelId;
  } | null>(null);

  const selectedModel: ModelId =
    (modelOverride && modelOverride.chatId === (activeChat?.id || '')
      ? modelOverride.model
      : activeChat?.model) ||
    user?.preferences.defaultModel ||
    'gpt-4o-mini';

  const setSelectedModel = (model: ModelId) => {
    setModelOverride({ chatId: activeChat?.id || '', model });
  };

  const [streamingDraft, setStreamingDraft] = useState<ChatMessage | null>(null);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<ChatMessage | null>(null);

  const chatWindowRef = useRef<HTMLElement | null>(null);
  const { isStreaming, telemetry, setTelemetry, sendPrompt, stopStream } = useStreamChat();

  // Sync inspector telemetry when switching between threads
  useEffect(() => {
    if (!activeChat) return;
    const lastAssistant = [...activeChat.messages]
      .reverse()
      .find((m) => m.role === 'assistant');
    if (lastAssistant) {
      setTelemetry((prev) => ({
        ...prev,
        status:
          lastAssistant.cacheStatus === 'HIT'
            ? 'Cache hit'
            : lastAssistant.cacheStatus === 'BYPASS'
            ? 'RAG bypass'
            : 'Cache miss',
        redisStatus:
          lastAssistant.cacheStatus === 'HIT'
            ? 'HIT · 2 ms'
            : lastAssistant.cacheStatus === 'BYPASS'
            ? 'BYPASS · RAG'
            : 'MISS · 3 ms',
        model: lastAssistant.model,
        latencyMs: lastAssistant.latencyMs ?? prev.latencyMs,
        inputTokens: lastAssistant.inputTokens ?? prev.inputTokens,
        outputTokens: lastAssistant.outputTokens ?? prev.outputTokens,
        cacheKey: lastAssistant.cacheKey ?? prev.cacheKey,
      }));
    }
  }, [activeChat, setTelemetry]);

  const scrollToBottom = () => {
    if (chatWindowRef.current) {
      chatWindowRef.current.scrollTop = chatWindowRef.current.scrollHeight;
    }
  };

 
const handleSend = async (promptText: string) => {
  // console.log('Send button clicked:', promptText);
  // console.log('Active chat:', activeChat);
  // console.log('Chats:', chats);
  // console.log('Active chat ID:', activeChatId);

  if (!activeChat) {
    setStreamError('No active chat found. Please click New chat first.');
    return;
  }

  setStreamError(null);
   // 🪄 MAGIC COMMAND DETECTION
  let finalPrompt = promptText;
  let finalModel = selectedModel;

  // Check if prompt starts with --create or /image (case-insensitive)
  const imageCommandMatch = promptText.match(/^(--create|\/image)\s+(.+)/i);

  if (imageCommandMatch) {
    finalModel = 'dall-e-3'; // Automatically route to image model
    finalPrompt = imageCommandMatch[2]; // Extract the actual prompt after the command
    
    // Optional: Update the UI dropdown so it visually shows DALL-E is being used
    setSelectedModel('dall-e-3'); 
    setAttachedRagDoc(null); // Clear any PDF attachments
  }

  await sendPrompt({
    chatId: activeChat.id,
    message: finalPrompt,
    model: finalModel,
    bypassCache,
    documentId: attachedRagDoc?.id || null,

    onUserMessageCreated: (msg) => {
      setOptimisticUserMsg(msg);
      setStreamingDraft({
        id: `temp-assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        model: finalModel,
        createdAt: new Date().toISOString(),
        timestampLabel: msg.timestampLabel,
      });
      setTimeout(scrollToBottom, 20);
    },

    onStreamUpdate: (partialContent, meta) => {
      setStreamingDraft((prev) =>
        prev
          ? {
              ...prev,
              content: partialContent,
              cacheStatus: meta?.cacheStatus,
              cacheKey: meta?.cacheKey,
              ragFilename: meta?.ragFilename,
              ragChunkCount: meta?.ragChunkCount,
            }
          : null
      );
      scrollToBottom();
    },

    onComplete: ({ chat }) => {
      setOptimisticUserMsg(null);
      setStreamingDraft(null);

      setChats((prev) => {
        const exists = prev.some((c) => c.id === chat.id);
        if (!exists) return [chat, ...prev];
        return prev.map((c) => (c.id === chat.id ? chat : c));
      });

      setTimeout(scrollToBottom, 40);
    },

    onError: (errMsg) => {
      setOptimisticUserMsg(null);
      setStreamingDraft(null);
      setStreamError(errMsg);
    },
  });
};


  const handleFeedback = async (messageId: string, feedback: 'up' | 'down') => {
    if (!activeChat) return;
    const currentMsg = activeChat.messages.find((m) => m.id === messageId);
    const nextFeedback = currentMsg?.feedback === feedback ? null : feedback;

    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, feedback: nextFeedback } : m
              ),
            }
          : c
      )
    );

    await fetch(`/api/chats/${activeChat.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId, feedback: nextFeedback }),
    }).catch(() => {});
  };

  const handleExportMarkdown = () => {
    if (!activeChat) return;
    const lines: string[] = [
      `# ${activeChat.title}`,
      ``,
      `- Chat ID: ${activeChat.numericId}`,
      `- Model: ${activeChat.model}`,
      `- Exported: ${new Date().toISOString()}`,
      ``,
      `---`,
      ``,
    ];

    for (const msg of activeChat.messages) {
      const speaker =
        msg.role === 'user' ? 'User' : `PromptRoute (${msg.model})`;
      lines.push(`### ${speaker} · ${msg.timestampLabel}`);
      lines.push('');
      lines.push(msg.content);
      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeChat.id}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const displayedMessages = useMemo(() => {
    const base = activeChat ? [...activeChat.messages] : [];
    if (optimisticUserMsg) base.push(optimisticUserMsg);
    return base;
  }, [activeChat, optimisticUserMsg]);

  return (
    <div
      className={`h-screen overflow-hidden flex flex-col bg-light-surface dark:bg-dark-surface ${
        inspectorOpen
          ? 'lg:grid lg:grid-cols-[260px_minmax(0,1fr)_300px]'
          : 'lg:grid lg:grid-cols-[260px_minmax(0,1fr)]'
      }`}
    >
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Center Column: Conversation Stream + Composer */}
      <main className="flex flex-col justify-between h-full overflow-hidden bg-light-surface dark:bg-dark-surface min-w-0">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open chat sidebar"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <Menu className="w-[20px] h-[20px]" aria-hidden="true" />
            </button>
            <div className="flex flex-col min-w-0">
              <h1 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {activeChat?.title || 'New PromptRoute conversation'}
              </h1>
              {/* <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                chat_id: {activeChat?.numericId ?? 1} · {activeChat?.messages.length ?? 0}{' '}
                messages · PostgreSQL logged
              </span> */}
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <ModelSelector
              value={selectedModel}
              disabled={isStreaming}
              onChange={(model) => {
                setSelectedModel(model);
                 if (model === 'dall-e-3') {
      setAttachedRagDoc(null);
      setBypassCache(false);
    }
                if (model === 'rag-minilm' && !attachedRagDoc) {
                  setAttachedRagDoc({
                    id: 'doc-promptroute-arch',
                    filename: 'PromptRoute_Architecture.pdf',
                    chunkCount: 24,
                  });
                }
              }}
            />

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change whitespace-nowrap cursor-pointer"
            >
              <Download className="w-[15px] h-[15px]" aria-hidden="true" />
              <span>Export MD</span>
            </button>

            <button
              type="button"
              onClick={() => setInspectorOpen((prev) => !prev)}
              aria-label="Toggle route inspector"
              aria-pressed={inspectorOpen}
              className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change cursor-pointer"
            >
              <PanelRight className="w-[19px] h-[19px]" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Message Thread */}
        <section
          ref={chatWindowRef}
          aria-label="Conversation messages"
          aria-live="polite"
          className="flex-1 overflow-y-auto px-gutter-md lg:px-gutter-lg py-gutter-lg"
        >
          <div className="max-w-3xl mx-auto flex flex-col gap-gutter-lg">
            {displayedMessages.length === 0 && !streamingDraft ? (
              <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <GitFork
                  className="w-[28px] h-[28px] text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                />
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Ready to route your next prompt
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                  Choose a model above or attach a PDF for RAG retrieval. Repeated
                  prompts return from the SHA-256 cache in under 20 ms.
                </p>
              </div>
            ) : (
              displayedMessages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onFeedback={handleFeedback}
                />
              ))
            )}

            {streamingDraft && (
              <MessageBubble message={streamingDraft} isStreaming />
            )}

            {streamError && (
              <div
                role="alert"
                className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-md py-3 font-body text-body-md"
              >
                {streamError}
              </div>
            )}
          </div>
        </section>
<div className="shrink-0 w-full">
        <MessageInput
          isStreaming={isStreaming}
          attachedRagFilename={attachedRagDoc?.filename || null}
          bypassCache={bypassCache}
          onToggleBypassCache={setBypassCache}
          onOpenRagModal={() => setRagModalOpen(true)}
          onRemoveRag={() => setAttachedRagDoc(null)}
          onSend={handleSend}
          onStop={stopStream}
          selectedModel={selectedModel}
        />
        </div>
      </main>

      <RouteInspector
        visible={inspectorOpen}
        telemetry={telemetry}
        fallbackEnabled={user?.preferences.enableFallback ?? true}
      />

      <RagUploadModal
        open={ragModalOpen}
        onClose={() => setRagModalOpen(false)}
        onConfirmDocument={(doc) => {
          setAttachedRagDoc(doc);
          setSelectedModel('rag-minilm');
        }}
      />
    </div>
  );
}
