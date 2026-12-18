import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, setToken } from '@/api/client';
import type { User } from '@/api/types';

import { getItem, removeItem, setItem } from './storage';

const TOKEN_KEY = 'anciana.token';

interface AuthState {
  user: User | null;
  loading: boolean;
  textScale: number;
  speechRate: number;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const saved = await getItem(TOKEN_KEY);
      if (saved) {
        setToken(saved);
        try {
          setUser(await api.me());
        } catch {
          setToken(null);
          await removeItem(TOKEN_KEY);
        }
      }
      setLoading(false);
    })();
  }, []);

  const signIn = useCallback(async (token: string, u: User) => {
    setToken(token);
    await setItem(TOKEN_KEY, token);
    setUser(u);
  }, []);

  const signOut = useCallback(async () => {
    setToken(null);
    await removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      textScale: user?.settings?.text_scale ?? 1.15,
      speechRate: user?.settings?.speech_rate ?? 0.9,
      signIn,
      signOut,
      updateUser: setUser,
    }),
    [user, loading, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
