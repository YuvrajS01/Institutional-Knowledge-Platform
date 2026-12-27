'use client';

import { DOCUMENT_TYPES } from '@ikp/shared';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Button } from '../../../../components/ui/button';
import { ErrorMessage, PageHeader } from '../../../../components/ui/feedback';
import { SelectField, TextField } from '../../../../components/ui/field';
import { Icon } from '../../../../components/ui/icons';
import { useToast } from '../../../../components/ui/toast';
import { authed, errorMessage } from '../../../../lib/api';
import { TYPE_LABELS } from '../../../../lib/format';
import type { Department } from '../../../../lib/types';
import { useResource } from '../../../../lib/use-resource';

const ACCEPTED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function fileProblem(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `“${file.name}” isn’t a supported file type. Use a PDF, Word, text or image file.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) return `“${file.name}” is larger than 25 MB.`;
  if (file.size === 0) return `“${file.name}” is empty.`;
  return null;
}

function titleFromFile(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

async function putFile(url: string, file: File): Promise<void> {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'content-type': file.type },
    body: file,
  }).catch(() => null);
  if (!response?.ok) throw new Error('The file couldn’t be uploaded. Check your connection.');
}

export default function UploadPage() {
  const router = useRouter();
  const showToast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const departments = useResource('departments', () =>
    authed<Department[]>('/departments?page=1&limit=100'),
  );

  function choose(next: File | undefined) {
    if (!next) return;
    const problem = fileProblem(next);
    setError(problem);
    setFile(problem ? null : next);
    if (!problem) setTitle((current) => current || titleFromFile(next.name));
  }

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError('Choose a file first.');
      return;
    }
    const form = new FormData(event.currentTarget);
    const department = String(form.get('department') ?? '');
    const tags = String(form.get('tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    setError(null);
    setBusy(true);
    try {
      const created = await authed<{ document: { id: string }; upload: { upload_url: string } }>(
        '/documents',
        {
          method: 'POST',
          body: {
            title: title.trim(),
            document_type: form.get('type'),
            mime_type: file.type,
            ...(department && { department_id: department }),
          },
        },
      );
      const { id } = created.document;
      await putFile(created.upload.upload_url, file);
      await authed(`/documents/${id}/upload-complete`, { method: 'POST' });
      if (tags.length > 0) {
        // Creating a document does not accept tags, so they are added afterwards. The upload
        // has already succeeded at this point; a failure here must not suggest otherwise.
        await authed(`/documents/${id}`, { method: 'PATCH', body: { tags } }).catch(() =>
          showToast('Uploaded, but the tags weren’t saved. Add them below.', { failed: true }),
        );
      }
      router.push(`/admin/documents/${id}`);
    } catch (uploadError) {
      setError(errorMessage(uploadError));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Upload document">
        It’s saved as a draft. Nobody else sees it until it has been reviewed and published.
      </PageHeader>
      <form className="max-w-2xl space-y-5" onSubmit={(event) => void upload(event)}>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!busy) choose(event.dataTransfer.files[0]);
          }}
          className={`rounded-lg border-2 border-dashed p-6 ${dragging ? 'border-baize bg-baize-tint' : 'border-line-strong bg-white'}`}
        >
          <p className="text-lg font-medium">{file ? file.name : 'Drop a file here'}</p>
          <p className="text-ink-soft">
            {file
              ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
              : 'PDF, Word, text or image, up to 25 MB'}
          </p>
          <input
            ref={input}
            type="file"
            className="hidden"
            accept={ACCEPTED_TYPES.join(',')}
            onChange={(event) => {
              choose(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button
            variant="secondary"
            className="mt-4"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {file ? 'Choose a different file' : 'Choose a file'}
          </Button>
        </div>

        <TextField
          label="Title"
          required
          maxLength={500}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Type" name="type" defaultValue="NOTICE">
            {DOCUMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Department" name="department" defaultValue="">
            <option value="">Whole institution</option>
            {departments.data
              ?.filter((department) => department.status === 'ACTIVE')
              .map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
          </SelectField>
        </div>
        <TextField label="Tags (optional)" name="tags" hint="Separate with commas" />
        {error && <ErrorMessage message={error} />}
        <Button type="submit" busy={busy}>
          <Icon name="upload" />
          {busy ? 'Uploading' : 'Upload'}
        </Button>
      </form>
    </>
  );
}
