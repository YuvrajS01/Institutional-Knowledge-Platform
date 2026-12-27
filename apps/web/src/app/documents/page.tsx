'use client';

import { DOCUMENT_TYPES } from '@ikp/shared';
import { useState } from 'react';

import { DocumentList, DocumentRow } from '../../components/documents/sheet';
import {
  EmptyState,
  ErrorMessage,
  LoadingRows,
  PageHeader,
  Pager,
} from '../../components/ui/feedback';
import { SelectField } from '../../components/ui/field';
import { authed, authedEnvelope } from '../../lib/api';
import { TYPE_LABELS } from '../../lib/format';
import type { Department, DocumentListItem } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

const PAGE_SIZE = 20;

export default function DocumentsPage() {
  const [filters, setFilters] = useState({ type: '', department: '', sort: 'recent', page: 1 });
  const departments = useResource('departments', () =>
    authed<Department[]>('/departments?page=1&limit=100'),
  );

  const query = new URLSearchParams({
    status: 'PUBLISHED',
    sort: filters.sort,
    page: String(filters.page),
    limit: String(PAGE_SIZE),
  });
  if (filters.type) query.set('document_type', filters.type);
  if (filters.department) query.set('department_id', filters.department);

  const documents = useResource(query.toString(), () =>
    authedEnvelope<DocumentListItem[], { total: number }>(`/documents?${query}`),
  );
  const change = (next: Partial<typeof filters>) =>
    setFilters((current) => ({ ...current, page: 1, ...next }));

  return (
    <>
      <PageHeader title="Documents">Everything your institution has published.</PageHeader>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Type"
          value={filters.type}
          onChange={(event) => change({ type: event.target.value })}
        >
          <option value="">All types</option>
          {DOCUMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Department"
          value={filters.department}
          onChange={(event) => change({ department: event.target.value })}
        >
          <option value="">All departments</option>
          {departments.data?.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Order"
          value={filters.sort}
          onChange={(event) => change({ sort: event.target.value })}
        >
          <option value="recent">Newest first</option>
          <option value="oldest">Oldest first</option>
        </SelectField>
      </div>

      {documents.error ? (
        <ErrorMessage message={documents.error} onRetry={() => void documents.reload()} />
      ) : !documents.data ? (
        <LoadingRows />
      ) : documents.data.data.length === 0 ? (
        <EmptyState title="No published documents here">
          {filters.type || filters.department
            ? 'Choose a different type or department.'
            : 'Documents appear here once they are published.'}
        </EmptyState>
      ) : (
        <div aria-busy={documents.loading}>
          <DocumentList label="Documents">
            {documents.data.data.map((document) => (
              <DocumentRow
                key={document.id}
                href={`/documents/${document.id}`}
                title={document.title}
                type={document.document_type}
                date={document.published_at}
                department={document.department?.name}
              />
            ))}
          </DocumentList>
          <Pager
            page={filters.page}
            pageCount={Math.ceil((documents.data.meta?.total ?? 0) / PAGE_SIZE)}
            onChange={(page) => change({ page })}
          />
        </div>
      )}
    </>
  );
}
