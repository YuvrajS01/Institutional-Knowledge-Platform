'use client';

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

const CONTROL =
  'min-h-11 w-full rounded border border-line-strong bg-white px-3 text-base placeholder:text-ink-soft disabled:bg-page disabled:text-ink-soft';

interface FieldProps {
  label: string;
  hint?: string;
  className?: string;
}

function Field({
  id,
  label,
  hint,
  className = '',
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  className,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <input
        id={id}
        className={CONTROL}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  className,
  children,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <select
        id={id}
        className={CONTROL}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
}
