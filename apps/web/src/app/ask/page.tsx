'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Button, ButtonLink } from '../../components/ui/button';
import { ErrorMessage, LoadingRows, PageHeader } from '../../components/ui/feedback';
import { authed, errorMessage } from '../../lib/api';

interface Citation {
  document_id: string;
  document_title: string;
  page: number | null;
}

interface Answer {
  answer: string;
  grounded: boolean;
  source: 'model' | 'quote';
  confidence: 'high' | 'medium' | 'low';
  citations: Citation[];
}

type AskState =
  | { phase: 'idle' }
  | { phase: 'asking'; question: string }
  | { phase: 'failed'; question: string; message: string }
  | { phase: 'answered'; question: string; result: Answer };

const EXAMPLES = [
  'When is the last date to submit the exam form?',
  'What is the late fee for hostel payment?',
  'Which documents do I need for a scholarship?',
];

function AskContent() {
  const params = useSearchParams();
  const [question, setQuestion] = useState(params.get('q') ?? '');
  const [state, setState] = useState<AskState>({ phase: 'idle' });

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setState({ phase: 'asking', question: trimmed });
    try {
      const result = await authed<Answer>('/ai/ask', {
        method: 'POST',
        body: { question: trimmed },
      });
      setState({ phase: 'answered', question: trimmed, result });
    } catch (error) {
      setState({ phase: 'failed', question: trimmed, message: errorMessage(error) });
    }
  }

  return (
    <>
      <PageHeader title="Ask">
        Get a short answer taken from published documents, with the source to check it against.
      </PageHeader>
      <form
        className="max-w-3xl"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <label htmlFor="question" className="mb-1 block text-sm font-medium">
          Your question
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="question"
            required
            maxLength={500}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            className="min-h-12 min-w-0 flex-1 rounded border border-line-strong bg-white px-3 text-lg"
          />
          <Button type="submit" busy={state.phase === 'asking'} className="min-h-12">
            Ask
          </Button>
        </div>
      </form>

      <div className="mt-8 max-w-3xl" aria-live="polite">
        {state.phase === 'idle' && (
          <>
            <h2 className="font-semibold">Questions you could ask</h2>
            <ul className="mt-1">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    onClick={() => void ask(example)}
                    className="link min-h-11 text-left"
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {state.phase === 'asking' && <LoadingRows count={2} label="Looking through documents" />}
        {state.phase === 'failed' && (
          <ErrorMessage message={state.message} onRetry={() => void ask(state.question)} />
        )}
        {state.phase === 'answered' && (
          <AnswerView question={state.question} result={state.result} />
        )}
      </div>
    </>
  );
}

function AnswerView({ question, result }: { question: string; result: Answer }) {
  const sourced = result.grounded && result.citations.length > 0;
  return (
    <article>
      <h2 className="text-ink-soft">{question}</h2>
      {sourced ? (
        <>
          <p className="mt-2 max-w-prose whitespace-pre-wrap text-xl">
            {result.source === 'quote' ? `“${result.answer}”` : result.answer}
          </p>
          {result.confidence === 'low' && (
            <p className="mt-3 font-medium text-stamp">
              The match is weak. Read the source before relying on this.
            </p>
          )}
          <h3 className="mt-6 font-semibold">Sources</h3>
          <ol className="mt-2 divide-y divide-line border-y border-line">
            {result.citations.map((citation, index) => (
              <li key={`${citation.document_id}-${index}`} className="flex gap-3 py-3">
                <span className="w-7 shrink-0 text-ink-soft">[{index + 1}]</span>
                <span>
                  <Link href={`/documents/${citation.document_id}`} className="link">
                    {citation.document_title}
                  </Link>
                  {citation.page !== null && (
                    <span className="text-ink-soft">, page {citation.page}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-ink-soft">
            {result.source === 'quote'
              ? 'This is the closest passage we found, quoted from the document. Open it for the full context.'
              : 'This answer was written by AI. The source documents are what count.'}
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 max-w-prose text-xl">
            No official document confirms an answer to this.
          </p>
          <p className="mt-2 max-w-prose text-ink-soft">
            Search may still turn up something related, or your department office can tell you.
          </p>
          <ButtonLink
            href={`/search?q=${encodeURIComponent(question.slice(0, 200))}`}
            variant="secondary"
            className="mt-4"
          >
            Search for it
          </ButtonLink>
        </>
      )}
    </article>
  );
}

export default function AskPage() {
  return (
    <Suspense fallback={<LoadingRows />}>
      <AskContent />
    </Suspense>
  );
}
