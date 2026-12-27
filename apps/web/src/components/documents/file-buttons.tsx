'use client';

import { useState } from 'react';

import { authed, errorMessage } from '../../lib/api';
import type { DocumentFile } from '../../lib/types';
import { Button } from '../ui/button';
import { Icon } from '../ui/icons';
import { useToast } from '../ui/toast';

/** Browsers show these themselves. Anything else, such as Word, can only be downloaded. */
const canShow = (mimeType: string) =>
  mimeType === 'application/pdf' || mimeType === 'text/plain' || mimeType.startsWith('image/');

export function FileButtons({ documentId, file }: { documentId: string; file: DocumentFile }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function open(download: boolean) {
    // The tab has to open during the click, before the link arrives, or browsers block it.
    const tab = download ? null : window.open('', '_blank');
    if (tab) tab.opener = null;
    setBusy(true);
    try {
      const { url } = await authed<{ url: string }>(
        `/documents/${documentId}/file?download=${download}`,
      );
      if (tab) tab.location.replace(url);
      else window.location.assign(url);
    } catch (error) {
      tab?.close();
      showToast(errorMessage(error), { failed: true });
    } finally {
      setBusy(false);
    }
  }

  const showable = canShow(file.mime_type);
  return (
    <>
      {showable && (
        <Button busy={busy} onClick={() => void open(false)}>
          <Icon name="library" />
          Open document
        </Button>
      )}
      <Button
        variant={showable ? 'secondary' : 'primary'}
        busy={busy}
        onClick={() => void open(true)}
      >
        Download
      </Button>
    </>
  );
}
