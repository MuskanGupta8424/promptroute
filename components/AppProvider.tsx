'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { ChatThread, ModelId, UserAccount, UserPreferences } from '@/lib/types';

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
  const [user, setUser] = useState<UserAccount | null>(null);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('pg-index');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const applyTheme = useCallback((theme?: 'light' | 'dark') => {
    if (typeof document === 'undefined') return;
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { user: UserAccount };
        setUser(data.user);
        applyTheme(data.user.preferences.theme);
      }
    } catch {
      // Keep current state
    }
  }, [applyTheme]);


const refreshChats = useCallback(async () => {
  try {
    const res = await fetch('/api/chats', { cache: 'no-store' });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      // 👇 401 (Unauthorized) ko chup-chaap ignore karein, baaki errors log karein
      if (res.status !== 401) {
        console.error('Fetch chats failed:', res.status, data);
      }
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
}, []);


  useEffect(() => {
    let mounted = true;
    (async () => {
      await Promise.all([refreshSession(), refreshChats()]);
      if (mounted) setIsLoading(false);
    })();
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

      if (!res.ok) {
        console.error('Create chat failed:', res.status, data);
        return null;
      }

      if (!data.chat?.id) {
        console.error('Invalid create chat response:', data);
        return null;
      }

      setChats((prev) => [data.chat, ...prev]);
      setActiveChatId(data.chat.id);

      console.log('New chat created:', data.chat.id);

      return data.chat as ChatThread;
    } catch (error) {
      console.error('Create chat network error:', error);
      return null;
    }
  },
  [user]
);

const deleteChat = useCallback(async (chatId: string) => {
  // 1. UI se turant remove karein
  setChats((prev) => prev.filter((c) => c.id !== chatId));

  // 2. Agar deleted chat active thi, toh kisi aur chat par switch karein
  if (activeChatId === chatId) {
    const remaining = chats.filter((c) => c.id !== chatId);
    setActiveChatId(remaining.length > 0 ? remaining[0].id : ''); // 👈 null ki jagah '' karein
  }

  // 3. Backend API ko call karein
  try {
    await fetch(`/api/chats/${chatId}`, { method: 'DELETE' });
  } catch (err) {
    console.error('Failed to delete chat', err);
  }
}, [activeChatId, chats]);

  const savePreferences = useCallback(
    async (prefs: Partial<UserPreferences>) => {
      const res = await fetch('/api/users/me/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) {
        throw new Error('Failed to save preferences');
      }
      const data = (await res.json()) as { user: UserAccount };
      setUser(data.user);
      applyTheme(data.user.preferences.theme);
      return data.user;
    },
    [applyTheme]
  );

  const signOut = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    await refreshSession();
    await refreshChats();
  }, [refreshSession, refreshChats]);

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
