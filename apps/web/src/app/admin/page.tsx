'use client';

import type { DocumentStatus } from '@ikp/shared';
import Link from 'next/link';

import { DocumentList, DocumentRow } from '../../components/documents/sheet';
import { ButtonLink } from '../../components/ui/button';
import { ErrorMessage, LoadingRows, PageHeader } from '../../components/ui/feedback';
import { Icon } from '../../components/ui/icons';
import { authedEnvelope } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { STATUS_LABELS } from '../../lib/format';
import type { DocumentListItem } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

const STAGES: DocumentStatus[] = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED'];

export default function AdminOverviewPage() {
  const { can } = useAuth();
  // Only approvers may filter the list by an unpublished status.
  const seesStages = can('document.approve');
  const stages = useResource(seesStages ? 'stages' : null, () =>
    Promise.all(
      STAGES.map(async (status) => {
        const { meta } = await authedEnvelope<unknown, { total: number }>(
          `/documents?status=${status}&limit=1`,
        );
        return { status, total: meta?.total ?? 0 };
      }),
    ),
  );
  const waiting = useResource(seesStages ? 'waiting' : 'latest', () =>
    authedEnvelope<DocumentListItem[]>(
      seesStages ? '/documents/review-queue?limit=5&sort=oldest' : '/documents?limit=5',
    ),
  );

  return (
    <>
      <PageHeader
        title="Overview"
        action={
          <ButtonLink href="/admin/documents/upload">
            <Icon name="upload" />
            Upload document
          </ButtonLink>
        }
      />

      {seesStages && (
        <section aria-labelledby="stages" className="mb-10">
          <h2 id="stages" className="sr-only">
            Documents at each stage
          </h2>
          {stages.error ? (
            <ErrorMessage message={stages.error} onRetry={() => void stages.reload()} />
          ) : (
            <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-line sm:grid-cols-4">
              {STAGES.map((status) => (
                <li key={status}>
                  <Link
                    href={`/admin/documents?status=${status}`}
                    className="block h-full bg-white p-4 hover:bg-baize-tint"
                  >
                    <span>{STATUS_LABELS[status]}</span>
                    <span className="type-sign block text-2xl">
                      {stages.data?.find((stage) => stage.status === status)?.total ?? '–'}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section aria-labelledby="waiting">
        <h2 id="waiting" className="type-sign mb-3 text-xl">
          {seesStages ? 'Waiting for review' : 'Latest documents'}
        </h2>
        {waiting.error ? (
          <ErrorMessage message={waiting.error} onRetry={() => void waiting.reload()} />
        ) : !waiting.data ? (
          <LoadingRows count={3} />
        ) : waiting.data.data.length === 0 ? (
          <p className="border-y border-line py-4 text-ink-soft">
            {seesStages ? 'Nothing is waiting for review.' : 'No documents yet.'}
          </p>
        ) : (
          <DocumentList label={seesStages ? 'Waiting for review' : 'Latest documents'}>
            {waiting.data.data.map((document) => (
              <DocumentRow
                key={document.id}
                href={`/admin/documents/${document.id}`}
                title={document.title}
                type={document.document_type}
                status={document.status}
                date={document.published_at}
                department={document.department?.name}
                showStatus={!seesStages}
              />
            ))}
          </DocumentList>
        )}
      </section>
    </>
  );
}
