'use client';

import { useState } from 'react';

import { DateList, type DateEntry } from '../../components/documents/date-list';
import {
  EmptyState,
  ErrorMessage,
  LoadingRows,
  PageHeader,
  Pager,
} from '../../components/ui/feedback';
import { SelectField, TextField } from '../../components/ui/field';
import { authedEnvelope } from '../../lib/api';
import { formatMonthYear, toIsoDay } from '../../lib/format';
import type { ImportantDate } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

const PAGE_SIZE = 50;

type Range = 'upcoming' | 'week' | 'month' | 'custom';

function rangeBounds(range: Range, from: string, to: string): { from: string; to: string } {
  if (range === 'custom') return { from, to };
  const today = new Date();
  const days = { upcoming: null, week: 7, month: 30 }[range];
  const end =
    days === null
      ? ''
      : toIsoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + days));
  return { from: toIsoDay(today), to: end };
}

function groupByMonth(dates: ImportantDate[]): { month: string; entries: DateEntry[] }[] {
  const groups: { month: string; entries: DateEntry[] }[] = [];
  dates.forEach((item, index) => {
    const month = formatMonthYear(item.date);
    let group = groups.at(-1);
    if (group?.month !== month) {
      group = { month, entries: [] };
      groups.push(group);
    }
    group.entries.push({
      key: `${item.id}-${index}`,
      date: item.date,
      label: item.label ?? item.source_document_title,
      context: item.context,
      source: { id: item.source_document_id, title: item.source_document_title },
    });
  });
  return groups;
}

export default function DatesPage() {
  const [range, setRange] = useState<Range>('upcoming');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const bounds = rangeBounds(range, from, to);
  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (bounds.from) query.set('from', bounds.from);
  if (bounds.to) query.set('to', bounds.to);

  const dates = useResource(query.toString(), () =>
    authedEnvelope<ImportantDate[], { total: number }>(`/dates?${query}`),
  );

  return (
    <>
      <PageHeader title="Dates">
        Deadlines, exams and events found in published documents. Check the source before you act on
        one.
      </PageHeader>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Show"
          value={range}
          onChange={(event) => {
            setRange(event.target.value as Range);
            setPage(1);
          }}
        >
          <option value="upcoming">All upcoming</option>
          <option value="week">Next 7 days</option>
          <option value="month">Next 30 days</option>
          <option value="custom">Choose dates</option>
        </SelectField>
        {range === 'custom' && (
          <>
            <TextField
              label="From"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
            <TextField
              label="To"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      {dates.error ? (
        <ErrorMessage message={dates.error} onRetry={() => void dates.reload()} />
      ) : !dates.data ? (
        <LoadingRows />
      ) : dates.data.data.length === 0 ? (
        <EmptyState title="No dates in this period">
          Choose a longer period, or check back when new documents are published.
        </EmptyState>
      ) : (
        <div aria-busy={dates.loading} className="max-w-3xl space-y-8">
          {groupByMonth(dates.data.data).map((group) => (
            <section key={group.month} aria-label={group.month}>
              <h2 className="type-sign mb-3 text-xl">{group.month}</h2>
              <DateList label={group.month} entries={group.entries} />
            </section>
          ))}
          <Pager
            page={page}
            pageCount={Math.ceil((dates.data.meta?.total ?? 0) / PAGE_SIZE)}
            onChange={setPage}
          />
        </div>
      )}
    </>
  );
}
