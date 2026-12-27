import type { DocumentStatus, DocumentType, Role } from '@ikp/shared';

export const TYPE_LABELS: Record<DocumentType, string> = {
  NOTICE: 'Notice',
  CIRCULAR: 'Circular',
  POLICY: 'Policy',
  FORM: 'Form',
  SCHEDULE: 'Schedule',
  REPORT: 'Report',
  OTHER: 'Other',
};

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
  SUPERSEDED: 'Replaced',
  ARCHIVED: 'Archived',
};

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: 'Student',
  FACULTY: 'Faculty',
  DEPARTMENT_ADMIN: 'Department admin',
  APPROVER: 'Approver',
  INSTITUTION_ADMIN: 'Institution admin',
  PLATFORM_ADMIN: 'Platform admin',
};

/** Calendar dates are read as local days, so "2026-08-18" never shows as the 17th. */
export function parseDate(value: string): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function format(value: string | null | undefined, options: Intl.DateTimeFormatOptions): string {
  const date = value ? parseDate(value) : null;
  return date ? new Intl.DateTimeFormat('en-GB', options).format(date) : '';
}

export const formatDate = (value: string | null | undefined) =>
  format(value, { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (value: string | null | undefined) =>
  format(value, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const formatWeekday = (value: string) => format(value, { weekday: 'long' });
export const formatDayNumber = (value: string) => format(value, { day: 'numeric' });
export const formatMonthShort = (value: string) => format(value, { month: 'short' });
export const formatMonthYear = (value: string) => format(value, { month: 'long', year: 'numeric' });

export function toIsoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole calendar days from today; negative when past. */
export function daysUntil(value: string, now: Date = new Date()): number | null {
  const date = parseDate(value);
  if (!date) return null;
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(date) - day(now)) / 86_400_000);
}

export function describeDaysUntil(days: number | null): string {
  if (days === null) return '';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function describeFile(file: {
  mime_type: string;
  size_bytes: number;
  page_count: number | null;
}): string {
  const kind = file.mime_type.startsWith('image/')
    ? 'Image'
    : file.mime_type === 'application/pdf'
      ? 'PDF'
      : file.mime_type === 'text/plain'
        ? 'Text'
        : 'Word';
  const size =
    file.size_bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(file.size_bytes / 1024))} KB`
      : `${(file.size_bytes / 1024 / 1024).toFixed(1)} MB`;
  const pages = file.page_count
    ? `, ${file.page_count} page${file.page_count === 1 ? '' : 's'}`
    : '';
  return `${kind}, ${size}${pages}`;
}
