'use client';

import type { AuditAction, AuditLogEntry } from '@ikp/shared';
import Link from 'next/link';
import { useState } from 'react';

import {
  EmptyState,
  ErrorMessage,
  LoadingRows,
  PageHeader,
  Pager,
} from '../../../components/ui/feedback';
import { SelectField } from '../../../components/ui/field';
import { authedEnvelope } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { formatDateTime } from '../../../lib/format';
import { useResource } from '../../../lib/use-resource';

const PAGE_SIZE = 25;

const ACTION_LABELS: Record<AuditAction, string> = {
  'document.created': 'Created',
  'document.uploaded': 'File uploaded',
  'document.updated': 'Details changed',
  'document.submitted_for_review': 'Submitted for review',
  'document.returned_to_draft': 'Returned to draft',
  'document.approved': 'Approved',
  'document.published': 'Published',
  'document.archived': 'Archived',
  'document.superseded': 'Marked as replaced',
  'member.added': 'Person added',
  'member.updated': 'Person’s details changed',
  'member.removed': 'Person removed',
  'member.password_reset': 'Password reset',
};

export default function ActivityLogPage() {
  const { me } = useAuth();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (action) query.set('action', action);
  const log = useResource(query.toString(), () =>
    authedEnvelope<AuditLogEntry[], { total: number }>(`/admin/audit-logs?${query}`),
  );

  return (
    <>
      <PageHeader title="Activity log">
        Every change made to documents and people, newest first.
      </PageHeader>
      <SelectField
        label="Show"
        className="mb-6 max-w-xs"
        value={action}
        onChange={(event) => {
          setAction(event.target.value);
          setPage(1);
        }}
      >
        <option value="">All activity</option>
        {Object.entries(ACTION_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      {log.error ? (
        <ErrorMessage message={log.error} onRetry={() => void log.reload()} />
      ) : !log.data ? (
        <LoadingRows />
      ) : log.data.data.length === 0 ? (
        <EmptyState title="No activity to show" />
      ) : (
        <div aria-busy={log.loading}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left">
              <thead className="border-b border-line-strong text-sm text-ink-soft">
                <tr>
                  <th className="py-2 pr-4 font-medium">When</th>
                  <th className="py-2 pr-4 font-medium">What happened</th>
                  <th className="py-2 pr-4 font-medium">Who</th>
                  <th className="py-2 font-medium">Document or person</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {log.data.data.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap py-3 pr-4">
                      {formatDateTime(entry.created_at)}
                    </td>
                    <td className="py-3 pr-4 font-medium">
                      {ACTION_LABELS[entry.action as AuditAction] ?? entry.action}
                    </td>
                    <td className="py-3 pr-4">
                      {entry.actor_user_id === me?.id ? 'You' : entry.actor_name}
                    </td>
                    <td className="py-3">
                      {entry.entity_type === 'document' ? (
                        <Link href={`/admin/documents/${entry.entity_id}`} className="link">
                          {typeof entry.metadata.title === 'string'
                            ? entry.metadata.title
                            : 'Open document'}
                        </Link>
                      ) : (
                        typeof entry.metadata.name === 'string' && entry.metadata.name
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={page}
            pageCount={Math.ceil((log.data.meta?.total ?? 0) / PAGE_SIZE)}
            onChange={setPage}
          />
        </div>
      )}
    </>
  );
}
