'use client';

import { useEffect, useRef } from 'react';

import { authed, errorMessage } from '../../lib/api';
import { plural } from '../../lib/format';
import type { ProcessingEntry } from '../../lib/types';
import { useResource } from '../../lib/use-resource';
import { Button } from '../ui/button';
import { ErrorMessage } from '../ui/feedback';
import { useToast } from '../ui/toast';

const POLL_MS = 3000;

/** Follows text extraction for the newest file, polling until it finishes. */
export function ProcessingStatus({
  documentId,
  onComplete,
}: {
  documentId: string;
  onComplete?: () => void;
}) {
  const showToast = useToast();
  const { data, error, reload } = useResource(`processing:${documentId}`, () =>
    authed<ProcessingEntry[]>(`/documents/${documentId}/processing-status`),
  );
  const latest = data?.reduce<ProcessingEntry | null>(
    (best, entry) => (!best || entry.version_number > best.version_number ? entry : best),
    null,
  );
  const status = latest?.processing_status;
  const running = Boolean(status && status !== 'COMPLETED' && status !== 'FAILED');

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void reload(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, reload]);

  // Once reading finishes, the page needs the details that were just picked out.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) onComplete?.();
    wasRunning.current = running;
  }, [running, onComplete]);

  async function retry() {
    try {
      await authed(`/documents/${documentId}/retry-processing`, { method: 'POST' });
      showToast('Reading the file again');
      await reload();
    } catch (retryError) {
      showToast(errorMessage(retryError), { failed: true });
    }
  }

  if (error) return <ErrorMessage message={error} onRetry={() => void reload()} />;
  if (!data) return <p className="text-ink-soft">Checking the file</p>;
  if (!latest) {
    return (
      <p className="text-ink-soft">
        No file was uploaded for this document. Upload it again as a new document.
      </p>
    );
  }
  return (
    <div role="status">
      {running && (
        <>
          <p className="font-medium">Reading the file</p>
          <p className="text-ink-soft">
            Text, details and dates are being picked out. You can leave this page.
          </p>
        </>
      )}
      {status === 'COMPLETED' && (
        <>
          <p className="font-medium">{latest.has_extracted_text ? 'File read' : 'No text found'}</p>
          <p className="text-ink-soft">
            {latest.has_extracted_text
              ? `${latest.page_count ? `${plural(latest.page_count, 'page')} read. ` : ''}Check that the details picked out are right.`
              : 'Search can only find this document by its title and details.'}
          </p>
        </>
      )}
      {status === 'FAILED' && (
        <>
          <p className="font-medium text-stamp">This file couldn’t be read automatically</p>
          <p className="text-ink-soft">Try again, or fill in the details yourself and continue.</p>
          <Button variant="secondary" className="mt-3" onClick={() => void retry()}>
            Read again
          </Button>
        </>
      )}
    </div>
  );
}
