'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';

import { ErrorMessage, LoadingRows, PageHeader } from '../../../../components/ui/feedback';
import { authed } from '../../../../lib/api';
import { formatDateTime } from '../../../../lib/format';
import type { DocumentDetail, DocumentVersion } from '../../../../lib/types';
import { useResource } from '../../../../lib/use-resource';

export default function VersionsPage() {
  const { id } = useParams<{ id: string }>();
  const history = useResource(id, async () => {
    const [document, versions] = await Promise.all([
      authed<DocumentDetail>(`/documents/${id}`),
      authed<DocumentVersion[]>(`/documents/${id}/versions`),
    ]);
    return { document, versions: versions.sort((a, b) => b.version_number - a.version_number) };
  });

  if (history.error) {
    return <ErrorMessage message={history.error} onRetry={() => void history.reload()} />;
  }
  if (!history.data) return <LoadingRows />;
  const { document, versions } = history.data;

  return (
    <>
      <PageHeader title="Version history">
        <Link href={`/documents/${id}`} className="link">
          {document.title}
        </Link>
      </PageHeader>
      {versions.length === 0 ? (
        <p className="text-ink-soft">No file has been uploaded for this document yet.</p>
      ) : (
        <ol className="max-w-2xl divide-y divide-line border-y border-line">
          {versions.map((version) => (
            <li key={version.id} className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="font-semibold">Version {version.version_number}</p>
                <p className="text-sm text-ink-soft">
                  Uploaded {formatDateTime(version.created_at)}
                </p>
              </div>
              {version.is_current && (
                <span className="rounded bg-baize px-2 py-0.5 text-sm font-medium text-white">
                  Latest file
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
