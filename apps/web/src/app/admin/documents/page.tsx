'use client';

import { DOCUMENT_STATUSES, type DocumentStatus } from '@ikp/shared';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AdminDocumentList } from '../../../components/documents/admin-document-list';
import { ButtonLink } from '../../../components/ui/button';
import { EmptyState, LoadingRows, PageHeader } from '../../../components/ui/feedback';
import { Icon } from '../../../components/ui/icons';
import { useAuth } from '../../../lib/auth-context';

function ManageDocuments() {
  const { can } = useAuth();
  const requested = useSearchParams().get('status');
  const initial = DOCUMENT_STATUSES.find((status) => status === requested) ?? '';
  return (
    <AdminDocumentList
      key={requested}
      endpoint="/documents"
      initialStatus={can('document.approve') ? (initial as DocumentStatus | '') : undefined}
      empty={<EmptyState title="No documents yet">Upload the first one to get started.</EmptyState>}
    />
  );
}

export default function AdminDocumentsPage() {
  return (
    <>
      <PageHeader
        title="Manage documents"
        action={
          <ButtonLink href="/admin/documents/upload">
            <Icon name="upload" />
            Upload document
          </ButtonLink>
        }
      />
      <Suspense fallback={<LoadingRows />}>
        <ManageDocuments />
      </Suspense>
    </>
  );
}
