'use client';

import Link from 'next/link';

import { Button } from '../../components/ui/button';
import { EmptyState, ErrorMessage, LoadingRows, PageHeader } from '../../components/ui/feedback';
import { useToast } from '../../components/ui/toast';
import { authed, authedEnvelope, errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { Notification } from '../../lib/types';
import { useResource } from '../../lib/use-resource';

export default function NotificationsPage() {
  const showToast = useToast();
  const notifications = useResource('notifications', () =>
    authedEnvelope<Notification[], { unread_count: number }>('/notifications?limit=100'),
  );
  const items = notifications.data?.data;
  const unread = notifications.data?.meta?.unread_count ?? 0;

  async function markRead(path: string) {
    try {
      await authed(path, { method: 'POST' });
      window.dispatchEvent(new Event('notifications:changed'));
      await notifications.reload();
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        action={
          unread > 0 && (
            <Button variant="secondary" onClick={() => void markRead('/notifications/read-all')}>
              Mark all as read
            </Button>
          )
        }
      >
        {items && items.length > 0 && (unread > 0 ? `${unread} unread` : 'You’re up to date.')}
      </PageHeader>
      {notifications.error ? (
        <ErrorMessage message={notifications.error} onRetry={() => void notifications.reload()} />
      ) : !items ? (
        <LoadingRows />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet">
          You’ll hear about new documents and coming deadlines that concern you here.
        </EmptyState>
      ) : (
        <ul className="max-w-3xl divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 basis-60">
                <h2 className={item.read_at ? '' : 'font-semibold'}>
                  {!item.read_at && (
                    <span className="mr-2 rounded bg-paper-notice px-1.5 py-0.5 text-sm">New</span>
                  )}
                  {item.title}
                </h2>
                <p className="mt-1 max-w-prose text-ink-soft">{item.body}</p>
                <p className="mt-1 text-sm text-ink-soft">{formatDateTime(item.created_at)}</p>
                {item.entity_type === 'document' && item.entity_id && (
                  <Link
                    href={`/documents/${item.entity_id}`}
                    className="link mt-1 inline-block"
                    aria-label={`Open the document for: ${item.title}`}
                  >
                    Open the document
                  </Link>
                )}
              </div>
              {!item.read_at && (
                <Button
                  variant="quiet"
                  aria-label={`Mark as read: ${item.title}`}
                  onClick={() => void markRead(`/notifications/${item.id}/read`)}
                >
                  Mark as read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
