const ACCESS_TOKEN_KEY = 'ikp.access_token';
const REFRESH_TOKEN_KEY = 'ikp.refresh_token';
const INSTITUTION_ID_KEY = 'ikp.institution_id';
const PROFILE_KEY = 'ikp.profile';

export interface Session {
  accessToken: string;
  refreshToken: string;
  institutionId: string;
}

function safeGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function getSession(): Session | null {
  const accessToken = safeGet(ACCESS_TOKEN_KEY);
  const refreshToken = safeGet(REFRESH_TOKEN_KEY);
  const institutionId = safeGet(INSTITUTION_ID_KEY);
  if (!accessToken || !refreshToken || !institutionId) {
    return null;
  }
  return { accessToken, refreshToken, institutionId };
}

export function setSession(session: Session): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  window.localStorage.setItem(INSTITUTION_ID_KEY, session.institutionId);
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  for (const key of [ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, INSTITUTION_ID_KEY]) {
    window.localStorage.removeItem(key);
  }
  window.sessionStorage.removeItem(PROFILE_KEY);
}

const PROFILE_TTL_MS = 10 * 60 * 1000;

/**
 * `/auth/me` shares the strict auth rate limit, so the profile is kept for the
 * tab instead of being refetched on every page load. It only drives which
 * controls are shown; the API authorizes every request itself.
 */
export function getCachedProfile<T>(): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const { savedAt, profile } = JSON.parse(raw) as { savedAt: number; profile: T };
    return Date.now() - savedAt < PROFILE_TTL_MS ? profile : null;
  } catch {
    return null;
  }
}

export function setCachedProfile(profile: unknown): void {
  try {
    window.sessionStorage.setItem(PROFILE_KEY, JSON.stringify({ savedAt: Date.now(), profile }));
  } catch {
    // Storage can be full or blocked; the profile is simply refetched next time.
  }
}

/** Only same-site paths are accepted, so `next` cannot redirect off the site. */
export function safeNextPath(next: string | null): string {
  if (!next || !/^\/(?![/\\])/.test(next) || next.startsWith('/login')) return '/';
  return next;
}
