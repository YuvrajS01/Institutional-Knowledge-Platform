'use client';

import { DOCUMENT_STATUSES, type DocumentStatus } from '@ikp/shared';
import { useState, type ReactNode } from 'react';

import { authedEnvelope } from '../../lib/api';
import { STATUS_LABELS } from '../../lib/format';
import type { DocumentListItem } from '../../lib/types';
import { useResource } from '../../lib/use-resource';
import { Button } from '../ui/button';
import { EmptyState, ErrorMessage, LoadingRows, Pager } from '../ui/feedback';
import { SelectField, TextField } from '../ui/field';
import { DocumentList, DocumentRow } from './sheet';

const PAGE_SIZE = 20;

/** Title search and paging shared by the document manager and the review queue. */
export function AdminDocumentList({
  endpoint,
  initialStatus,
  empty,
}: {
  endpoint: '/documents' | '/documents/review-queue';
  /** Enables the status filter. Leave undefined for viewers who may not filter by status. */
  initialStatus?: DocumentStatus | '';
  empty: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (search) query.set('search', search);
  if (status) query.set('status', status);

  const documents = useResource(`${endpoint}?${query}`, () =>
    authedEnvelope<DocumentListItem[], { total: number }>(`${endpoint}?${query}`),
  );

  return (
    <>
      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get('search') ?? '').trim());
          setPage(1);
        }}
      >
        <TextField
          label="Title"
          name="search"
          type="search"
          maxLength={200}
          className="min-w-0 flex-1 basis-56"
        />
        {status !== undefined && (
          <SelectField
            label="Status"
            className="basis-44"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as DocumentStatus | '');
              setPage(1);
            }}
          >
            <option value="">Any status</option>
            {DOCUMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </SelectField>
        )}
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </form>

      {documents.error ? (
        <ErrorMessage message={documents.error} onRetry={() => void documents.reload()} />
      ) : !documents.data ? (
        <LoadingRows />
      ) : documents.data.data.length === 0 ? (
        search || status ? (
          <EmptyState title="No documents match">Try a different title or status.</EmptyState>
        ) : (
          empty
        )
      ) : (
        <div aria-busy={documents.loading}>
          <DocumentList label="Documents">
            {documents.data.data.map((document) => (
              <DocumentRow
                key={document.id}
                href={`/admin/documents/${document.id}`}
                title={document.title}
                type={document.document_type}
                status={document.status}
                date={document.published_at}
                department={document.department?.name}
                showStatus
              />
            ))}
          </DocumentList>
          <Pager
            page={page}
            pageCount={Math.ceil((documents.data.meta?.total ?? 0) / PAGE_SIZE)}
            onChange={setPage}
          />
        </div>
      )}
    </>
  );
}
