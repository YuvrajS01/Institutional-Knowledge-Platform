'use client';

import { AdminDocumentList } from '../../../../components/documents/admin-document-list';
import { EmptyState, PageHeader } from '../../../../components/ui/feedback';

export default function ReviewQueuePage() {
  return (
    <>
      <PageHeader title="Review queue">
        Open a document to check its details, then approve it or return it to its author.
      </PageHeader>
      <AdminDocumentList
        endpoint="/documents/review-queue"
        empty={
          <EmptyState title="Nothing is waiting for review">
            Documents appear here when their author submits them.
          </EmptyState>
        }
      />
    </>
  );
}
