'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '../../components/ui/button';
import { apiRequest } from '../../lib/api';
import { clearSession, getSession } from '../../lib/auth';

const NAV_ITEMS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/documents', label: 'Documents' },
  { href: '/admin/documents/upload', label: 'Upload' },
  { href: '/admin/documents/review-queue', label: 'Review queue' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [userName, setUserName] = useState('');

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    apiRequest<{ name: string }>('/auth/me', { token: session.accessToken })
      .then((me) => setUserName(me.name))
      .catch(() => {
        /* handled by the page-level error state */
      });
  }, [router]);

  function signOut() {
    clearSession();
    router.push('/login');
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin</h1>
          <p className="mt-1 text-sm text-slate-500">Signed in as {userName || '…'} · Manage institution content</p>
        </div>
        <Button variant="secondary" size="sm" onClick={signOut}>
          Sign out
        </Button>
      </div>

      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1" aria-label="Admin sections">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${pathname === item.href ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {children}
    </div>
  );
}
