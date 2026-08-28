'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ListSkeleton } from '../../components/ui/skeleton';
import { ApiError, apiRequest } from '../../lib/api';
import { getSession } from '../../lib/auth';

interface Notification {
  id: string;
  title: string;
  body: string;
  type: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

type LoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'empty' }
  | { phase: 'ready'; notifications: Notification[]; unread: number };

export default function NotificationsPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });

  async function load() {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    try {
      const res = await apiRequest<Notification[]>('/notifications', {
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      const data = Array.isArray(res) ? res : [];
      if (data.length === 0) {
        setState({ phase: 'empty' });
      } else {
        const unread = data.filter((n) => !n.read_at).length;
        setState({ phase: 'ready', notifications: data, unread });
      }
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) {
        router.replace('/login');
        return;
      }
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'Failed to load notifications.',
      });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleMarkRead(id: string) {
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest(`/notifications/${id}/read`, {
        method: 'POST',
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      void load();
    } catch {
      // ignore
    }
  }

  async function handleMarkAll() {
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest('/notifications/read-all', {
        method: 'POST',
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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
        <ListSkeleton count={4} />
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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
        <EmptyState
          title="No notifications yet"
          description="Relevant new notices and deadlines will appear here."
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <path d="M6 9a6 6 0 0 1 12 0c0 7-6 9-6 9s-6-2-6-9" />
              <path d="M10.5 19a1.5 1.5 0 0 0 3 0" />
            </svg>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            {state.notifications.length} notifications · {state.unread} unread
          </p>
        </div>
        {state.unread > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void handleMarkAll()}>
            Mark all as read
          </Button>
        )}
      </div>

      <div className="grid gap-3">
        {state.notifications.map((n) => (
          <Card
            key={n.id}
            className={`p-5 transition-shadow hover:shadow-soft ${!n.read_at ? 'border-l-4 border-l-[#1d4ed8] bg-white' : 'opacity-90'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">{n.title}</h2>
              <Badge tone={n.read_at ? 'neutral' : 'info'}>{n.read_at ? 'Read' : 'New'}</Badge>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{n.body}</p>
            <p className="mt-2 text-xs text-slate-400">
              {new Date(n.created_at).toLocaleString()} · {n.type}
              {n.entity_type && n.entity_id ? ` · ${n.entity_type}` : ''}
            </p>
            <div className="mt-3 flex gap-2">
              {!n.read_at && (
                <Button variant="secondary" size="sm" onClick={() => void handleMarkRead(n.id)}>
                  Mark as read
                </Button>
              )}
              {n.entity_type === 'document' && n.entity_id && (
                <Link
                  href={`/documents/${n.entity_id}`}
                  className="inline-flex h-8 items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Open document
                </Link>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
