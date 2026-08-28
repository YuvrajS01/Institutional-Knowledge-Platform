'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Badge, StatusBadge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Skeleton } from '../../../components/ui/skeleton';
import { ApiError, apiRequest } from '../../../lib/api';
import { getSession } from '../../../lib/auth';

interface DocumentDetail {
  id: string;
  title: string;
  slug: string;
  document_type: string;
  status: string;
  department: { id: string; name: string } | null;
  published_at: string | null;
  effective_from: string | null;
  effective_to: string | null;
  is_current: boolean;
  superseded_by: { id: string; title: string } | null;
  superseded_at: string | null;
  superseded_reason: string | null;
  current_version_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  summary: string | null;
  metadata: {
    academic_year: string | null;
    course: string | null;
    semester: number | null;
    audience: Record<string, unknown>;
    tags: string[];
    extracted_dates: Array<{
      raw: string;
      isoDate?: string | null;
      iso_date?: string | null;
      label: string | null;
      type: string | null;
      context: string | null;
      confidence: number;
    }>;
  };
}

interface Version {
  id: string;
  version_number: number;
  created_at: string;
  is_current: boolean;
}

type LoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; document: DocumentDetail; versions: Version[] };

function RelatedDocuments({ documentId }: { documentId: string }) {
  const [related, setRelated] = useState<Array<{
    document_id: string;
    title: string;
    score: number;
  }> | null>(null);

  useEffect(() => {
    const session = getSession();
    if (!session) return;
    apiRequest<Array<{ document_id: string; title: string; score: number }>>(`/documents/${documentId}/related`, {
      token: session.accessToken,
      institutionId: session.institutionId,
    })
      .then((data) => setRelated(Array.isArray(data) ? data : []))
      .catch(() => setRelated([]));
  }, [documentId]);

  if (!related || related.length === 0) return null;

  return (
    <Card>
      <h2 className="text-sm font-semibold text-slate-900">Related documents</h2>
      <ul className="mt-3 space-y-2">
        {related.map((doc) => (
          <li key={doc.document_id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
            <Link href={`/documents/${doc.document_id}`} className="text-sm font-medium text-[#1d4ed8] hover:underline">
              {doc.title}
            </Link>
            <span className="text-xs text-slate-500">{doc.score.toFixed(3)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    const documentId = params.id;
    if (!documentId) {
      setState({ phase: 'error', message: 'Missing document id.' });
      return;
    }

    Promise.all([
      apiRequest<DocumentDetail>(`/documents/${documentId}`, {
        token: session.accessToken,
        institutionId: session.institutionId,
      }),
      apiRequest<Version[]>(`/documents/${documentId}/versions`, {
        token: session.accessToken,
        institutionId: session.institutionId,
      }).catch(() => [] as Version[]),
    ])
      .then(([document, versions]) => {
        setState({ phase: 'ready', document, versions: Array.isArray(versions) ? versions : [] });
      })
      .catch((error) => {
        if (error instanceof ApiError && error.statusCode === 401) {
          router.replace('/login');
          return;
        }
        if (error instanceof ApiError && error.statusCode === 404) {
          setState({ phase: 'error', message: 'Document not found or not visible.' });
          return;
        }
        setState({
          phase: 'error',
          message: error instanceof Error ? error.message : 'Failed to load document.',
        });
      });
  }, [params.id, router]);

  async function toggleBookmark(documentId: string) {
    const session = getSession();
    if (!session) return;
    setBookmarkBusy(true);
    try {
      if (bookmarked) {
        await apiRequest(`/bookmarks/${documentId}`, {
          method: 'DELETE',
          token: session.accessToken,
          institutionId: session.institutionId,
        });
        setBookmarked(false);
      } else {
        await apiRequest('/bookmarks', {
          method: 'POST',
          token: session.accessToken,
          institutionId: session.institutionId,
          body: { document_id: documentId },
        });
        setBookmarked(true);
      }
    } catch {
      // ignore
    } finally {
      setBookmarkBusy(false);
    }
  }

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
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
          ← Back to search
        </Link>
      </div>
    );
  }

  const { document, versions } = state;

  return (
    <div className="space-y-6">
      <Link href="/search" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
          <path d="M19 12H5M12 19 5 12 12 5" />
        </svg>
        Back to search
      </Link>

      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={document.status} />
          <Badge tone={document.is_current ? 'success' : 'neutral'}>{document.is_current ? 'Current version' : 'Not current'}</Badge>
          {document.superseded_by && <Badge tone="violet">Superseded</Badge>}
          <span className="ml-auto text-xs text-slate-400">Updated {new Date(document.updated_at).toLocaleDateString()}</span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{document.title}</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {document.department ? document.department.name : 'No department'} · {document.document_type} ·{' '}
          {document.published_at ? new Date(document.published_at).toLocaleDateString() : 'Unpublished'}
        </p>
      </div>

      {/* Summary */}
      {document.summary ? (
        <Card className="border-blue-100 bg-gradient-to-br from-blue-50/70 to-white">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Summary</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">{document.summary}</p>
          <p className="mt-2 text-xs text-slate-400">AI-generated summary — review before relying on it. Source remains the document.</p>
        </Card>
      ) : (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-800">No summary available yet. Processing may still be queued.</p>
        </Card>
      )}

      {document.superseded_by && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-slate-900">
            <span className="font-semibold">Superseded</span> by{' '}
            <Link href={`/documents/${document.superseded_by.id}`} className="font-medium text-[#1d4ed8] hover:underline">
              {document.superseded_by.title || document.superseded_by.id}
            </Link>
            {document.superseded_at && ` on ${new Date(document.superseded_at).toLocaleDateString()}`}
          </p>
          {document.superseded_reason && <p className="mt-1 text-sm text-slate-600">Reason: {document.superseded_reason}</p>}
        </Card>
      )}

      {/* Actions */}
      <Card className="flex flex-wrap gap-2">
        <Button
          variant={bookmarked ? 'secondary' : 'primary'}
          size="sm"
          disabled={bookmarkBusy}
          onClick={() => void toggleBookmark(document.id)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill={bookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.7}>
            <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-3-6 3V4Z" />
          </svg>
          {bookmarked ? 'Saved' : 'Save'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            const session = getSession();
            if (!session) return;
            try {
              const data = await apiRequest<{ share_url: string }>(`/documents/${document.id}/share`, {
                method: 'POST',
                token: session.accessToken,
                institutionId: session.institutionId,
              });
              await navigator.clipboard.writeText(data.share_url);
            } catch {
              const url = `${window.location.origin}/documents/${document.id}`;
              await navigator.clipboard.writeText(url).catch(() => {});
            }
          }}
        >
          Copy link
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const url = `${window.location.origin}/documents/${document.id}`;
            if (navigator.share) {
              navigator.share({ title: document.title, url }).catch(() => {});
            } else {
              navigator.clipboard.writeText(url).catch(() => {});
            }
          }}
        >
          Share
        </Button>
        <Link
          href={`/search?q=${encodeURIComponent(document.title)}`}
          className="ml-auto inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Search related
        </Link>
      </Card>

      {/* Metadata */}
      <Card>
        <h2 className="text-sm font-semibold text-slate-900">Document information</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Type</dt>
            <dd className="mt-1 font-medium text-slate-900">{document.document_type}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Department</dt>
            <dd className="mt-1 font-medium text-slate-900">{document.department?.name ?? '—'}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Published</dt>
            <dd className="mt-1 font-medium text-slate-900">{document.published_at ? new Date(document.published_at).toLocaleString() : 'Not published'}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-medium text-slate-500">Tags</dt>
            <dd className="mt-1">
              {document.metadata.tags.length > 0 ? (
                <span className="flex flex-wrap gap-1.5">
                  {document.metadata.tags.map((t) => (
                    <span key={t} className="rounded-full bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">
                      {t}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-slate-400">None</span>
              )}
            </dd>
          </div>
          {document.metadata.academic_year && (
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-medium text-slate-500">Academic year</dt>
              <dd className="mt-1 font-medium text-slate-900">{document.metadata.academic_year}</dd>
            </div>
          )}
          {document.metadata.course && (
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-xs font-medium text-slate-500">Course</dt>
              <dd className="mt-1 font-medium text-slate-900">{document.metadata.course}</dd>
            </div>
          )}
          <div className="rounded-lg bg-slate-50 p-3 sm:col-span-2">
            <dt className="text-xs font-medium text-slate-500">Slug</dt>
            <dd className="mt-1 font-mono text-xs text-slate-700 break-all">{document.slug}</dd>
          </div>
        </dl>
      </Card>

      {/* Important dates */}
      <Card>
        <h2 className="text-sm font-semibold text-slate-900">Important dates</h2>
        {document.metadata.extracted_dates && document.metadata.extracted_dates.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Label</th>
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 font-medium">Raw</th>
                </tr>
              </thead>
              <tbody>
                {document.metadata.extracted_dates.map((d, idx) => {
                  const iso = (d.isoDate ?? d.iso_date) as string | null;
                  return (
                    <tr key={`${d.raw}-${idx}`} className="border-b border-slate-100 last:border-0">
                      <td className="py-2.5 font-medium text-slate-900">{iso ? new Date(iso).toLocaleDateString() : '—'}</td>
                      <td className="py-2.5 text-slate-600">{d.label ?? '—'}</td>
                      <td className="py-2.5">{d.type ? <Badge tone="neutral">{d.type}</Badge> : '—'}</td>
                      <td className="py-2.5 text-slate-500">{d.raw}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            No important dates extracted. See <Link href="/dates" className="font-medium text-[#1d4ed8] hover:underline">all important dates</Link>.
          </p>
        )}
      </Card>

      {/* Versions */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Version history</h2>
          <Link href={`/documents/${document.id}/versions`} className="text-xs font-medium text-[#1d4ed8] hover:underline">
            View all →
          </Link>
        </div>
        {versions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No versions.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {versions.slice(0, 4).map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">v{v.version_number}</p>
                  <p className="text-xs text-slate-500">{new Date(v.created_at).toLocaleString()}</p>
                </div>
                {v.is_current ? <Badge tone="success">Current</Badge> : <span className="text-xs text-slate-400">{v.id.slice(0, 8)}</span>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <RelatedDocuments documentId={document.id} />
    </div>
  );
}
