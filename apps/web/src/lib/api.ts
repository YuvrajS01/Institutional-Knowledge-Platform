import { clearSession, getSession, setSession } from './auth';

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiEnvelope<TData, TMeta = Record<string, unknown>> {
  data: TData;
  meta?: TMeta;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string };
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  institutionId?: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export async function apiEnvelopeRequest<TData, TMeta = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<TData, TMeta>> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.institutionId) headers['x-institution-id'] = options.institutionId;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Can’t reach the server. Check your connection, then try again.',
    );
  }

  if (response.status === 204) {
    return { data: undefined as TData };
  }

  const envelope = (await response.json().catch(() => ({}))) as ErrorEnvelope &
    ApiEnvelope<TData, TMeta>;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      envelope.error?.code ?? 'UNKNOWN_ERROR',
      envelope.error?.message ?? `The server returned an error (${response.status}).`,
    );
  }
  return envelope;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiEnvelopeRequest<T>(path, options)).data;
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Exchanges the refresh token. Refresh tokens are single use, so only one
 * exchange may run at a time: within a tab via the shared promise, across tabs
 * via a Web Lock. Resolves false only when the session is really over; a
 * network failure or server error is thrown so it does not sign anyone out.
 */
async function refreshSession(staleToken: string): Promise<boolean> {
  const exchange = async (): Promise<boolean> => {
    const session = getSession();
    if (!session) return false;
    if (session.accessToken !== staleToken) return true;
    try {
      const next = await apiRequest<{ access_token: string; refresh_token: string }>(
        '/auth/refresh',
        { method: 'POST', body: { refresh_token: session.refreshToken } },
      );
      setSession({
        accessToken: next.access_token,
        refreshToken: next.refresh_token,
        institutionId: session.institutionId,
      });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) return false;
      throw error;
    }
  };
  if (!refreshInFlight) {
    refreshInFlight = (async () =>
      navigator.locks ? await navigator.locks.request('ikp.refresh', exchange) : exchange())();
    const clear = () => {
      refreshInFlight = null;
    };
    refreshInFlight.then(clear, clear);
  }
  return refreshInFlight;
}

function endSession(): never {
  clearSession();
  const here = window.location.pathname + window.location.search;
  window.location.assign(`/login?next=${encodeURIComponent(here)}`);
  throw new ApiError(401, 'UNAUTHORIZED', 'Your session has ended. Sign in again.');
}

type AuthedOptions = Pick<RequestOptions, 'method' | 'body'>;

/** Calls the API as the signed-in member, renewing the session once if it has expired. */
export async function authedEnvelope<TData, TMeta = Record<string, unknown>>(
  path: string,
  options: AuthedOptions = {},
): Promise<ApiEnvelope<TData, TMeta>> {
  const session = getSession();
  if (!session) endSession();
  const call = (token: string) =>
    apiEnvelopeRequest<TData, TMeta>(path, {
      ...options,
      token,
      institutionId: session.institutionId,
    });
  try {
    return await call(session.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.statusCode !== 401) throw error;
  }
  const renewed = (await refreshSession(session.accessToken)) ? getSession() : null;
  if (!renewed) endSession();
  return call(renewed.accessToken);
}

export async function authed<T>(path: string, options: AuthedOptions = {}): Promise<T> {
  return (await authedEnvelope<T>(path, options)).data;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
