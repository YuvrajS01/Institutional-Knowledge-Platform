'use client';

import {
  DOCUMENT_TRANSITIONS,
  DOCUMENT_TYPES,
  type Capability,
  type DocumentStatus,
} from '@ikp/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';

import { AudienceFields } from '../../../../components/documents/audience-fields';
import { DateList } from '../../../../components/documents/date-list';
import { FileButtons } from '../../../../components/documents/file-buttons';
import { ProcessingStatus } from '../../../../components/documents/processing-status';
import { SheetMark, StatusTag } from '../../../../components/documents/sheet';
import { Button } from '../../../../components/ui/button';
import { ErrorMessage, LoadingRows } from '../../../../components/ui/feedback';
import { SelectField, TextField } from '../../../../components/ui/field';
import { useToast } from '../../../../components/ui/toast';
import { authed, errorMessage } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { audienceFromForm, describeAudience } from '../../../../lib/audience';
import { describeFile, TYPE_LABELS } from '../../../../lib/format';
import type { Department, DocumentDetail, DocumentListItem } from '../../../../lib/types';
import { useResource } from '../../../../lib/use-resource';

interface Action {
  path: string;
  label: string;
  done: string;
  capability: Capability;
  creatorOnly?: boolean;
  secondary?: boolean;
  confirm?: string;
}

/** What can be done next at each stage. The API applies the same rules. */
const ACTIONS: Partial<Record<DocumentStatus, Action[]>> = {
  DRAFT: [
    {
      path: 'submit-review',
      label: 'Submit for review',
      done: 'Submitted for review',
      capability: 'document.edit_draft',
      creatorOnly: true,
    },
  ],
  IN_REVIEW: [
    { path: 'approve', label: 'Approve', done: 'Approved', capability: 'document.approve' },
    {
      path: 'reject',
      label: 'Return to draft',
      done: 'Returned to draft',
      capability: 'document.approve',
      secondary: true,
    },
  ],
  APPROVED: [
    {
      path: 'publish',
      label: 'Publish',
      done: 'Published',
      capability: 'document.publish',
    },
    {
      path: 'reject',
      label: 'Return to draft',
      done: 'Returned to draft',
      capability: 'document.approve',
      secondary: true,
    },
  ],
};

const ARCHIVE: Action = {
  path: 'archive',
  label: 'Archive',
  done: 'Archived',
  capability: 'document.publish',
  secondary: true,
  confirm: 'Archive this document? Members will no longer find it, and this can’t be undone.',
};

const NEXT_STEP: Record<DocumentStatus, string> = {
  DRAFT: 'Check the details, then submit it for review.',
  IN_REVIEW: 'An approver needs to check this before it can be published.',
  APPROVED: 'Ready to publish.',
  PUBLISHED: 'Members can find and read this.',
  SUPERSEDED: 'A newer document has replaced this one.',
  ARCHIVED: 'Kept on record. Members can’t see it.',
};

