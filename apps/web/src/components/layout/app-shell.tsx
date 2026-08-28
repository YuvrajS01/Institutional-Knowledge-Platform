'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { getSession, clearSession } from '../../lib/auth';

const NAV = [
  { href: '/', label: 'Home', icon: HomeIcon },
  { href: '/search', label: 'Search', icon: SearchIcon },
  { href: '/ask', label: 'Ask', icon: SparkIcon },
  { href: '/dates', label: 'Dates', icon: CalendarIcon },
  { href: '/bookmarks', label: 'Saved', icon: BookmarkIcon },
];

const ADMIN_NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/documents', label: 'Documents' },
  { href: '/admin/documents/upload', label: 'Upload' },
  { href: '/admin/documents/review-queue', label: 'Review' },
];

function HomeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-5H9v5H4a1 1 0 0 1-1-1V9.5Z" />
    </svg>
  );
}
function SearchIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20 16.5 16.5" />
    </svg>
  );
}
function SparkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <path d="M12 3 13.5 8.5 19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />
      <path d="M19 14 19.7 15.8 21.5 16.5 19.7 17.2 19 19l-.7-1.8L16.5 16.5 18.3 15.8 19 14Z" />
      <path d="M5 14 5.7 15.8 7.5 16.5 5.7 17.2 5 19l-.7-1.8L2.5 16.5 4.3 15.8 5 14Z" />
    </svg>
  );
}
function CalendarIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}
function BookmarkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-3-6 3V4Z" />
    </svg>
  );
}
function BellIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} {...props}>
      <path d="M6 9a6 6 0 0 1 12 0c0 7-6 9-6 9s-6-2-6-9" />
      <path d="M10.5 19a1.5 1.5 0 0 0 3 0" />
    </svg>
  );
}

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [isAuthed, setIsAuthed] = useState(false);

  useEffect(() => {
    setIsAuthed(!!getSession());
  }, [pathname]);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const isAdmin = pathname.startsWith('/admin');

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto flex h-[64px] max-w-[1280px] items-center gap-4 px-4 sm:px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1d4ed8] text-white font-bold text-sm">IK</span>
          <span className="hidden text-sm font-semibold tracking-tight text-slate-900 sm:block">Knowledge Platform</span>
        </Link>

        {/* Desktop search */}
        <form onSubmit={onSearch} className="hidden flex-1 items-center md:flex max-w-[560px] ml-6">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search anything in your institution…"
              className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8]"
              aria-label="Global search"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {isAuthed ? (
            <>
              <Link
                href="/notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <BellIcon className="h-5 w-5" />
              </Link>
              <Link
                href="/bookmarks"
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-full px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                <BookmarkIcon className="h-4 w-4 mr-1.5" /> Saved
              </Link>
              <Link
                href="/admin"
                className={`hidden sm:inline-flex h-9 items-center justify-center rounded-full px-3 text-sm font-medium ${isAdmin ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                Admin
              </Link>
              <button
                onClick={() => {
                  clearSession();
                  router.push('/login');
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white"
                aria-label="Profile — sign out"
                title="Sign out"
              >
                {(getSession()?.institutionId ?? 'U').slice(0, 1).toUpperCase()}
              </button>
            </>
          ) : (
            <Link href="/login" className="inline-flex h-9 items-center justify-center rounded-full bg-[#1d4ed8] px-5 text-sm font-medium text-white hover:bg-[#1e40af]">
              Sign in
            </Link>
          )}
        </div>
      </div>

      {/* Mobile search */}
      <form onSubmit={onSearch} className="flex items-center gap-2 border-t border-slate-100 px-4 py-2 md:hidden bg-white">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search anything…"
            className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            aria-label="Global search mobile"
          />
        </div>
        <button type="submit" className="rounded-full bg-slate-900 px-4 h-9 text-sm font-medium text-white">Search</button>
      </form>
    </header>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));

  // Don't show sidebar on login page
  if (pathname === '/login') return null;

  return (
    <aside className="hidden w-[240px] shrink-0 border-r border-slate-200 bg-white lg:block">
      <div className="sticky top-[64px] flex h-[calc(100vh-64px)] flex-col overflow-y-auto p-4">
        <nav className="flex flex-col gap-1" aria-label="Primary">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive(item.href) ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="my-4 border-t border-slate-200" />

        <div>
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Admin</p>
          <nav className="flex flex-col gap-1">
            {ADMIN_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-2 text-sm ${isActive(item.href) ? 'bg-blue-50 text-[#1d4ed8] font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-auto rounded-xl bg-slate-50 p-4 border border-slate-200">
          <p className="text-xs font-semibold text-slate-900">Need help?</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Ask Institution gives source-grounded answers. Every fact cites its document.</p>
          <Link href="/ask" className="mt-3 inline-flex text-xs font-medium text-[#1d4ed8] hover:underline">
            Try Ask →
          </Link>
        </div>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  if (pathname === '/login') return null;
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[64px] items-center justify-around border-t border-slate-200 bg-white px-2 pb-safe lg:hidden" aria-label="Mobile navigation">
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`flex flex-col items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${isActive(item.href) ? 'text-[#1d4ed8]' : 'text-slate-500'}`}
        >
          <item.icon className={`h-5 w-5 ${isActive(item.href) ? 'text-[#1d4ed8]' : 'text-slate-400'}`} />
          {item.label}
        </Link>
      ))}
      <Link href="/notifications" className={`flex flex-col items-center gap-1 px-3 py-1.5 text-xs ${pathname === '/notifications' ? 'text-[#1d4ed8]' : 'text-slate-500'}`}>
        <BellIcon className="h-5 w-5" />
        Alerts
      </Link>
    </nav>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === '/login';
  return (
    <div className="min-h-screen bg-[#fafafa]">
      <Header />
      <div className="mx-auto flex max-w-[1280px]">
        {!isLogin && <Sidebar />}
        <main className={`min-h-[calc(100vh-64px)] flex-1 pb-[72px] lg:pb-0 ${isLogin ? 'flex items-center justify-center p-6' : 'px-4 py-6 sm:px-6 sm:py-8'}`}>
          <div className={isLogin ? 'w-full max-w-md' : 'mx-auto w-full max-w-[960px]'}>{children}</div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
