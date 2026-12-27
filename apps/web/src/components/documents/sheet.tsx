import type { DocumentStatus, DocumentType } from '@ikp/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  formatDate,
  formatDayNumber,
  formatMonthShort,
  STATUS_LABELS,
  TYPE_LABELS,
} from '../../lib/format';

export const PAPER: Record<DocumentType, string> = {
  NOTICE: 'bg-paper-notice',
  CIRCULAR: 'bg-paper-circular',
  POLICY: 'bg-paper-policy',
  FORM: 'bg-paper-form',
  SCHEDULE: 'bg-paper-schedule',
  REPORT: 'bg-paper-report',
  OTHER: 'bg-paper-other',
};

export const isVoid = (status: DocumentStatus) => status === 'SUPERSEDED' || status === 'ARCHIVED';

/** The small dated sheet that stands for a document in any list. */
export function SheetMark({
  type,
  date,
  status = 'PUBLISHED',
}: {
  type: DocumentType;
  date: string | null;
  status?: DocumentStatus;
}) {
  const replaced = isVoid(status);
  return (
    <span
      aria-hidden
      className={`sheet flex h-[4.25rem] w-14 shrink-0 flex-col items-start justify-end px-2 pb-1.5 ${replaced ? 'sheet-void bg-paper-void text-ink-soft' : PAPER[type]}`}
    >
      {date ? (
        <>
          <span className="text-xl font-semibold leading-none">{formatDayNumber(date)}</span>
          <span className="text-sm leading-tight">{formatMonthShort(date)}</span>
        </>
      ) : (
        <span className="text-sm leading-tight">No date</span>
      )}
    </span>
  );
}

const STATUS_STYLE: Record<DocumentStatus, string> = {
  DRAFT: 'border border-dashed border-line-strong text-ink-soft',
  IN_REVIEW: 'border border-ink text-ink',
  APPROVED: 'border border-baize text-baize',
  PUBLISHED: 'bg-baize text-white',
  SUPERSEDED: 'bg-stamp-tint text-stamp',
  ARCHIVED: 'bg-line text-ink-soft',
};

export function StatusTag({ status }: { status: DocumentStatus }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-sm font-medium ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export interface DocumentRowProps {
  href: string;
  title: string;
  type: DocumentType;
  status?: DocumentStatus;
  date: string | null;
  department?: string | null;
  showStatus?: boolean;
  children?: ReactNode;
  action?: ReactNode;
}

export function DocumentRow({
  href,
  title,
  type,
  status = 'PUBLISHED',
  date,
  department,
  showStatus = false,
  children,
  action,
}: DocumentRowProps) {
  const details = [
    TYPE_LABELS[type],
    department ? `from ${department}` : '',
    date ? `published ${formatDate(date)}` : 'not published yet',
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
      <SheetMark type={type} date={date} status={status} />
      <div className="min-w-0 flex-1 basis-52">
        <h3 className="type-title text-lg">
          <Link href={href} className="hover:text-baize hover:underline">
            {title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-ink-soft">{details.join(', ')}</p>
        {(showStatus || isVoid(status)) && (
          <p className="mt-1.5">
            <StatusTag status={status} />
          </p>
        )}
        {children}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </li>
  );
}

export function DocumentList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-line border-y border-line">
      {children}
    </ul>
  );
}
