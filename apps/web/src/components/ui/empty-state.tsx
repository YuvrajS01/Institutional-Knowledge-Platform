import * as React from 'react';
import Link from 'next/link';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
      {icon && <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm border border-slate-200 text-slate-400">{icon}</div>}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && (
        <div className="mt-6">
          {action.href ? (
            <Link
              href={action.href}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1d4ed8] px-4 text-sm font-medium text-white hover:bg-[#1e40af]"
            >
              {action.label}
            </Link>
          ) : (
            <button
              onClick={action.onClick}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1d4ed8] px-4 text-sm font-medium text-white hover:bg-[#1e40af]"
            >
              {action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
