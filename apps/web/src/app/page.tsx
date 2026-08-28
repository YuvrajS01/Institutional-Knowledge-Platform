'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

export default function HomePage() {
  const router = useRouter();
  const [q, setQ] = useState('');

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#0f172a] p-8 sm:p-10 text-white shadow-soft">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Institutional Knowledge Platform</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl leading-tight">
            Remember only the meaning —<br />
            find the <span className="text-blue-200">authoritative source</span> in seconds.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-blue-100/90">
            Google-like discovery, Notion-like clarity, enterprise-grade governance. Search notices, deadlines, policies and circulars across your institution.
          </p>

          <form onSubmit={onSubmit} className="mt-6 flex gap-2" role="search" aria-label="Global search">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20 16.5 16.5" />
                </svg>
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search anything in your institution…"
                aria-label="Search query"
                className="h-12 w-full rounded-xl border-0 bg-white pl-11 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 shadow-lg focus:outline-none focus:ring-2 focus:ring-white/40"
              />
            </div>
            <Button size="lg" className="h-12 rounded-xl bg-white text-[#1d4ed8] hover:bg-blue-50 shadow-lg font-semibold">
              Search
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-blue-200">Try asking:</span>
            {['When is exam form submission?', 'Find the hostel fee notice', 'late fee circular'].map((s) => (
              <button
                key={s}
                onClick={() => router.push(`/search?q=${encodeURIComponent(s)}`)}
                className="rounded-full bg-white/15 px-3 py-1.5 font-medium text-white backdrop-blur hover:bg-white/25 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/search" className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-[#1d4ed8]/20 hover:shadow-soft transition-all">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#1d4ed8] group-hover:bg-[#1d4ed8] group-hover:text-white transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20 16.5 16.5" />
            </svg>
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">Search documents</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Keyword or natural language — find the current, published source.</p>
        </Link>
        <Link href="/ask" className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-violet-200 hover:shadow-soft transition-all">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <path d="M12 3 13.5 8.5 19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />
            </svg>
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">Ask Institution</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Source-grounded answers with citations. No hallucinations.</p>
        </Link>
        <Link href="/dates" className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-200 hover:shadow-soft transition-all">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">Important dates</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Deadlines, exams and events extracted from documents.</p>
        </Link>
      </div>

      {/* Info sections */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">How it works</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Search-first</span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3 text-xs leading-relaxed">
            <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
              <p className="font-semibold text-slate-900">1. Upload</p>
              <p className="mt-1 text-slate-500">Admin uploads official PDF. System extracts text, OCR and metadata.</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
              <p className="font-semibold text-slate-900">2. Index</p>
              <p className="mt-1 text-slate-500">Hybrid lexical + semantic indexing with reranking. Current version wins.</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
              <p className="font-semibold text-slate-900">3. Discover</p>
              <p className="mt-1 text-slate-500">Find it with vague memory, open the authoritative source, act.</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2 text-xs">
            <Link href="/search" className="font-medium text-[#1d4ed8] hover:underline">
              Go to search →
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/ask" className="font-medium text-[#1d4ed8] hover:underline">
              Ask a question →
            </Link>
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-slate-900">Quick links</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/bookmarks" className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="text-slate-700">Saved documents</span>
                <span className="text-slate-400">→</span>
              </Link>
            </li>
            <li>
              <Link href="/notifications" className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="text-slate-700">Notifications</span>
                <span className="text-slate-400">→</span>
              </Link>
            </li>
            <li>
              <Link href="/admin" className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="text-slate-700">Admin dashboard</span>
                <span className="text-slate-400">→</span>
              </Link>
            </li>
            <li>
              <a href="https://github.com/YuvrajS01/Institutional-Knowledge-Platform" target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-slate-50">
                <span className="text-slate-700">Documentation</span>
                <span className="text-slate-400">↗</span>
              </a>
            </li>
          </ul>
          <p className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs leading-relaxed text-amber-800">
            <span className="font-semibold">Working title.</span> Commercial brand is deferred until MVP validation.
          </p>
        </Card>
      </div>
    </div>
  );
}
