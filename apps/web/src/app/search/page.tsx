'use client';

import { DOCUMENT_TYPES, type DocumentType } from '@ikp/shared';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { DocumentList, DocumentRow, PAPER } from '../../components/documents/sheet';
import { Button, ButtonLink } from '../../components/ui/button';
import { EmptyState, ErrorMessage, LoadingRows } from '../../components/ui/feedback';
import { SelectField, TextField } from '../../components/ui/field';
import { Icon } from '../../components/ui/icons';
import { useToast } from '../../components/ui/toast';
import { authed, errorMessage } from '../../lib/api';
import { plural, TYPE_LABELS } from '../../lib/format';
import type { Department } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

interface SearchResult {
  document_id: string;
  title: string;
  document_type: DocumentType;
  department_id: string | null;
  match_reasons: string[];
  published_at: string | null;
  snippet: string | null;
}

const MORE_FILTERS = ['department', 'since', 'year', 'course', 'semester', 'tag'] as const;
const SINCE_OPTIONS = [
  { value: '30', label: 'Last 30 days' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last year' },
];

/** The API ranks at most 40 candidates per query, so one request returns all of them. */
const RESULT_LIMIT = 50;

function apiQuery(params: URLSearchParams): string {
  const query = new URLSearchParams({
    q: params.get('q')?.trim() ?? '',
    limit: String(RESULT_LIMIT),
  });
  const copy = (from: string, to: string) => {
    const value = params.get(from)?.trim();
    if (value) query.set(to, value);
  };
  copy('type', 'document_type');
  copy('department', 'department_id');
  copy('year', 'academic_year');
  copy('course', 'course');
  copy('semester', 'semester');
  copy('tag', 'tag');
  const days = Number(params.get('since'));
  if (days > 0) {
    query.set('published_from', new Date(Date.now() - days * 86_400_000).toISOString());
  }
  return query.toString();
}

function matchReason(reasons: string[]): string {
  if (reasons.includes('lexical')) return 'Contains your words';
  return reasons.includes('semantic') ? 'Similar in meaning' : '';
}

function SearchContent() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const showToast = useToast();
  const q = params.get('q')?.trim() ?? '';
  const type = params.get('type') ?? '';
  const activeMore = MORE_FILTERS.filter((name) => params.get(name)).length;
  const [showMore, setShowMore] = useState(activeMore > 0);
  const [reportedQuery, setReportedQuery] = useState<string | null>(null);

  const departments = useResource('departments', () =>
    authed<Department[]>('/departments?page=1&limit=100'),
  );
  const search = useResource(q ? params.toString() : null, () =>
    authed<{ results: SearchResult[] }>(`/search?${apiQuery(params)}`),
  );
  const results = search.data?.results;
  const departmentName = (id: string | null) =>
    departments.data?.find((department) => department.id === id)?.name;

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [name, value] of Object.entries(changes)) {
      if (value.trim()) next.set(name, value.trim());
      else next.delete(name);
    }
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const clearFilters = () =>
    update(Object.fromEntries(['type', ...MORE_FILTERS].map((name) => [name, ''])));

  async function reportMissing() {
    try {
      await authed('/search/unresolved', { method: 'POST', body: { query: q, context: {} } });
      setReportedQuery(q);
      showToast('Reported as missing');
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    }
  }

  return (
    <>
      <h1 className="type-sign text-2xl">Search</h1>
      <form
        key={q}
        role="search"
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          update({ q: String(new FormData(event.currentTarget).get('q') ?? '') });
        }}
      >
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded border border-line-strong bg-white px-3 focus-within:border-baize">
          <Icon name="search" className="h-5 w-5 text-baize" />
          <span className="sr-only">Search documents</span>
          <input
            name="q"
            type="search"
            required
            maxLength={200}
            autoFocus={!q}
            defaultValue={q}
            placeholder="Describe it in your own words"
            className="w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-ink-soft"
          />
        </label>
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Document type">
        {['', ...DOCUMENT_TYPES].map((value) => (
          <button
            key={value || 'all'}
            type="button"
            aria-pressed={type === value}
            onClick={() => update({ type: value })}
            className={`inline-flex min-h-11 items-center gap-2 rounded border px-3 ${type === value ? 'border-ink bg-ink text-white' : 'border-line-strong bg-white hover:border-ink'}`}
          >
            {value && (
              <span
                aria-hidden
                className={`h-4 w-3 border border-ink/25 ${PAPER[value as DocumentType]}`}
              />
            )}
            {value ? TYPE_LABELS[value as DocumentType] : 'All types'}
          </button>
        ))}
        <Button
          variant="quiet"
          aria-expanded={showMore}
          aria-controls="more-filters"
          onClick={() => setShowMore((value) => !value)}
        >
          <Icon name="filter" />
          {activeMore > 0 ? `More filters (${activeMore})` : 'More filters'}
        </Button>
      </div>

      {showMore && (
        <form
          id="more-filters"
          key={params.toString()}
          className="mt-3 grid gap-4 rounded-lg bg-white p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            update(Object.fromEntries(MORE_FILTERS.map((n) => [n, String(form.get(n) ?? '')])));
          }}
        >
          <SelectField
            label="Department"
            name="department"
            defaultValue={params.get('department') ?? ''}
          >
            <option value="">Any department</option>
            {departments.data?.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Published" name="since" defaultValue={params.get('since') ?? ''}>
            <option value="">Any time</option>
            {SINCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Academic year"
            name="year"
            placeholder="2026-27"
            defaultValue={params.get('year') ?? ''}
          />
          <TextField
            label="Course"
            name="course"
            placeholder="B.Tech"
            defaultValue={params.get('course') ?? ''}
          />
          <TextField
            label="Semester"
            name="semester"
            type="number"
            min={1}
            max={12}
            defaultValue={params.get('semester') ?? ''}
          />
          <TextField label="Tag" name="tag" defaultValue={params.get('tag') ?? ''} />
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit">Apply filters</Button>
            <Button variant="quiet" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        </form>
      )}

      <div className="mt-6" aria-busy={search.loading}>
        {!q ? (
          <EmptyState title="Search by meaning, not just title">
            Type what you remember, such as “notice about late fee for exam forms”. You don’t need
            the exact wording.
          </EmptyState>
        ) : search.error ? (
          <ErrorMessage message={search.error} onRetry={() => void search.reload()} />
        ) : !results || search.loading ? (
          <LoadingRows label="Searching" />
        ) : results.length === 0 ? (
          <EmptyState
            title="No official document matches that search"
            action={
              <>
                {(type || activeMore > 0) && <Button onClick={clearFilters}>Clear filters</Button>}
                <Button
                  variant="secondary"
                  disabled={reportedQuery === q}
                  onClick={() => void reportMissing()}
                >
                  {reportedQuery === q ? 'Reported as missing' : 'Report as missing'}
                </Button>
              </>
            }
          >
            Try fewer words, a broader phrase, or leave out dates. If the document should be here,
            report it so the office can see the gap.
          </EmptyState>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
              <p role="status" className="font-medium">
                {plural(results.length, 'document')}
              </p>
              <Link href={`/ask?q=${encodeURIComponent(q)}`} className="link">
                Ask this as a question
              </Link>
            </div>
            <DocumentList label="Search results">
              {results.map((result) => (
                <DocumentRow
                  key={result.document_id}
                  href={`/documents/${result.document_id}`}
                  title={result.title}
                  type={result.document_type}
                  date={result.published_at}
                  department={departmentName(result.department_id)}
                >
                  <p className="mt-1 max-w-prose text-sm">
                    {result.snippet ?? matchReason(result.match_reasons)}
                  </p>
                </DocumentRow>
              ))}
            </DocumentList>
            <p className="mt-6 text-ink-soft">
              Not what you need?{' '}
              <ButtonLink variant="quiet" href="/documents" className="!px-1">
                Browse all documents
              </ButtonLink>
            </p>
          </>
        )}
      </div>
    </>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<LoadingRows />}>
      <SearchContent />
    </Suspense>
  );
}
