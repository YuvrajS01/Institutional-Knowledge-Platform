'use client';

import type { Capability } from '@ikp/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { authedEnvelope } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { PRODUCT_NAME } from '../../lib/brand';
import { ROLE_LABELS } from '../../lib/format';
import { Icon, type IconName } from '../ui/icons';

const NAV: { href: string; label: string; icon: IconName; mobile?: boolean }[] = [
  { href: '/', label: 'Home', icon: 'home', mobile: true },
  { href: '/search', label: 'Search', icon: 'search', mobile: true },
  { href: '/ask', label: 'Ask', icon: 'ask', mobile: true },
  { href: '/documents', label: 'Documents', icon: 'library' },
  { href: '/dates', label: 'Dates', icon: 'dates', mobile: true },
  { href: '/bookmarks', label: 'Saved', icon: 'saved', mobile: true },
];

const ADMIN_NAV: { href: string; label: string; capability: Capability }[] = [
  { href: '/admin', label: 'Overview', capability: 'document.create' },
  { href: '/admin/documents', label: 'Manage documents', capability: 'document.create' },
  { href: '/admin/documents/review-queue', label: 'Review queue', capability: 'document.approve' },
  { href: '/admin/searches', label: 'Search gaps', capability: 'analytics.read' },
  { href: '/admin/audit', label: 'Activity log', capability: 'audit.read' },
  { href: '/admin/people', label: 'People', capability: 'users.manage' },
  { href: '/admin/settings', label: 'Settings', capability: 'departments.manage' },
];

function activeHref(pathname: string, hrefs: string[]): string | undefined {
  return hrefs
    .filter((href) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];
}

function useUnreadCount(pathname: string, signedIn: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const load = () =>
      authedEnvelope<unknown, { unread_count: number }>('/notifications?limit=1')
        .then(({ meta }) => active && setCount(meta?.unread_count ?? 0))
        .catch(() => {});
    void load();
    window.addEventListener('notifications:changed', load);
    return () => {
      active = false;
      window.removeEventListener('notifications:changed', load);
    };
  }, [pathname, signedIn]);
  return count;
}

function HeaderSearch() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="hidden max-w-xl flex-1 md:block"
      onSubmit={(event) => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
        if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
      }}
    >
      <label className="flex min-h-11 items-center gap-2 rounded bg-baize-deep px-3 text-baize-pale focus-within:bg-white focus-within:text-ink">
        <Icon name="search" />
        <span className="sr-only">Search documents</span>
        <input
          name="q"
          type="search"
          maxLength={200}
          placeholder="Search notices, circulars, forms"
          className="w-full bg-transparent outline-none placeholder:text-current"
        />
      </label>
    </form>
  );
}

function AccountMenu({ adminLinks }: { adminLinks: typeof ADMIN_NAV }) {
  const { me, membership, signOut } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="account-panel"
        aria-label="Your account"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded hover:bg-baize-deep"
      >
        <Icon name="user" />
      </button>
      {open && (
        <div
          id="account-panel"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded border border-line-strong bg-white p-2 text-ink"
        >
          <div className="px-3 py-2">
            <p className="font-medium">{me?.name ?? 'Signed in'}</p>
            {membership && <p className="text-sm text-ink-soft">{ROLE_LABELS[membership.role]}</p>}
          </div>
          <nav aria-label="More pages" className="border-t border-line pt-1 lg:hidden">
            <PanelLink href="/documents">Documents</PanelLink>
            {adminLinks.map((item) => (
              <PanelLink key={item.href} href={item.href}>
                {item.href === '/admin' ? 'Admin overview' : item.label}
              </PanelLink>
            ))}
          </nav>
          <div className="border-t border-line pt-1">
            <PanelLink href="/account">Your account</PanelLink>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="mt-1 flex min-h-11 w-full items-center rounded border-t border-line px-3 text-left hover:bg-page"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-11 items-center rounded px-3 hover:bg-page">
      {children}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, me, membership, can } = useAuth();
  const mustChangePassword = Boolean(me?.must_change_password) && pathname !== '/account';
  useEffect(() => {
    if (mustChangePassword) router.replace('/account');
  }, [mustChangePassword, router]);
  const unread = useUnreadCount(pathname, status === 'signed-in' && pathname !== '/login');

  if (pathname === '/login') return <>{children}</>;
  if (status !== 'signed-in' || mustChangePassword) {
    return (
      <p role="status" className="p-8 text-ink-soft">
        Loading
      </p>
    );
  }

  const adminLinks = ADMIN_NAV.filter((item) => can(item.capability));
  const current = activeHref(
    pathname,
    [...NAV, ...ADMIN_NAV].map((item) => item.href),
  );

  return (
    <div className="min-h-screen">
      <a
        href="#content"
        className="sr-only z-50 rounded bg-white px-4 py-3 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <header className="on-baize sticky top-0 z-40 bg-baize text-white">
        <div className="flex h-16 items-center gap-4 px-4 lg:px-6">
          <Link href="/" className="type-sign min-w-0 truncate text-lg lg:w-52 lg:shrink-0">
            {membership?.institution_name ?? PRODUCT_NAME}
          </Link>
          {pathname !== '/' && pathname !== '/search' && <HeaderSearch />}
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/notifications"
              aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              className="relative flex h-11 w-11 items-center justify-center rounded hover:bg-baize-deep"
            >
              <Icon name="bell" />
              {unread > 0 && (
                <span
                  aria-hidden
                  className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-paper-notice px-1 text-center text-sm font-semibold leading-5 text-ink"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
            <AccountMenu adminLinks={adminLinks} />
          </div>
        </div>
      </header>

      <div className="lg:flex">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto px-3 py-6">
            <nav aria-label="Main">
              <ul>
                {NAV.map((item) => (
                  <li key={item.href}>
                    <SideLink href={item.href} current={current === item.href}>
                      <Icon name={item.icon} />
                      {item.label}
                    </SideLink>
                  </li>
                ))}
              </ul>
            </nav>
            {adminLinks.length > 0 && (
              <nav aria-labelledby="admin-nav" className="mt-6 border-t border-line pt-5">
                <h2 id="admin-nav" className="px-3 pb-1 text-sm text-ink-soft">
                  Admin
                </h2>
                <ul>
                  {adminLinks.map((item) => (
                    <li key={item.href}>
                      <SideLink href={item.href} current={current === item.href}>
                        {item.label}
                      </SideLink>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </aside>

        <main id="content" tabIndex={-1} className="min-w-0 flex-1 pb-28 outline-none lg:pb-16">
          {pathname === '/' ? (
            children
          ) : (
            <div className="max-w-5xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">{children}</div>
          )}
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="flex">
          {NAV.filter((item) => item.mobile).map((item) => (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={current === item.href ? 'page' : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-0.5 border-t-4 text-sm ${current === item.href ? 'border-baize font-semibold text-baize' : 'border-transparent text-ink-soft'}`}
              >
                <Icon name={item.icon} />
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function SideLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`flex min-h-11 items-center gap-3 rounded px-3 ${current ? 'bg-baize-tint font-semibold text-baize' : 'hover:bg-white'}`}
    >
      {children}
    </Link>
  );
}
