'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

import { getSession as getStoredSession, clearSession as clearStored, setSession as setStored, type Session } from './auth';
import { apiRequest } from './api';

interface Me {
  id: string;
  name: string;
  email: string;
  memberships: { institution_id: string; institution_name: string; role: string }[];
}

interface AuthContextValue {
  session: Session | null;
  me: Me | null;
  loading: boolean;
  signOut: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  me: null,
  loading: true,
  signOut: () => {},
  refreshMe: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshMe = useCallback(async () => {
    const s = getStoredSession();
    setSession(s);
    if (!s) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<Me>('/auth/me', { token: s.accessToken });
      setMe(data);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const signOut = useCallback(() => {
    clearStored();
    setSession(null);
    setMe(null);
    router.push('/login');
  }, [router]);

  return <AuthContext.Provider value={{ session, me, loading, signOut, refreshMe }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
