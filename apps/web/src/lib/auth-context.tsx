'use client';

import { hasCapability, type Capability, type Role } from '@ikp/shared';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { apiRequest, authed } from './api';
import { clearSession, getCachedProfile, getSession, setCachedProfile } from './auth';

export interface Membership {
  institution_id: string;
  institution_name: string;
  role: Role;
  course?: string | null;
  semester?: number | null;
}

export interface Me {
  id: string;
  name: string;
  email: string;
  memberships: Membership[];
}

interface AuthContextValue {
  status: 'loading' | 'signed-out' | 'signed-in';
  me: Me | null;
  membership: Membership | null;
  can: (capability: Capability) => boolean;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const onLogin = pathname === '/login';

  useEffect(() => {
    if (!getSession()) {
      setMe(null);
      setStatus('signed-out');
      if (!onLogin) {
        const here = window.location.pathname + window.location.search;
        router.replace(`/login?next=${encodeURIComponent(here)}`);
      }
      return;
    }
    setStatus('signed-in');
    const cached = getCachedProfile<Me>();
    if (cached) {
      setMe(cached);
      return;
    }
    let active = true;
    authed<Me>('/auth/me')
      .then((profile) => {
        setCachedProfile(profile);
        if (active) setMe(profile);
      })
      .catch(() => {
        // Pages report their own load failures; without a profile, staff controls stay hidden.
      });
    return () => {
      active = false;
    };
  }, [onLogin, router]);

  const signOut = useCallback(() => {
    const session = getSession();
    clearSession();
    setMe(null);
    setStatus('signed-out');
    if (session) {
      apiRequest('/auth/logout', {
        method: 'POST',
        body: { refresh_token: session.refreshToken },
      }).catch(() => {});
    }
    router.push('/login');
  }, [router]);

  const value = useMemo<AuthContextValue>(() => {
    const institutionId = getSession()?.institutionId;
    const membership = me?.memberships.find((m) => m.institution_id === institutionId) ?? null;
    return {
      status,
      me,
      membership,
      can: (capability) => (membership ? hasCapability(membership.role, capability) : false),
      signOut,
    };
  }, [me, status, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
