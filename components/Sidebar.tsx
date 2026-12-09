'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  GitFork,
  Plus,
  Search,
  MessageSquare,
  BarChart3,
  SlidersHorizontal,
  X,
  LogIn,
  Trash2
} from 'lucide-react';
import { useApp } from './AppProvider';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, chats, activeChatId, setActiveChatId, createNewChat, deleteChat } = useApp();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [chats, searchQuery]);

  const todayChats = filteredChats.filter((c) => c.group === 'today');
  const weekChats = filteredChats.filter((c) => c.group === 'week');

   const handleNewChat = async () => {
    // 🛑 CHECK: Kya pehle se koi khali chat (0 messages) exist karti hai?
    const existingEmptyChat = chats.find((c) => c.messages.length === 0);

    if (existingEmptyChat) {
      // Agar haan, toh nayi create karne ke bajaye wahi select kar lo
      setActiveChatId(existingEmptyChat.id);
      if (pathname !== '/') {
        router.push('/');
      }
      onCloseMobile();
      return; // Function ko yahin rok do
    }

    // Agar koi khali chat nahi hai, toh nayi create karo
    const created = await createNewChat();
    if (created && pathname !== '/') {
      router.push('/');
    }
    onCloseMobile();
  };

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
    if (pathname !== '/') {
      router.push('/');
    }
    onCloseMobile();
  };

  const handleDelete = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this chat?')) {
      await deleteChat(chatId);
    }
  };

  const toneLabel = user?.preferences.tone
    ? user.preferences.tone.charAt(0).toUpperCase() + user.preferences.tone.slice(1)
    : 'Technical';
  const langLabel = (user?.preferences.language || 'en').toUpperCase();

  return (
    <>
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-light-inverse-surface/40 z-30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar: Chat History & App Shell Nav */}
      <aside
        aria-label="Chat history and navigation"
        className={`fixed inset-y-0 left-0 z-40 w-[260px] bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col h-full overflow-hidden transform transition-transform duration-surface-enter ease-surface-enter lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* 1. FIXED TOP SECTION (Brand, New Chat, Search) */}
        <div className="flex flex-col shrink-0 gap-gutter-md px-gutter-md pt-gutter-md pb-2">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-gutter-sm">
            <Link
              href="/"
              onClick={onCloseMobile}
              className="flex items-center gap-gutter-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary rounded"
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                <GitFork className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
              <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                PromptRoute
              </span>
            </Link>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close chat sidebar"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <X className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>

          {/* New Chat Primary Action */}
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>New chat</span>
          </button>

          {/* Search Chats */}
          <label className="flex flex-col gap-gutter-xs w-full shrink-0">
            <span className="sr-only">Search chats</span>
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="w-[16px] h-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter chats..."
                className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant pl-9 pr-gutter-md py-1.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </div>
          </label>
        </div>

        {/* 2. SCROLLABLE MIDDLE SECTION (Chat List) */}
        <div className="flex-1 overflow-y-auto min-h-0 px-gutter-md py-2">
          <nav aria-label="Recent chats" className="flex flex-col gap-gutter-md">
            {todayChats.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Today
                </span>
                <ul className="flex flex-col gap-1">
                  {todayChats.map((chat) => {
                    const isActive = pathname === '/' && chat.id === activeChatId;
                    return (
                      <li key={chat.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => handleSelectChat(chat.id)}
                          className={`w-full text-left px-2.5 py-2 pr-8 rounded-md font-label text-label-lg flex items-center justify-between gap-2 transition-colors duration-state-change ease-state-change cursor-pointer ${
                            isActive
                              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                          }`}
                        >
                          <span className="truncate">{chat.title}</span>
                          {isActive && (
                            <span
                              className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, chat.id)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1.5 text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/20 rounded transition-all cursor-pointer"
                          title="Delete chat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {weekChats.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                  Previous 7 days
                </span>
                <ul className="flex flex-col gap-1">
                  {weekChats.map((chat) => {
                    const isActive = pathname === '/' && chat.id === activeChatId;
                    return (
                      <li key={chat.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectChat(chat.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-md font-label text-label-lg flex items-center justify-between gap-2 transition-colors duration-state-change ease-state-change cursor-pointer ${
                            isActive
                              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                          }`}
                        >
                          <span className="truncate">{chat.title}</span>
                          {isActive && (
                            <span
                              className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {filteredChats.length === 0 && (
              <p className="px-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No chats match &ldquo;{searchQuery}&rdquo;.
              </p>
            )}
          </nav>
        </div>

        {/* 3. FIXED BOTTOM SECTION (Nav & Profile) */}
        <div className="border-t border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm shrink-0 bg-light-surface-container-low dark:bg-dark-surface-container-low z-10">
          <nav aria-label="Workspace sections" className="flex flex-col gap-1">
            <Link
              href="/"
              onClick={onCloseMobile}
              aria-current={pathname === '/' ? 'page' : undefined}
              className={`flex items-center gap-gutter-sm px-2.5 py-1.5 rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change whitespace-nowrap ${
                pathname === '/'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
              }`}
            >
              <MessageSquare className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
              <span>Chat workspace</span>
            </Link>
            <Link
              href="/dashboard"
              onClick={onCloseMobile}
              aria-current={pathname === '/dashboard' ? 'page' : undefined}
              className={`flex items-center gap-gutter-sm px-2.5 py-1.5 rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change whitespace-nowrap ${
                pathname === '/dashboard'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
              }`}
            >
              <BarChart3 className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
              <span>Usage dashboard</span>
            </Link>
            <Link
              href="/preferences"
              onClick={onCloseMobile}
              aria-current={pathname === '/preferences' ? 'page' : undefined}
              className={`flex items-center gap-gutter-sm px-2.5 py-1.5 rounded-md font-label text-label-md transition-colors duration-state-change ease-state-change whitespace-nowrap ${
                pathname === '/preferences'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
              }`}
            >
              <SlidersHorizontal className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
              <span>Preferences</span>
            </Link>
          </nav>

          <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
            <Link
              href="/preferences"
              onClick={onCloseMobile}
              className="flex items-center gap-gutter-sm min-w-0 group"
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md shrink-0">
                {user?.initials || 'ML'}
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate group-hover:underline">
                  {user?.name || 'Maya Lin'}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Tone: {toneLabel} · {langLabel}
                </span>
              </div>
            </Link>
            <Link
              href="/login"
              title="Switch account or sign in"
              aria-label="Sign in or switch account"
              className="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface shrink-0"
            >
              <LogIn className="w-[15px] h-[15px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}