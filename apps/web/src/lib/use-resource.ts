'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from './api';

export interface Resource<T> {
  data: T | null;
  error: string | null;
  errorStatus: number | null;
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Loads data for a page and reloads when `key` changes. Earlier data stays in
 * place while reloading, and a slow response never overwrites a newer one.
 * A null key means "nothing to load yet".
 */
export function useResource<T>(key: string | null, load: () => Promise<T>): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<{ message: string; status: number | null } | null>(null);
  const [loading, setLoading] = useState(key !== null);
  const loadRef = useRef(load);
  const latest = useRef(0);
  loadRef.current = load;

  const reload = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const next = await loadRef.current();
      if (request !== latest.current) return;
      setData(next);
      setFailure(null);
    } catch (error) {
      if (request !== latest.current) return;
      setFailure({
        message: errorMessage(error),
        status: error instanceof ApiError ? error.statusCode : null,
      });
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (key === null) {
      latest.current++;
      setData(null);
      setFailure(null);
      setLoading(false);
      return;
    }
    void reload();
    return () => {
      latest.current++;
    };
  }, [key, reload]);

  return {
    data,
    error: failure?.message ?? null,
    errorStatus: failure?.status ?? null,
    loading,
    reload,
  };
}
