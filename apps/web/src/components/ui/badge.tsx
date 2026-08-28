import * as React from 'react';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'violet';

const toneMap: Record<Tone, string> = {
  default: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  neutral: 'bg-slate-50 text-slate-600 border-slate-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
};

export function Badge({
  tone = 'default',
  className = '',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${toneMap[tone]} ${className}`}
      {...props}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone: Tone =
    normalized === 'published'
      ? 'success'
      : normalized === 'approved'
        ? 'info'
        : normalized === 'in_review' || normalized === 'in review'
          ? 'warning'
          : normalized === 'superseded'
            ? 'violet'
            : normalized === 'archived'
              ? 'neutral'
              : 'neutral';
  return <Badge tone={tone}>{status.replace('_', ' ')}</Badge>;
}
