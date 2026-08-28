'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { Skeleton } from '../../../../components/ui/skeleton';
import { ApiError, apiRequest } from '../../../../lib/api';
import { getSession } from '../../../../lib/auth';

interface Version {
  id: string;
  version_number: number;
  created_at: string;
  is_current: boolean;
  status?: string;
  superseded_by?: string | null;
}

interface DocumentDetail {
  id: string;
  title: string;
  status: string;
  is_current: boolean;
}

type LoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; document: DocumentDetail; versions: Version[] };

export default function VersionHistoryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });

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
          message: error instanceof Error ? error.message : 'Failed to load version history.',
        });
      });
  }, [params.id, router]);

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-2/3" />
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
        <div className="flex gap-3 text-sm">
          <Link href={`/documents/${params.id}`} className="font-medium text-[#1d4ed8] hover:underline">
            Back to document
          </Link>
          <Link href="/search" className="font-medium text-slate-600 hover:underline">
            Search
          </Link>
        </div>
      </div>
    );
  }

  const { document, versions } = state;
  const sorted = [...versions].sort((a, b) => b.version_number - a.version_number);

  return (
    <div className="space-y-6">
      <Link href={`/documents/${params.id}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
          <path d="M19 12H5M12 19 5 12 12 5" />
        </svg>
        Back to {document.title}
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Version history — {document.title}</h1>
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
          <Badge tone={document.is_current ? 'success' : 'neutral'}>{document.status}</Badge>
          <span>{document.is_current ? 'Current' : 'Not current'}</span>
          <span>·</span>
          <span>{versions.length} version{versions.length !== 1 ? 's' : ''}</span>
        </p>
      </div>

      <Card className="bg-slate-50 border-dashed">
        <p className="text-sm text-slate-600">Source of truth is the current institutional document. Older versions are preserved for audit.</p>
      </Card>

      {versions.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">No versions found.</p>
        </Card>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th className="px-4 py-3 font-medium">Version</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Current</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((v) => (
                  <tr key={v.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">v{v.version_number}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400">{v.id.slice(0, 8)}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{new Date(v.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      {v.is_current ? <Badge tone="success">Current</Badge> : v.status ? <Badge tone="neutral">{v.status}</Badge> : <Badge tone="neutral">Archived</Badge>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{v.is_current ? '✓' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="bg-blue-50/50 border-blue-100">
        <h2 className="text-sm font-semibold text-slate-900">About versions</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Each publish creates a new version. Superseded documents remain accessible for audit but are not returned as current in search or RAG. Use supersession to link the current document.
        </p>
      </Card>

      <div className="flex gap-3 text-sm">
        <Link href={`/documents/${params.id}`} className="font-medium text-[#1d4ed8] hover:underline">
          Back to document
        </Link>
        <span className="text-slate-300">·</span>
        <Link href="/search" className="font-medium text-slate-600 hover:underline">
          Search
        </Link>
      </div>
    </div>
  );
}
