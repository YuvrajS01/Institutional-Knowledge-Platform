'use client';

import Link from 'next/link';

import { ErrorMessage, LoadingRows, PageHeader } from '../../../components/ui/feedback';
import { authed } from '../../../lib/api';
import { formatDate, plural } from '../../../lib/format';
import { useResource } from '../../../lib/use-resource';

interface QueryCount {
  query: string;
  count: number;
  last_searched_at?: string;
}

export default function SearchGapsPage() {
  const searches = useResource('searches', async () => {
    const [unanswered, popular] = await Promise.all([
      authed<QueryCount[]>('/admin/analytics/unresolved-searches?limit=25'),
      authed<QueryCount[]>('/admin/analytics/searches?limit=25'),
    ]);
    return { unanswered, popular };
  });

  return (
    <>
      <PageHeader title="Search gaps">
        What people look for, and what they can’t find. A repeated search with no results usually
        means a document is missing.
      </PageHeader>
      {searches.error ? (
        <ErrorMessage message={searches.error} onRetry={() => void searches.reload()} />
      ) : !searches.data ? (
        <LoadingRows />
      ) : (
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
          <QueryList
            title="Found nothing"
            empty="Every search so far has returned something."
            items={searches.data.unanswered}
          />
          <QueryList
            title="Most searched"
            empty="Nobody has searched yet."
            items={searches.data.popular}
          />
        </div>
      )}
    </>
  );
}

function QueryList({ title, empty, items }: { title: string; empty: string; items: QueryCount[] }) {
  return (
    <section>
      <h2 className="type-sign mb-3 text-xl">{title}</h2>
      {items.length === 0 ? (
        <p className="border-y border-line py-4 text-ink-soft">{empty}</p>
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.query} className="flex items-baseline justify-between gap-4 py-3">
              <span className="min-w-0 break-words">
                <Link href={`/search?q=${encodeURIComponent(item.query)}`} className="link">
                  {item.query}
                </Link>
                {item.last_searched_at && (
                  <span className="block text-sm text-ink-soft">
                    Last searched {formatDate(item.last_searched_at)}
                  </span>
                )}
              </span>
              <span className="shrink-0">{plural(item.count, 'time')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