export default function ManageDocumentPage() {
  const { id } = useParams<{ id: string }>();
  const { me, can } = useAuth();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const {
    data: document,
    error,
    reload,
  } = useResource(id, () => authed<DocumentDetail>(`/documents/${id}`));
  const departments = useResource('departments', () =>
    authed<Department[]>('/departments?page=1&limit=100'),
  );
  const reloadDetails = useCallback(() => void reload(), [reload]);

  if (error) return <ErrorMessage message={error} onRetry={() => void reload()} />;
  if (!document || document.id !== id) return <LoadingRows label="Loading document" />;

  const isCreator = me?.id === document.created_by;
  const canArchive = DOCUMENT_TRANSITIONS[document.status].includes('ARCHIVED');
  const actions = [...(ACTIONS[document.status] ?? []), ...(canArchive ? [ARCHIVE] : [])].filter(
    (action) => can(action.capability) && (!action.creatorOnly || isCreator),
  );
  const canEdit = can('document.approve')
    ? document.status !== 'SUPERSEDED' && document.status !== 'ARCHIVED'
    : isCreator && document.status === 'DRAFT';
  const readers = describeAudience(document.metadata.audience, departments.data ?? []);

  async function send(path: string, done: string, body?: unknown) {
    setBusy(true);
    try {
      await authed(`/documents/${id}/${path}`, { method: 'POST', body });
      showToast(done);
      await reload();
    } catch (actionError) {
      showToast(errorMessage(actionError), { failed: true });
    } finally {
      setBusy(false);
    }
  }

  const dates = document.metadata.extracted_dates.flatMap((entry, index) => {
    const date = entry.isoDate ?? entry.iso_date;
    return date
      ? [{ key: String(index), date, label: entry.label ?? entry.raw, context: entry.context }]
      : [];
  });

  return (
    <>
      <header className="flex items-start gap-4">
        <SheetMark
          type={document.document_type}
          status={document.status}
          date={document.published_at}
        />
        <div className="min-w-0">
          <h1 className="type-title text-2xl">{document.title}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusTag status={document.status} />
            {TYPE_LABELS[document.document_type]}
            <Link href={`/documents/${id}`} className="link">
              View as a reader
            </Link>
          </p>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-white p-4">
        <p>{NEXT_STEP[document.status]}</p>
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.secondary ? 'secondary' : 'primary'}
              busy={busy}
              onClick={() => {
                const question =
                  action.path === 'publish'
                    ? `Publish this document? It can be read by ${readers ? `only: ${readers}` : 'everyone in your institution'}.`
                    : action.confirm;
                if (question && !window.confirm(question)) return;
                void send(action.path, action.done);
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="details">
          <h2 id="details" className="type-sign mb-3 text-xl">
            Details
          </h2>
          <DetailsForm
            key={`${document.updated_at}${document.status}${Boolean(departments.data)}`}
            document={document}
            departments={departments.data ?? []}
            canEdit={canEdit}
            onSaved={reloadDetails}
          />
        </section>
        <div className="space-y-10">
          {(isCreator || can('document.approve')) && (
            <section aria-labelledby="file">
              <h2 id="file" className="type-sign mb-3 text-xl">
                File
              </h2>
              {document.file && (
                <div className="mb-4">
                  <p className="mb-2">{describeFile(document.file)}</p>
                  <div className="flex flex-wrap gap-2">
                    <FileButtons documentId={id} file={document.file} />
                  </div>
                </div>
              )}
              <ProcessingStatus documentId={id} onComplete={reloadDetails} />
            </section>
          )}
          <section aria-labelledby="found-dates">
            <h2 id="found-dates" className="type-sign mb-3 text-xl">
              Dates found
            </h2>
            {dates.length > 0 ? (
              <DateList label="Dates found" entries={dates} />
            ) : (
              <p className="text-ink-soft">No dates were found in this document.</p>
            )}
          </section>
          {document.status === 'PUBLISHED' && can('document.publish') && (
            <ReplaceDocument
              documentId={id}
              busy={busy}
              onReplace={(replacementId, reason) =>
                void send('supersede', 'Marked as replaced', {
                  superseded_by_document_id: replacementId,
                  ...(reason ? { reason } : {}),
                })
              }
            />
          )}
        </div>
      </div>
    </>
  );
}

function DetailsForm({
  document,
  departments,
  canEdit,
  onSaved,
}: {
  document: DocumentDetail;
  departments: Department[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const { metadata } = document;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    setBusy(true);
    try {
      await authed(`/documents/${document.id}`, {
        method: 'PATCH',
        body: {
          title: value('title'),
          tags: splitTags(value('tags')),
          document_type: value('type'),
          academic_year: value('academic_year') || null,
          course: value('course') || null,
          semester: value('semester') ? Number(value('semester')) : null,
          audience: audienceFromForm(form),
        },
      });
      showToast('Details saved');
      onSaved();
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Title"
          name="title"
          required
          maxLength={500}
          defaultValue={document.title}
          className="sm:col-span-2"
        />
        <SelectField label="Type" name="type" defaultValue={document.document_type}>
          {DOCUMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Academic year"
          name="academic_year"
          maxLength={50}
          defaultValue={metadata.academic_year ?? ''}
        />
        <TextField
          label="Course"
          name="course"
          maxLength={200}
          defaultValue={metadata.course ?? ''}
        />
        <TextField
          label="Semester"
          name="semester"
          type="number"
          min={1}
          max={12}
          defaultValue={metadata.semester ?? ''}
        />
        <TextField
          label="Tags"
          name="tags"
          hint="Separate with commas"
          defaultValue={metadata.tags.join(', ')}
        />
        <div className="sm:col-span-2">
          <AudienceFields audience={metadata.audience} departments={departments} />
        </div>
        {canEdit && (
          <div className="sm:col-span-2">
            <Button type="submit" busy={busy} variant="secondary">
              Save details
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}

function splitTags(value: string): string[] {
  return [...new Set(value.split(',').map((tag) => tag.trim()))].filter(Boolean);
}

function ReplaceDocument({
  documentId,
  busy,
  onReplace,
}: {
  documentId: string;
  busy: boolean;
  onReplace: (replacementId: string, reason: string) => void;
}) {
  const [search, setSearch] = useState('');
  const query = new URLSearchParams({ status: 'PUBLISHED', limit: '50', sort: 'recent' });
  if (search) query.set('search', search);
  // Only published documents are offered, so readers are never sent to a draft.
  const candidates = useResource(`replace?${query}`, () =>
    authed<DocumentListItem[]>(`/documents?${query}`),
  );
  const options = candidates.data?.filter((item) => item.id !== documentId) ?? [];

  return (
    <section aria-labelledby="replace">
      <h2 id="replace" className="type-sign mb-1 text-xl">
        Replace
      </h2>
      <p className="mb-4 text-ink-soft">
        Publish the new document first, then choose it here. Readers of this one will be sent to it.
      </p>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const replacement = options.find((item) => item.id === form.get('replacement'));
          if (!replacement) return;
          if (
            !window.confirm(
              `Mark this as replaced by “${replacement.title}”? This can’t be undone.`,
            )
          )
            return;
          onReplace(replacement.id, String(form.get('reason') ?? '').trim());
        }}
      >
        <TextField
          label="Narrow the list by title"
          type="search"
          maxLength={200}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SelectField
          label="New document"
          name="replacement"
          required
          defaultValue=""
          hint={
            candidates.error ??
            (candidates.data && options.length === 0
              ? 'No other published documents match.'
              : undefined)
          }
        >
          <option value="" disabled>
            Choose a document
          </option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </SelectField>
        <TextField label="Reason (optional)" name="reason" maxLength={500} />
        <Button type="submit" variant="danger" busy={busy}>
          Mark as replaced
        </Button>
      </form>
    </section>
  );
}
