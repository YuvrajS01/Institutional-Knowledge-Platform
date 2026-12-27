'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { DateList } from '../components/documents/date-list';
import { DocumentList, DocumentRow, PAPER } from '../components/documents/sheet';
import { Button } from '../components/ui/button';
import { ErrorMessage, LoadingRows } from '../components/ui/feedback';
import { Icon } from '../components/ui/icons';
import { authed } from '../lib/api';
import { formatDate, toIsoDay, TYPE_LABELS } from '../lib/format';
import type { DocumentListItem, ImportantDate, Notification } from '../lib/types';
import { useResource } from '../lib/use-resource';

const EXAMPLES = ['When is the exam form due?', 'Hostel fee notice', 'Late fee for forms'];

/** How many of the newest documents are pinned to the board; the rest are listed below it. */
const PINNED = 4;

export default function HomePage() {
  const router = useRouter();
  const recent = useResource('recent', () =>
    authed<DocumentListItem[]>('/documents?status=PUBLISHED&sort=recent&limit=9'),
  );
  const dates = useResource('dates', () =>
    authed<ImportantDate[]>(`/dates?from=${toIsoDay(new Date())}&limit=5`),
  );
  const unread = useResource('unread', () =>
    authed<Notification[]>('/notifications?unreadOnly=true&limit=3'),
  );

  const pinned = recent.data?.slice(0, PINNED) ?? [];
  const older = recent.data?.slice(PINNED) ?? [];

  return (
    <>
      <section className="on-baize bg-baize text-white">
        <div className="max-w-5xl px-4 pt-10 sm:px-6 lg:px-8 lg:pt-14">
          <h1 className="type-sign text-2xl sm:text-3xl">What are you looking for?</h1>
          <form
            role="search"
            className="mt-5 flex max-w-3xl flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
              if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
            }}
          >
            <label className="flex min-h-14 flex-1 items-center gap-3 rounded bg-white px-4 text-ink">
              <Icon name="search" className="h-6 w-6 text-baize" />
              <span className="sr-only">Search documents</span>
              <input
                name="q"
                type="search"
                required
                maxLength={200}
                placeholder="Describe it in your own words"
                className="w-full bg-transparent text-lg outline-none placeholder:text-ink-soft"
              />
            </label>
            <Button
              type="submit"
              className="min-h-14 !bg-paper-notice px-7 text-lg !text-ink hover:!bg-white"
            >
              Search
            </Button>
          </form>
          <ul aria-label="Example searches" className="mt-3 flex flex-wrap gap-x-5 text-baize-pale">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <Link
                  href={`/search?q=${encodeURIComponent(example)}`}
                  className="inline-flex min-h-11 items-center underline decoration-baize-pale/40 underline-offset-4 hover:text-white"
                >
                  {example}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {pinned.length > 0 && (
          <div className="max-w-5xl px-4 pt-8 sm:px-6 lg:px-8">
            <h2 className="mb-3 text-lg font-medium">New on the board</h2>
            <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pt-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
              {pinned.map((document) => (
                <li key={document.id} className="w-44 shrink-0 sm:w-auto">
                  <Link
                    href={`/documents/${document.id}`}
                    style={{ '--fold': '22px' } as React.CSSProperties}
                    className={`sheet flex h-52 flex-col p-4 text-ink transition-transform hover:-translate-y-1 ${PAPER[document.document_type]}`}
                  >
                    <span className="text-sm">{TYPE_LABELS[document.document_type]}</span>
                    <span className="type-title mt-1 line-clamp-4 text-lg">{document.title}</span>
                    <span className="mt-auto text-sm">
                      {document.department && (
                        <span className="line-clamp-1">{document.department.name}</span>
                      )}
                      {formatDate(document.published_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="h-8" />
      </section>

      <div className="grid max-w-5xl gap-x-12 gap-y-10 px-4 pt-8 sm:px-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:px-8">
        <section aria-labelledby="recent" className="order-2 lg:order-1">
          <SectionHead
            id="recent"
            title="Earlier documents"
            href="/documents"
            link="All documents"
          />
          {recent.error ? (
            <ErrorMessage message={recent.error} onRetry={() => void recent.reload()} />
          ) : !recent.data ? (
            <LoadingRows />
          ) : older.length > 0 ? (
            <DocumentList label="Earlier documents">
              {older.map((document) => (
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
          ) : (
            <p className="border-y border-line py-4 text-ink-soft">
              {pinned.length > 0
                ? 'Everything published so far is on the board above.'
                : 'Nothing has been published yet. New documents will appear here.'}
            </p>
          )}
        </section>

        <div className="order-1 space-y-10 lg:order-2">
          {unread.data && unread.data.length > 0 && (
            <section aria-labelledby="for-you">
              <SectionHead
                id="for-you"
                title="For you"
                href="/notifications"
                link="All notifications"
              />
              <ul className="divide-y divide-line border-y border-line">
                {unread.data.map((item) => (
                  <li key={item.id} className="py-3">
                    <Link
                      href={
                        item.entity_type === 'document' && item.entity_id
                          ? `/documents/${item.entity_id}`
                          : '/notifications'
                      }
                      className="font-medium hover:text-baize hover:underline"
                    >
                      {item.title}
                    </Link>
                    <p className="text-sm text-ink-soft">{item.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="coming-up">
            <SectionHead id="coming-up" title="Coming up" href="/dates" link="All dates" />
            {dates.error ? (
              <ErrorMessage message={dates.error} onRetry={() => void dates.reload()} />
            ) : !dates.data ? (
              <LoadingRows count={3} />
            ) : dates.data.length === 0 ? (
              <p className="border-y border-line py-4 text-ink-soft">
                No upcoming dates in published documents.
              </p>
            ) : (
              <DateList
                label="Upcoming dates"
                entries={dates.data.map((item, index) => ({
                  key: `${item.id}-${index}`,
                  date: item.date,
                  label: item.label ?? item.source_document_title,
                  source: item.label
                    ? { id: item.source_document_id, title: item.source_document_title }
                    : { id: item.source_document_id, title: 'Open the document' },
                }))}
              />
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function SectionHead({
  id,
  title,
  href,
  link,
}: {
  id: string;
  title: string;
  href: string;
  link: string;
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 id={id} className="type-sign text-xl">
        {title}
      </h2>
      <Link href={href} className="link text-sm">
        {link}
      </Link>
    </div>
  );
}
