'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ListSkeleton } from '../../components/ui/skeleton';
import { ApiError, apiRequest } from '../../lib/api';
import { getSession } from '../../lib/auth';

interface Bookmark {
  id: string;
  document_id: string;
  document_title: string;
  document_slug: string;
  document_type: string;
  document_status: string;
  published_at: string | null;
  created_at: string;
}

type LoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'empty' }
  | { phase: 'ready'; bookmarks: Bookmark[] };

export default function BookmarksPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });

  async function load() {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    try {
      const data = await apiRequest<Bookmark[]>('/bookmarks', {
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      if (data.length === 0) {
        setState({ phase: 'empty' });
      } else {
        setState({ phase: 'ready', bookmarks: data });
      }
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) {
        router.replace('/login');
        return;
      }
      setState({ phase: 'error', message: error instanceof Error ? error.message : 'Failed to load bookmarks.' });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleRemove(documentId: string) {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    try {
      await apiRequest(`/bookmarks/${documentId}`, {
        method: 'DELETE',
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      void load();
    } catch {
      // ignore
    }
  }

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Saved documents</h1>
        <ListSkeleton count={3} />
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
          {state.message}
        </p>
        <Button variant="secondary" onClick={() => void load()}>
          Retry
        </Button>
      </div>
    );
  }

  if (state.phase === 'empty') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Saved documents</h1>
        <EmptyState
          title="No saved documents yet"
          description="Documents you save will appear here. Star any document to revisit it quickly."
          action={{ label: 'Search documents', href: '/search' }}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-3-6 3V4Z" />
            </svg>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Saved documents</h1>
        <p className="mt-1 text-sm text-slate-500">{state.bookmarks.length} saved · Quick access to your important notices</p>
      </div>

      <div className="grid gap-3">
        {state.bookmarks.map((b) => (
          <Card key={b.id} className="group p-5 hover:shadow-soft transition-shadow">
            <h2 className="text-[15px] font-semibold text-slate-900 group-hover:text-[#1d4ed8]">
              <Link href={`/documents/${b.document_id}`}>{b.document_title}</Link>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {b.document_type} · {b.published_at ? new Date(b.published_at).toLocaleDateString() : 'Unpublished'} · Saved{' '}
              {new Date(b.created_at).toLocaleDateString()}
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                href={`/documents/${b.document_id}`}
                className="inline-flex h-8 items-center justify-center rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Open
              </Link>
              <Button variant="secondary" size="sm" onClick={() => void handleRemove(b.document_id)}>
                Remove
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
