'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ListSkeleton } from '../../components/ui/skeleton';
import { ApiError, apiEnvelopeRequest } from '../../lib/api';
import { clearSession, getSession } from '../../lib/auth';

interface ImportantDate {
  id: string;
  title: string;
  date: string;
  raw: string;
  type: string | null;
  label: string | null;
  context: string | null;
  source_document_id: string;
  source_document_title: string;
  department_id: string | null;
  course: string | null;
  semester: number | null;
}

type LoadState = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready' };

export default function ImportantDatesPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });
  const [dates, setDates] = useState<ImportantDate[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fetchDates = useCallback(
    async (nextPage: number, nextFrom: string, nextTo: string) => {
      const session = getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const query = new URLSearchParams({ page: String(nextPage), limit: '20' });
      if (nextFrom) query.set('from', nextFrom);
      if (nextTo) query.set('to', nextTo);
      const result = await apiEnvelopeRequest<ImportantDate[], { total: number }>(`/dates?${query.toString()}`, {
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      setDates(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    },
    [router],
  );

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    fetchDates(1, '', '')
      .then(() => setState({ phase: 'ready' }))
      .catch((err) => {
        if (err instanceof ApiError && err.statusCode === 401) {
          clearSession();
          router.replace('/login');
          return;
        }
        setState({ phase: 'error', message: err instanceof Error ? err.message : 'Failed to load dates.' });
      });
  }, [router, fetchDates]);

  async function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPage(1);
    try {
      await fetchDates(1, from, to);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to filter.');
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 20));

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Important dates</h1>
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
        <Link href="/search" className="text-sm font-medium text-[#1d4ed8] hover:underline">
          Back to search
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Important dates</h1>
        <p className="mt-1 text-sm text-slate-500">Deadlines, exams and events extracted from published documents.</p>
      </div>

      <Card className="p-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={applyFilters}>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="From date"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="To date"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </label>
          <Button type="submit" size="sm">
            Filter
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setFrom('');
              setTo('');
              setPage(1);
              void fetchDates(1, '', '');
            }}
          >
            Clear
          </Button>
        </form>
        {error && (
          <p className="mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
      </Card>

      {dates.length === 0 ? (
        <EmptyState
          title="No important dates found"
          description="When documents with deadlines are published, they will appear here. Try adjusting the date filters."
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          }
        />
      ) : (
        <div className="grid gap-3">
          {dates.map((d) => (
            <Card key={d.id} className="p-5 hover:shadow-soft transition-shadow">
              <div className="flex items-start justify-between gap-4">
                <div className="flex gap-4">
                  <div className="hidden sm:flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#1d4ed8] text-white">
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      {new Date(d.date).toLocaleDateString(undefined, { month: 'short' })}
                    </span>
                    <span className="text-xl font-bold leading-none">{new Date(d.date).getDate()}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{d.title}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{new Date(d.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
                      {d.type && <Badge tone="neutral">{d.type}</Badge>}
                      {d.label && <Badge tone="default">{d.label}</Badge>}
                    </p>
                    {d.context && <p className="mt-2 rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs italic text-slate-600">&ldquo;{d.context}&rdquo;</p>}
                    <p className="mt-2 text-xs text-slate-500">
                      Source:{' '}
                      <Link href={`/documents/${d.source_document_id}`} className="font-medium text-[#1d4ed8] hover:underline">
                        {d.source_document_title}
                      </Link>
                    </p>
                  </div>
                </div>
                <Link
                  href={`/documents/${d.source_document_id}`}
                  className="hidden sm:inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Open
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => {
            setPage(page - 1);
            void fetchDates(page - 1, from, to);
          }}
        >
          Previous
        </Button>
        <span className="text-sm text-slate-600">
          Page {page} of {totalPages} · {total} total
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => {
            setPage(page + 1);
            void fetchDates(page + 1, from, to);
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
