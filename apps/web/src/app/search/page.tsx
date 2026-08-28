'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ListSkeleton } from '../../components/ui/skeleton';
import { ApiError, apiEnvelopeRequest } from '../../lib/api';
import { getSession } from '../../lib/auth';

interface SearchResult {
  document_id: string;
  title: string;
  score: number;
  summary: string | null;
  match_reasons: string[];
  published_at: string | null;
  is_current: boolean;
}

interface SearchResponse {
  query: string;
  results: SearchResult[];
  facets: {
    departments: { id: string; name: string; count: number }[];
    document_types?: { type: string; count: number }[];
  };
}

interface SearchMeta {
  total: number;
  latency_ms: number;
}

type SearchState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'empty'; query: string }
  | {
      phase: 'success';
      query: string;
      results: SearchResult[];
      meta: SearchMeta;
      facets: SearchResponse['facets'];
    };

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const [departmentId, setDepartmentId] = useState(searchParams.get('department_id') ?? '');
  const [documentType, setDocumentType] = useState(searchParams.get('document_type') ?? '');
  const [academicYear, setAcademicYear] = useState(searchParams.get('academic_year') ?? '');
  const [course, setCourse] = useState(searchParams.get('course') ?? '');
  const [semester, setSemester] = useState(searchParams.get('semester') ?? '');
  const [tag, setTag] = useState(searchParams.get('tag') ?? '');
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      searchParams.get('academic_year') ||
        searchParams.get('course') ||
        searchParams.get('semester') ||
        searchParams.get('tag'),
    ),
  );
  const [page, setPage] = useState(Number(searchParams.get('page') ?? '1'));
  const [state, setState] = useState<SearchState>(initialQuery ? { phase: 'loading' } : { phase: 'idle' });

  type SearchOpts = {
    page: number;
    departmentId: string;
    documentType: string;
    academicYear: string;
    course: string;
    semester: string;
    tag: string;
  };

  async function executeSearch(q: string, opts: SearchOpts) {
    const trimmed = q.trim();
    if (!trimmed) {
      setState({ phase: 'idle' });
      return;
    }
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    setState({ phase: 'loading' });
    const params = new URLSearchParams({
      q: trimmed,
      page: String(opts.page),
      limit: '20',
    });
    if (opts.departmentId) params.set('department_id', opts.departmentId);
    if (opts.documentType) params.set('document_type', opts.documentType);
    if (opts.academicYear) params.set('academic_year', opts.academicYear);
    if (opts.course) params.set('course', opts.course);
    if (opts.semester) params.set('semester', opts.semester);
    if (opts.tag) params.set('tag', opts.tag);

    try {
      const full = await apiEnvelopeRequest<SearchResponse, SearchMeta>(`/search?${params.toString()}`, {
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      const data = full.data;
      const meta = full.meta ?? { total: data.results.length, latency_ms: 0 };
      if (data.results.length === 0) {
        setState({ phase: 'empty', query: trimmed });
      } else {
        setState({
          phase: 'success',
          query: trimmed,
          results: data.results,
          meta,
          facets: data.facets,
        });
      }
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) {
        router.replace('/login');
        return;
      }
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'Search failed.',
      });
    }
  }

  useEffect(() => {
    if (initialQuery) {
      void executeSearch(initialQuery, {
        page,
        departmentId,
        documentType,
        academicYear,
        course,
        semester,
        tag,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (departmentId) params.set('department_id', departmentId);
    if (documentType) params.set('document_type', documentType);
    if (academicYear) params.set('academic_year', academicYear);
    if (course) params.set('course', course);
    if (semester) params.set('semester', semester);
    if (tag) params.set('tag', tag);
    if (page !== 1) params.set('page', String(page));
    router.push(`/search?${params.toString()}`);
    void executeSearch(query, {
      page,
      departmentId,
      documentType,
      academicYear,
      course,
      semester,
      tag,
    });
  }

  function handlePageChange(newPage: number) {
    setPage(newPage);
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(newPage));
    router.push(`/search?${params.toString()}`);
    void executeSearch(query || initialQuery, {
      page: newPage,
      departmentId,
      documentType,
      academicYear,
      course,
      semester,
      tag,
    });
  }

  function clearFilters() {
    setDepartmentId('');
    setDocumentType('');
    setAcademicYear('');
    setCourse('');
    setSemester('');
    setTag('');
    setShowAdvanced(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Search</h1>
        <p className="mt-1 text-sm text-slate-500">
          Find the authoritative source — even when you only remember the meaning. Or{' '}
          <Link href="/ask" className="font-medium text-[#1d4ed8] hover:underline">
            Ask Institution
          </Link>{' '}
          for a grounded answer.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4" role="search" aria-label="Document search">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20 16.5 16.5" />
                </svg>
              </span>
              <input
                type="search"
                placeholder="Search anything in your institution…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search query"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8]"
              />
            </div>
            <Button type="submit" size="lg" className="h-11 px-6 rounded-xl hidden sm:inline-flex">
              Search
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              aria-label="Document type filter"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            >
              <option value="">All types</option>
              <option value="NOTICE">Notice</option>
              <option value="CIRCULAR">Circular</option>
              <option value="POLICY">Policy</option>
              <option value="FORM">Form</option>
              <option value="SCHEDULE">Schedule</option>
              <option value="REPORT">Report</option>
              <option value="OTHER">Other</option>
            </select>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              aria-controls="advanced-filters"
            >
              {showAdvanced ? 'Hide filters' : 'More filters'}
            </Button>

            {(departmentId || documentType || academicYear || course || semester || tag) && (
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Clear
              </Button>
            )}
            <span className="ml-auto hidden text-xs text-slate-400 sm:block">Hybrid lexical + semantic search</span>
          </div>

          {showAdvanced && (
            <div id="advanced-filters" className="grid gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100 sm:grid-cols-4">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
                Academic year
                <input
                  type="text"
                  placeholder="2023-2024"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
                Course
                <input
                  type="text"
                  placeholder="BTECH"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
                Semester
                <input
                  type="number"
                  min={1}
                  max={12}
                  placeholder="3"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
                Tag
                <input
                  type="text"
                  placeholder="examination"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </label>
            </div>
          )}

          <Button type="submit" className="w-full sm:hidden">
            Search
          </Button>
        </form>
      </Card>

      {state.phase === 'idle' && (
        <Card className="border-dashed bg-slate-50/50">
          <p className="text-sm font-medium text-slate-700">Try asking:</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-500">
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> When is exam form submission?
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> Find the hostel fee notice
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-300" /> notice about late fee for forms
            </li>
          </ul>
        </Card>
      )}

      {state.phase === 'loading' && <ListSkeleton count={3} />}

      {state.phase === 'error' && (
        <Card role="alert" className="border-red-200 bg-red-50">
          <p className="text-sm font-medium text-red-700">{state.message}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() =>
              void executeSearch(query || initialQuery, {
                page,
                departmentId,
                documentType,
                academicYear,
                course,
                semester,
                tag,
              })
            }
          >
            Retry
          </Button>
        </Card>
      )}

      {state.phase === 'empty' && (
        <Card>
          <h2 className="text-sm font-semibold text-slate-900">We couldn&apos;t find an official document matching that search.</h2>
          <p className="mt-1 text-sm text-slate-500">Suggestions:</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-500 space-y-1">
            <li>Try fewer words.</li>
            <li>Remove date terms.</li>
            <li>Search by department.</li>
            <li>Try a broader phrase.</li>
          </ul>
          <p className="mt-3 text-xs text-slate-400">Query: “{state.query}”</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={async () => {
              const session = getSession();
              if (!session) return;
              try {
                await apiEnvelopeRequest('/search/unresolved', {
                  method: 'POST',
                  token: session.accessToken,
                  institutionId: session.institutionId,
                  body: { query: state.query, context: {} },
                });
                alert('Saved as unresolved for admin review.');
              } catch {
                alert('Failed to save unresolved query.');
              }
            }}
          >
            Save as unresolved for admin review
          </Button>
        </Card>
      )}

      {state.phase === 'success' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {state.meta.total} results · {state.meta.latency_ms} ms
            </span>
            <span className="flex items-center gap-2">
              {state.facets.departments.length > 0 && <span>Depts: {state.facets.departments.length}</span>}
              {state.facets.document_types && state.facets.document_types.length > 0 && (
                <span>Types: {state.facets.document_types.map((t) => `${t.type}(${t.count})`).join(', ')}</span>
              )}
            </span>
          </div>

          <div className="grid gap-3">
            {state.results.map((result) => (
              <article key={result.document_id} className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 hover:shadow-soft transition-all">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-[15px] font-semibold leading-snug text-slate-900 group-hover:text-[#1d4ed8]">
                    <Link href={`/documents/${result.document_id}`}>{result.title}</Link>
                  </h2>
                  <Badge tone={result.is_current ? 'success' : 'neutral'} className="shrink-0">
                    {result.is_current ? 'Current' : 'Not current'}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {result.published_at ? new Date(result.published_at).toLocaleDateString() : 'Unpublished'} · Score {result.score.toFixed(3)}
                  {result.match_reasons.length > 0 && ` · ${result.match_reasons.join(', ')}`}
                </p>
                {result.summary && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{result.summary}</p>}
                <div className="mt-3 flex gap-2">
                  <Link
                    href={`/documents/${result.document_id}`}
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(`${window.location.origin}/documents/${result.document_id}`);
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    Share
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
            <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => handlePageChange(page - 1)}>
              Previous
            </Button>
            <span className="text-sm text-slate-600">Page {page}</span>
            <Button variant="secondary" size="sm" disabled={state.results.length < 20} onClick={() => handlePageChange(page + 1)}>
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <ListSkeleton count={3} />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
