import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authed } from './api';
import { getSession, safeNextPath, setSession } from './auth';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const assign = vi.fn();
let refreshCalls = 0;
let refreshResponse: () => Response;

beforeEach(() => {
  refreshCalls = 0;
  assign.mockReset();
  refreshResponse = () => json(200, { data: { access_token: 'new', refresh_token: 'r2' } });
  vi.stubGlobal('window', {
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    location: { pathname: '/dates', search: '?page=2', assign },
  });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) {
      refreshCalls++;
      return refreshResponse();
    }
    const { authorization } = init.headers as Record<string, string>;
    return authorization === 'Bearer new'
      ? json(200, { data: 'ok' })
      : json(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } });
  });
  setSession({ accessToken: 'old', refreshToken: 'r1', institutionId: 'i1' });
});

afterEach(() => vi.unstubAllGlobals());

describe('authed', () => {
  it('renews an expired session once for simultaneous requests', async () => {
    await expect(Promise.all([authed('/a'), authed('/b'), authed('/c')])).resolves.toEqual([
      'ok',
      'ok',
      'ok',
    ]);
    expect(refreshCalls).toBe(1);
    expect(getSession()).toEqual({ accessToken: 'new', refreshToken: 'r2', institutionId: 'i1' });
  });

  it('signs out and remembers the page when the refresh token is rejected', async () => {
    refreshResponse = () => json(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } });
    await expect(authed('/a')).rejects.toMatchObject({ statusCode: 401 });
    expect(getSession()).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login?next=%2Fdates%3Fpage%3D2');
  });

  it('keeps the session when renewal fails for another reason', async () => {
    refreshResponse = () => json(429, { error: { code: 'RATE_LIMITED', message: 'Slow down' } });
    await expect(authed('/a')).rejects.toMatchObject({ statusCode: 429 });
    expect(getSession()?.accessToken).toBe('old');
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('safeNextPath', () => {
  it('only allows paths on this site', () => {
    expect(safeNextPath('/documents/1?x=2')).toBe('/documents/1?x=2');
    for (const bad of [null, '', '//evil.example', '/\\evil.example', 'https://evil.example']) {
      expect(safeNextPath(bad)).toBe('/');
    }
    expect(safeNextPath('/login?next=/login')).toBe('/');
  });
});
