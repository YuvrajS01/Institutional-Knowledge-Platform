import Link from 'next/link';

import {
  daysUntil,
  describeDaysUntil,
  formatDate,
  formatDayNumber,
  formatMonthShort,
  formatWeekday,
} from '../../lib/format';

export interface DateEntry {
  key: string;
  date: string;
  label: string;
  context?: string | null;
  source?: { id: string; title: string };
}

/** Deadlines in date order. Those within three days are marked in stamp red. */
export function DateList({ entries, label }: { entries: DateEntry[]; label: string }) {
  return (
    <ol aria-label={label} className="divide-y divide-line border-y border-line">
      {entries.map((entry) => {
        const days = daysUntil(entry.date);
        const past = days !== null && days < 0;
        const soon = days !== null && days >= 0 && days <= 3;
        return (
          <li key={entry.key} className="flex gap-4 py-3.5">
            <time dateTime={entry.date} className={`w-14 shrink-0 ${past ? 'text-ink-soft' : ''}`}>
              <span className="sr-only">{formatDate(entry.date)}</span>
              <span aria-hidden className="block text-xl font-semibold leading-none">
                {formatDayNumber(entry.date)}
              </span>
              <span aria-hidden className="text-sm">
                {formatMonthShort(entry.date)}
              </span>
            </time>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{entry.label}</p>
              <p className={`text-sm ${soon ? 'font-medium text-stamp' : 'text-ink-soft'}`}>
                {describeDaysUntil(days)}, {formatWeekday(entry.date)}
              </p>
              {entry.context && (
                <p className="mt-1 max-w-prose text-sm text-ink-soft">“{entry.context}”</p>
              )}
              {entry.source && (
                <p className="mt-1 text-sm">
                  <Link href={`/documents/${entry.source.id}`} className="link">
                    {entry.source.title}
                  </Link>
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
