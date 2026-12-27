import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-baize text-white hover:bg-baize-deep',
  secondary: 'border border-line-strong bg-white text-ink hover:border-baize hover:text-baize',
  quiet: 'text-baize hover:bg-baize-tint',
  danger: 'border border-stamp bg-white text-stamp hover:bg-stamp-tint',
};

function classes(variant: Variant, extra: string) {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded px-4 text-base font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${extra}`;
}

export function Button({
  variant = 'primary',
  busy = false,
  className = '',
  type = 'button',
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type={type}
      className={classes(variant, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; className?: string }) {
  return <Link className={classes(variant, className)} {...props} />;
}
