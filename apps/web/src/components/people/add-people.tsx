'use client';

import type { AddMemberResult } from '@ikp/shared';
import { useRef, useState } from 'react';

import { authed, errorMessage } from '../../lib/api';
import { passwordsCsv, PEOPLE_TEMPLATE, readPeople } from '../../lib/people';
import type { Department } from '../../lib/types';
import { Button } from '../ui/button';
import { ErrorMessage } from '../ui/feedback';
import { TextField } from '../ui/field';
import { PersonFields, personFromForm } from './person-fields';

/** The API takes at most 50 people at a time. */
const BATCH = 50;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function AddPeople({
  departments,
  onAdded,
}: {
  departments: Department[];
  onAdded: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ count: number; of: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<AddMemberResult[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);

  /** Returns true when everyone was sent. What was already added stays listed if one part fails. */
  async function send(people: object[], notes: string[] = []): Promise<boolean> {
    setBusy(true);
    setError(null);
    setProblems(notes);
    setResults([]);
    const all: AddMemberResult[] = [];
    try {
      for (let start = 0; start < people.length; start += BATCH) {
        setDone({ count: start, of: people.length });
        const users = people.slice(start, start + BATCH);
        all.push(
          ...(await authed<AddMemberResult[]>('/admin/users', { method: 'POST', body: { users } })),
        );
        setResults([...all]);
      }
      return true;
    } catch (requestError) {
      setError(
        all.length > 0
          ? `${errorMessage(requestError)} The first ${all.length} were added. You can send the same file again, and they’ll be skipped.`
          : errorMessage(requestError),
      );
      return false;
    } finally {
      setBusy(false);
      setDone(null);
      if (all.length > 0) onAdded();
    }
  }

  async function addOne(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const person = { name: form.get('name'), email: form.get('email'), ...personFromForm(form) };
    if (await send([person])) element.reset();
  }

  async function addFile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = file.current?.files?.[0];
    if (!chosen) return;
    const { people, problems: unread } = readPeople(await chosen.text(), departments);
    if (await send(people, unread)) file.current!.value = '';
  }

  const created = results.filter((result) => result.temporary_password);
  const linked = results.filter((result) => result.outcome === 'added');
  const skipped = results.filter((result) => result.outcome === 'already_member');
  const failed = [
    ...problems,
    ...results
      .filter((result) => result.outcome === 'invalid')
      .map((result) => `${result.email || 'A row without an email'}: ${result.message}`),
  ];

  return (
    <section
      aria-label="Add people"
      className="mb-10 rounded border border-line bg-white p-4 sm:p-6"
    >
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={(event) => void addOne(event)}>
          <h2 className="type-sign mb-3 text-xl">One person</h2>
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Name" name="name" required maxLength={200} />
            <TextField label="Email" name="email" type="email" required maxLength={320} />
          </div>
          <PersonFields departments={departments} />
          <Button type="submit" busy={busy} className="mt-4">
            Add person
          </Button>
        </form>
        <form onSubmit={(event) => void addFile(event)}>
          <h2 className="type-sign mb-3 text-xl">A whole class</h2>
          <p className="mb-3 text-ink-soft">
            Save your list as a CSV file with the columns name, email, role, department, course and
            semester.{' '}
            <button
              type="button"
              className="link"
              onClick={() => download('people.csv', PEOPLE_TEMPLATE)}
            >
              Download an example
            </button>
          </p>
          <label htmlFor="people-file" className="mb-1 block text-sm font-medium">
            CSV file
          </label>
          <input
            id="people-file"
            ref={file}
            type="file"
            accept=".csv,text/csv,text/plain"
            required
            className="block w-full text-base file:mr-3 file:min-h-11 file:rounded file:border file:border-line-strong file:bg-white file:px-4"
          />
          <Button type="submit" variant="secondary" busy={busy} className="mt-4">
            Add everyone in the file
          </Button>
        </form>
      </div>

      <div role="status">
        {done && done.of > 1 && (
          <p className="mt-6 text-ink-soft">
            Added {done.count} of {done.of}. Keep this page open.
          </p>
        )}
        {created.length > 0 && (
          <div className="mt-6 rounded bg-paper-notice px-4 py-3">
            <h3 className="font-semibold">
              {created.length === 1 ? '1 account created' : `${created.length} accounts created`}
            </h3>
            <p className="mb-3 mt-1 max-w-prose">
              These temporary passwords are shown only now. Give each person theirs; they’ll choose
              their own when they first sign in.
            </p>
            <Button
              variant="secondary"
              onClick={() => download('passwords.csv', passwordsCsv(created))}
            >
              Download passwords
            </Button>
            <dl className="mt-3 max-h-72 divide-y divide-line-strong overflow-y-auto">
              {created.map((result) => (
                <div key={result.email} className="flex flex-wrap justify-between gap-x-6 py-2">
                  <dt className="break-all">{result.email}</dt>
                  <dd className="select-all font-medium">{result.temporary_password}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {linked.length > 0 && (
          <p className="mt-4">
            Already had an account, so they sign in with their usual password:{' '}
            {linked.map((result) => result.email).join(', ')}
          </p>
        )}
        {skipped.length > 0 && (
          <p className="mt-4">
            Already a member, nothing changed: {skipped.map((result) => result.email).join(', ')}
          </p>
        )}
      </div>
      {failed.length > 0 && (
        <div role="alert" className="mt-4 rounded bg-stamp-tint px-4 py-3 text-stamp">
          <h3 className="font-semibold">Not added</h3>
          <ul className="mt-1 list-disc pl-5">
            {failed.map((message, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <div className="mt-4">
          <ErrorMessage message={error} />
        </div>
      )}
    </section>
  );
}
