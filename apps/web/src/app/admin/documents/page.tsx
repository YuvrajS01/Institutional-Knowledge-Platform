'use client';

import { hasCapability, type DocumentStatus, type DocumentType, type Role } from '@ikp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Badge, StatusBadge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { ApiError, apiEnvelopeRequest, apiRequest } from '../../../lib/api';
import { clearSession, getSession } from '../../../lib/auth';

interface DocumentListItem {
  id: string;
  title: string;
  document_type: DocumentType;
  department: { id: string; name: string } | null;
  status: DocumentStatus;
  published_at: string | null;
  summary: string | null;
}

interface MeResponse {
  id: string;
  name: string;
  email: string;
  memberships: { institution_id: string; role: Role }[];
}

type LoadState = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready' };

const PAGE_LIMIT = 20;

export default function AdminDocumentsPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (nextPage: number, nextSearch: string, nextStatus: string) => {
      const current = getSession();
      if (!current) {
        router.replace('/login');
        return;
      }
      const query = new URLSearchParams({ page: String(nextPage), limit: String(PAGE_LIMIT) });
      if (nextSearch) query.set('search', nextSearch);
      if (nextStatus) query.set('status', nextStatus);
      const [me, list] = await Promise.all([
        apiRequest<MeResponse>('/auth/me', { token: current.accessToken }),
        apiEnvelopeRequest<DocumentListItem[], { total: number }>(
          `/documents?${query.toString()}`,
          { token: current.accessToken, institutionId: current.institutionId },
        ),
      ]);
      const membership = me.memberships.find((m) => m.institution_id === current.institutionId);
      setRole(membership?.role ?? null);
      setDocuments(list.data);
      setTotal(list.meta?.total ?? 0);
    },
    [router],
  );

  useEffect(() => {
    const current = getSession();
    if (!current) {
      router.replace('/login');
      return;
    }
    refresh(1, '', '')
      .then(() => setState({ phase: 'ready' }))
      .catch((requestError) => {
        if (requestError instanceof ApiError && requestError.statusCode === 401) {
          clearSession();
          router.replace('/login');
          return;
        }
        setState({
          phase: 'error',
          message: requestError instanceof Error ? requestError.message : 'Failed to load documents.',
        });
      });
  }, [router, refresh]);

  async function runAction(action: string, document: DocumentListItem) {
    setError(null);
    setNotice(null);
    const current = getSession();
    if (!current) return;
    try {
      await apiRequest(`/documents/${document.id}/${action}`, {
        method: 'POST',
        token: current.accessToken,
        institutionId: current.institutionId,
      });
      await refresh(page, search, statusFilter);
      setNotice(`Document "${document.title}" updated.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Action failed.');
    }
  }

  async function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    await refresh(1, search, statusFilter);
  }

  const canApprove = role ? hasCapability(role, 'document.approve') : false;
  const canPublish = role ? hasCapability(role, 'document.publish') : false;
  const canEdit = role ? hasCapability(role, 'document.edit_draft') : false;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-100" />
        <Card className="p-6">
          <div className="h-48 animate-pulse rounded bg-slate-50" />
        </Card>
      </div>
    );
  }
  if (state.phase === 'error') {
    return (
      <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
        {state.message}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {notice && (
        <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Documents</h2>
            <p className="text-xs text-slate-500">{total} total · lifecycle-aware · current version wins</p>
          </div>
          <Link href="/admin/documents/upload" className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1d4ed8] px-4 text-sm font-medium text-white hover:bg-[#1e40af]">
            Upload document
          </Link>
        </div>

        <form className="mt-4 flex flex-wrap gap-2" onSubmit={applyFilters}>
          <input
            placeholder="Search title…"
            aria-label="Search documents"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-9 flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-3 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="IN_REVIEW">In review</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
            <option value="SUPERSEDED">Superseded</option>
          </select>
          <Button type="submit" size="sm">
            Apply
          </Button>
        </form>

        {documents.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-600">No documents found.</p>
            <p className="mt-1 text-xs text-slate-500">Upload a PDF to get started.</p>
            <Link href="/admin/documents/upload" className="mt-3 inline-flex text-xs font-medium text-[#1d4ed8] hover:underline">
              Upload now →
            </Link>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Title</th>
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 font-medium">Department</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Published</th>
                  {canEdit && <th className="pb-2 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => (
                  <tr key={document.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                    <td className="py-3">
                      <Link href={`/documents/${document.id}`} className="font-medium text-slate-900 hover:text-[#1d4ed8] hover:underline">
                        {document.title}
                      </Link>
                      {document.summary && <p className="max-w-[320px] truncate text-xs text-slate-500">{document.summary}</p>}
                    </td>
                    <td className="py-3 text-slate-600">{document.document_type}</td>
                    <td className="py-3 text-slate-600">{document.department?.name ?? '—'}</td>
                    <td className="py-3">
                      <StatusBadge status={document.status} />
                    </td>
                    <td className="py-3 text-slate-600">{document.published_at ? new Date(document.published_at).toLocaleDateString() : '—'}</td>
                    {canEdit && (
                      <td className="py-3">
                        <div className="flex gap-1.5">
                          {document.status === 'DRAFT' && (
                            <Button size="sm" onClick={() => void runAction('submit-review', document)}>
                              Submit
                            </Button>
                          )}
                          {document.status === 'IN_REVIEW' && canApprove && (
                            <Button size="sm" onClick={() => void runAction('approve', document)}>
                              Approve
                            </Button>
                          )}
                          {document.status === 'APPROVED' && canPublish && (
                            <Button size="sm" onClick={() => void runAction('publish', document)}>
                              Publish
                            </Button>
                          )}
                          {document.status === 'PUBLISHED' && canPublish && (
                            <Button variant="danger" size="sm" onClick={() => void runAction('archive', document)}>
                              Archive
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); void refresh(page - 1, search, statusFilter); }}>
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); void refresh(page + 1, search, statusFilter); }}>
            Next
          </Button>
        </div>
      </Card>
    </div>
  );
}
