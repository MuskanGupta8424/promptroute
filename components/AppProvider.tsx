
'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  ChatThread,
  ModelId,
  UserAccount,
  UserPreferences,
} from '@/lib/types';

interface AppContextValue {
  user: UserAccount | null;
  chats: ChatThread[];
  activeChatId: string;
  setActiveChatId: (id: string) => void;
  setChats: React.Dispatch<React.SetStateAction<ChatThread[]>>;
  isLoading: boolean;
  refreshSession: () => Promise<void>;
  refreshChats: () => Promise<void>;
  createNewChat: (model?: ModelId) => Promise<ChatThread | null>;
  savePreferences: (prefs: Partial<UserPreferences>) => Promise<UserAccount | null>;
  signOut: () => Promise<void>;
  deleteChat: (chatId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [user, setUser] = useState<UserAccount | null>(null);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  const applyTheme = useCallback((theme?: 'light' | 'dark') => {
    if (typeof document === 'undefined') return;

    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, []);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setChats([]);
    setActiveChatId('');
    applyTheme('light');

    router.replace('/login');
  }, [applyTheme, router]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        cache: 'no-store',
      });

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        throw new Error(`Session request failed: ${res.status}`);
      }

      const data = (await res.json()) as { user: UserAccount };

      if (!data.user) {
        handleUnauthorized();
        return;
      }

      setUser(data.user);
      applyTheme(data.user.preferences.theme);
    } catch (error) {
      console.error('Session refresh failed:', error);
      setUser(null);
      setChats([]);
      setActiveChatId('');
    }
  }, [applyTheme, handleUnauthorized]);

  const refreshChats = useCallback(async () => {
    try {
      const res = await fetch('/api/chats', {
        cache: 'no-store',
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!res.ok) {
        console.error('Fetch chats failed:', res.status, data);
        return;
      }

      const fetchedChats: ChatThread[] = data.chats || [];

      setChats(fetchedChats);

      if (fetchedChats.length > 0) {
        setActiveChatId((prev) =>
          fetchedChats.some((chat) => chat.id === prev)
            ? prev
            : fetchedChats[0].id
        );
      } else {
        setActiveChatId('');
      }
    } catch (error) {
      console.error('Refresh chats error:', error);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        await refreshSession();

        // Only load chats after a valid session is confirmed.
        // refreshSession handles 401 by redirecting to login.
        if (mounted) {
          await refreshChats();
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    initialize();

    return () => {
      mounted = false;
    };
  }, [refreshSession, refreshChats]);

  const createNewChat = useCallback(
    async (model?: ModelId) => {
      try {
        const res = await fetch('/api/chats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: model || user?.preferences.defaultModel || 'gpt-4o-mini',
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (res.status === 401) {
          handleUnauthorized();
          return null;
        }

        if (!res.ok || !data.chat?.id) {
          console.error('Create chat failed:', res.status, data);
          return null;
        }

        setChats((prev) => [data.chat, ...prev]);
        setActiveChatId(data.chat.id);

        return data.chat as ChatThread;
      } catch (error) {
        console.error('Create chat network error:', error);
        return null;
      }
    },
    [user, handleUnauthorized]
  );

  const deleteChat = useCallback(
    async (chatId: string) => {
      try {
        const res = await fetch(`/api/chats/${chatId}`, {
          method: 'DELETE',
        });

        if (res.status === 401) {
          handleUnauthorized();
          return;
        }

        if (!res.ok) {
          throw new Error(`Delete chat failed: ${res.status}`);
        }

        setChats((prev) => {
          const remaining = prev.filter((chat) => chat.id !== chatId);

          setActiveChatId((current) =>
            current === chatId
              ? remaining[0]?.id || ''
              : current
          );

          return remaining;
        });
      } catch (error) {
        console.error('Failed to delete chat:', error);
      }
    },
    [handleUnauthorized]
  );

  const savePreferences = useCallback(
    async (prefs: Partial<UserPreferences>) => {
      const res = await fetch('/api/users/me/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      });

      if (res.status === 401) {
        handleUnauthorized();
        throw new Error('Session expired. Please sign in again.');
      }

      if (!res.ok) {
        throw new Error('Failed to save preferences');
      }

      const data = (await res.json()) as { user: UserAccount };

      setUser(data.user);
      applyTheme(data.user.preferences.theme);

      return data.user;
    },
    [applyTheme, handleUnauthorized]
  );

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
      });
    } finally {
      setUser(null);
      setChats([]);
      setActiveChatId('');
      applyTheme('light');
      router.replace('/login');
    }
  }, [applyTheme, router]);

  return (
    <AppContext.Provider
      value={{
        user,
        chats,
        activeChatId,
        setActiveChatId,
        setChats,
        isLoading,
        refreshSession,
        refreshChats,
        createNewChat,
        savePreferences,
        signOut,
        deleteChat,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);

  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }

  return ctx;
}
