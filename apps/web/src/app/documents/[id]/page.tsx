'use client';

import type { DocumentType } from '@ikp/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { DateList } from '../../../components/documents/date-list';
import { FileButtons } from '../../../components/documents/file-buttons';
import {
  DocumentList,
  DocumentRow,
  isVoid,
  PAPER,
  StatusTag,
} from '../../../components/documents/sheet';
import { Button, ButtonLink } from '../../../components/ui/button';
import { EmptyState, ErrorMessage, LoadingRows } from '../../../components/ui/feedback';
import { Icon } from '../../../components/ui/icons';
import { useToast } from '../../../components/ui/toast';
import { authed, errorMessage } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { isRestricted } from '../../../lib/audience';
import { describeFile, formatDate, TYPE_LABELS } from '../../../lib/format';
import type { Bookmark, DocumentDetail, DocumentVersion } from '../../../lib/types';
import { useResource } from '../../../lib/use-resource';

interface RelatedDocument {
  document_id: string;
  title: string;
  document_type: DocumentType;
  published_at: string | null;
}

export default function DocumentPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const showToast = useToast();
  const detail = useResource(id, () => authed<DocumentDetail>(`/documents/${id}`));
  const versions = useResource(`versions:${id}`, () =>
    authed<DocumentVersion[]>(`/documents/${id}/versions`),
  );
  const related = useResource(`related:${id}`, () =>
    authed<RelatedDocument[]>(`/documents/${id}/related`),
  );
  const bookmarks = useResource('bookmarks', () => authed<Bookmark[]>('/bookmarks'));
  const [saving, setSaving] = useState(false);

  if (detail.errorStatus === 404) {
    return (
      <EmptyState
        title="This document isn’t available"
        action={<ButtonLink href="/search">Search documents</ButtonLink>}
      >
        It may have been removed, or it isn’t published to you.
      </EmptyState>
    );
  }
  if (detail.error) {
    return <ErrorMessage message={detail.error} onRetry={() => void detail.reload()} />;
  }
  const document = detail.data;
  if (!document || document.id !== id) return <LoadingRows label="Loading document" />;

  const saved = bookmarks.data?.some((bookmark) => bookmark.document_id === id) ?? false;
  const replaced = isVoid(document.status);
  const { metadata } = document;
  const dates = metadata.extracted_dates.flatMap((entry, index) => {
    const date = entry.isoDate ?? entry.iso_date;
    return date
      ? [{ key: String(index), date, label: entry.label ?? entry.raw, context: entry.context }]
      : [];
  });
  dates.sort((a, b) => a.date.localeCompare(b.date));

  async function toggleSaved() {
    setSaving(true);
    try {
      if (saved) await authed(`/bookmarks/${id}`, { method: 'DELETE' });
      else await authed('/bookmarks', { method: 'POST', body: { document_id: id } });
      await bookmarks.reload();
      showToast(saved ? 'Removed from saved' : 'Saved');
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/documents/${id}`);
      showToast('Link copied');
    } catch {
      showToast('Couldn’t copy. Copy the address from your browser instead.', { failed: true });
    }
  }

  return (
    <article>
      {document.status === 'SUPERSEDED' && (
        <div className="mb-4 rounded bg-stamp-tint px-4 py-3 text-stamp">
          <p className="font-semibold">This document has been replaced. Don’t act on it.</p>
          <p>
            {document.superseded_by && (
              <>
                Use{' '}
                <Link
                  href={`/documents/${document.superseded_by.id}`}
                  className="font-medium underline underline-offset-4"
                >
                  {document.superseded_by.title}
                </Link>{' '}
                instead.
              </>
            )}
            {document.superseded_reason && ` Reason: ${document.superseded_reason}`}
          </p>
        </div>
      )}

      <header
        style={{ '--fold': '36px' } as React.CSSProperties}
        className={`sheet px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-7 ${replaced ? 'bg-paper-void' : PAPER[document.document_type]}`}
      >
        <p className="pr-10">
          {TYPE_LABELS[document.document_type]}
          {document.department && ` from ${document.department.name}`}
        </p>
        <h1 className="type-title mt-2 max-w-3xl text-2xl sm:text-3xl">{document.title}</h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          {document.is_current ? (
            <span className="rounded bg-baize px-2 py-0.5 text-sm font-medium text-white">
              Current version
            </span>
          ) : (
            <StatusTag status={document.status} />
          )}
          {document.published_at
            ? `Published ${formatDate(document.published_at)}`
            : 'Not published yet'}
        </p>
      </header>

      <div className="mt-4 flex flex-wrap gap-2">
        {document.file && <FileButtons documentId={id} file={document.file} />}
        <Button
          variant="secondary"
          busy={saving}
          disabled={!bookmarks.data}
          aria-pressed={saved}
          onClick={() => void toggleSaved()}
        >
          <Icon name="saved" filled={saved} />
          {saved ? 'Saved' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={() => void copyLink()}>
          <Icon name="link" />
          Copy link
        </Button>
        {can('document.edit_draft') && (
          <ButtonLink variant="secondary" href={`/admin/documents/${id}`}>
            Manage
          </ButtonLink>
        )}
      </div>

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-10">
          <Section title="Summary">
            {document.summary ? (
              <>
                <p className="max-w-prose whitespace-pre-line text-lg">{document.summary}</p>
                <p className="mt-2 text-sm text-ink-soft">
                  Made automatically from the document’s text. The document itself is what counts.
                </p>
              </>
            ) : (
              <p className="text-ink-soft">
                No summary yet. One appears once the document’s text has been read.
              </p>
            )}
          </Section>
          <Section title="Dates in this document">
            {dates.length > 0 ? (
              <DateList label="Dates in this document" entries={dates} />
            ) : (
              <p className="text-ink-soft">No dates were found in this document.</p>
            )}
          </Section>
        </div>

        <div className="space-y-10">
          <Section title="Details">
            <dl className="divide-y divide-line border-y border-line">
              <Detail term="Academic year">{metadata.academic_year}</Detail>
              <Detail term="Course">{metadata.course}</Detail>
              <Detail term="Semester">{metadata.semester}</Detail>
              <Detail term="In effect from">{formatDate(document.effective_from)}</Detail>
              <Detail term="In effect until">{formatDate(document.effective_to)}</Detail>
              <Detail term="Last updated">{formatDate(document.updated_at)}</Detail>
              <Detail term="File">{document.file && describeFile(document.file)}</Detail>
              <Detail term="Who can read it">
                {isRestricted(metadata.audience) && 'Only some members'}
              </Detail>
              <Detail term="Tags">{metadata.tags.join(', ')}</Detail>
              {versions.data && versions.data.length > 0 && (
                <Detail term="Versions">
                  <Link href={`/documents/${id}/versions`} className="link">
                    {versions.data.length === 1 ? '1 version' : `${versions.data.length} versions`}
                  </Link>
                </Detail>
              )}
            </dl>
          </Section>
        </div>
      </div>

      {related.data && related.data.length > 0 && (
        <div className="mt-10">
          <Section title="Related documents">
            <DocumentList label="Related documents">
              {related.data.map((item) => (
                <DocumentRow
                  key={item.document_id}
                  href={`/documents/${item.document_id}`}
                  title={item.title}
                  type={item.document_type}
                  date={item.published_at}
                />
              ))}
            </DocumentList>
          </Section>
        </div>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="type-sign mb-3 text-xl">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="flex justify-between gap-6 py-2.5">
      <dt className="shrink-0 text-ink-soft">{term}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
