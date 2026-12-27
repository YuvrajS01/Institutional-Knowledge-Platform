'use client';

import { DocumentList, DocumentRow } from '../../components/documents/sheet';
import { Button, ButtonLink } from '../../components/ui/button';
import { EmptyState, ErrorMessage, LoadingRows, PageHeader } from '../../components/ui/feedback';
import { useToast } from '../../components/ui/toast';
import { authed, errorMessage } from '../../lib/api';
import type { Bookmark } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

export default function SavedPage() {
  const showToast = useToast();
  const saved = useResource('bookmarks', () => authed<Bookmark[]>('/bookmarks'));

  async function remove(bookmark: Bookmark) {
    try {
      await authed(`/bookmarks/${bookmark.document_id}`, { method: 'DELETE' });
      showToast('Removed from saved');
      await saved.reload();
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    }
  }

  return (
    <>
      <PageHeader title="Saved">Documents you want to find again quickly.</PageHeader>
      {saved.error ? (
        <ErrorMessage message={saved.error} onRetry={() => void saved.reload()} />
      ) : !saved.data ? (
        <LoadingRows />
      ) : saved.data.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          action={<ButtonLink href="/documents">Browse documents</ButtonLink>}
        >
          Open a document and choose Save to keep it here.
        </EmptyState>
      ) : (
        <DocumentList label="Saved documents">
          {saved.data.map((bookmark) => (
            <DocumentRow
              key={bookmark.id}
              href={`/documents/${bookmark.document_id}`}
              title={bookmark.document_title}
              type={bookmark.document_type}
              status={bookmark.document_status}
              date={bookmark.published_at}
              action={
                <Button
                  variant="quiet"
                  aria-label={`Remove ${bookmark.document_title}`}
                  onClick={() => void remove(bookmark)}
                >
                  Remove
                </Button>
              }
            />
          ))}
        </DocumentList>
      )}
    </>
  );
}
