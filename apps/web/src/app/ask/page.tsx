'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { ApiError, apiEnvelopeRequest } from '../../lib/api';
import { getSession } from '../../lib/auth';

interface Citation {
  document_id: string;
  document_title: string;
  version_id: string;
  page: number | null;
}

interface AskResponse {
  answer: string;
  grounded: boolean;
  confidence: 'high' | 'medium' | 'low';
  citations: Citation[];
}

type AskState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'success'; response: AskResponse; question: string };

export default function AskPage() {
  const router = useRouter();
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<AskState>({ phase: 'idle' });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    setState({ phase: 'loading' });
    try {
      const envelope = await apiEnvelopeRequest<AskResponse>('/ai/ask', {
        method: 'POST',
        token: session.accessToken,
        institutionId: session.institutionId,
        body: { question: trimmed },
      });
      setState({ phase: 'success', response: envelope.data, question: trimmed });
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) {
        router.replace('/login');
        return;
      }
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'Ask failed.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ask Institution</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">
          Ask in natural language. Answers are source-grounded — every factual answer cites an official document. If no document is found, you&apos;ll get a safe unsupported response.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-3" aria-label="Ask institution">
          <label htmlFor="ask-question" className="text-sm font-medium text-slate-700">
            Your question
          </label>
          <div className="flex gap-2">
            <input
              id="ask-question"
              type="text"
              placeholder="When is the last date to submit the examination form?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              aria-label="Institutional question"
              required
              maxLength={500}
              className="flex-1 h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8]"
            />
            <Button type="submit" size="lg" loading={state.phase === 'loading'} className="h-11 rounded-xl px-6 hidden sm:inline-flex">
              Ask
            </Button>
          </div>
          <Button type="submit" loading={state.phase === 'loading'} className="w-full sm:hidden">
            Ask
          </Button>
          <p className="text-xs text-slate-400">
            Try: &ldquo;When is exam form submission?&rdquo; · &ldquo;What is the hostel fee deadline?&rdquo; · &ldquo;Find the circular about late fee&rdquo;
          </p>
        </form>
      </Card>

      {state.phase === 'idle' && (
        <Card className="border-dashed bg-slate-50/50">
          <p className="text-sm font-medium text-slate-700">Ask about official notices, deadlines and policies. Examples:</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-500">
            <li>• When is the examination form deadline?</li>
            <li>• What documents are needed before graduation?</li>
            <li>• Find the Examination Form Submission Notice</li>
          </ul>
          <p className="mt-3 text-xs text-slate-400">Answers cite the source document — open the source to verify.</p>
          <div className="mt-4 flex gap-2">
            {['Examination deadline?', 'Hostel fee circular', 'Scholarship notice'].map((q) => (
              <button
                key={q}
                onClick={() => setQuestion(q)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                {q}
              </button>
            ))}
          </div>
        </Card>
      )}

      {state.phase === 'loading' && (
        <Card className="animate-pulse">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#1d4ed8]" />
            <div>
              <p className="text-sm font-medium text-slate-900">Finding the authoritative source…</p>
              <p className="text-xs text-slate-500">Permission-aware retrieval → ranking → grounded answer.</p>
            </div>
          </div>
        </Card>
      )}

      {state.phase === 'error' && (
        <Card role="alert" className="border-red-200 bg-red-50">
          <p className="text-sm font-medium text-red-700">{state.message}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setState({ phase: 'idle' })}>
            Try again
          </Button>
        </Card>
      )}

      {state.phase === 'success' && (
        <Card className="p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Answer</h2>
            <Badge tone={state.response.grounded ? 'success' : 'neutral'}>
              {state.response.grounded ? `Grounded · ${state.response.confidence}` : 'Not grounded · low'}
            </Badge>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{state.response.answer}</p>

          {state.response.citations.length > 0 ? (
            <div className="mt-5 rounded-xl bg-slate-50 border border-slate-100 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sources</h3>
              <ol className="mt-2 space-y-2">
                {state.response.citations.map((c, idx) => (
                  <li key={`${c.document_id}-${idx}`} className="flex items-start gap-2 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-600">
                      {idx + 1}
                    </span>
                    <div className="flex-1">
                      <Link href={`/documents/${c.document_id}`} className="font-medium text-[#1d4ed8] hover:underline">
                        {c.document_title}
                      </Link>
                      <span className="text-xs text-slate-500"> — Page {c.page ?? '—'} · {c.version_id.slice(0, 8)}</span>
                    </div>
                    <Link href={`/documents/${c.document_id}`} className="shrink-0 text-xs font-medium text-[#1d4ed8] hover:underline">
                      Open
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              No official document was cited. This is the safe unsupported response.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.response.answer);
                } catch {
                  // ignore
                }
              }}
            >
              Copy answer
            </Button>
            <Link href="/search" className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
              Search instead
            </Link>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            Question: “{state.question}” · Confidence: {state.response.confidence} · {state.response.grounded ? 'Grounded in official documents' : 'Not grounded'}
          </p>
        </Card>
      )}

      <div className="flex gap-3 text-xs">
        <Link href="/search" className="font-medium text-[#1d4ed8] hover:underline">
          ← Back to search
        </Link>
        <span className="text-slate-300">·</span>
        <Link href="/" className="font-medium text-slate-600 hover:underline">
          Home
        </Link>
      </div>
    </div>
  );
}
