const ACCESS_TOKEN_KEY = 'ikp.access_token';
const REFRESH_TOKEN_KEY = 'ikp.refresh_token';
const INSTITUTION_ID_KEY = 'ikp.institution_id';

export interface Session {
  accessToken: string;
  refreshToken: string;
  institutionId: string;
}

function safeGet(key: string): string | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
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
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  localStorage.setItem(INSTITUTION_ID_KEY, session.institutionId);
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(INSTITUTION_ID_KEY);
}
