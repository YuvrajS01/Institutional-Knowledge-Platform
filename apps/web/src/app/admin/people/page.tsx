'use client';

import type { AddMemberResult, MemberView } from '@ikp/shared';
import { useState } from 'react';

import { AddPeople } from '../../../components/people/add-people';
import { PersonFields, personFromForm } from '../../../components/people/person-fields';
import { Button } from '../../../components/ui/button';
import {
  EmptyState,
  ErrorMessage,
  LoadingRows,
  PageHeader,
  Pager,
} from '../../../components/ui/feedback';
import { SelectField, TextField } from '../../../components/ui/field';
import { useToast } from '../../../components/ui/toast';
import { authed, authedEnvelope, errorMessage } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { ROLE_LABELS } from '../../../lib/format';
import type { Department } from '../../../lib/types';
import { useResource } from '../../../lib/use-resource';

const PAGE_SIZE = 25;

export default function PeoplePage() {
  const { can } = useAuth();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState({ search: '', role: '' });
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (filter.search) query.set('search', filter.search);
  if (filter.role) query.set('role', filter.role);

  const people = useResource(can('users.manage') ? query.toString() : null, () =>
    authedEnvelope<MemberView[], { total: number }>(`/admin/users?${query}`),
  );
  const departments = useResource('departments', () =>
    authed<Department[]>('/departments?page=1&limit=100'),
  );

  if (!can('users.manage')) {
    return <EmptyState title="Only institution admins can manage people" />;
  }
  const total = people.data?.meta?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function changed() {
    // Removing the last person on a page would otherwise leave an empty one.
    if (people.data?.data.length === 1 && page > 1) setPage(page - 1);
    else await people.reload();
  }

  return (
    <>
      <PageHeader
        title="People"
        action={
          <Button
            variant={adding ? 'secondary' : 'primary'}
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            {adding ? 'Close' : 'Add people'}
          </Button>
        }
      >
        Who belongs to your institution, and what each person can do.
      </PageHeader>

      {adding && departments.data && (
        <AddPeople departments={departments.data} onAdded={() => void people.reload()} />
      )}

      <form
        role="search"
        className="mb-6 grid items-end gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilter({
            search: String(form.get('search')).trim(),
            role: String(form.get('role')),
          });
          setPage(1);
        }}
      >
        <TextField label="Name or email" name="search" type="search" />
        <SelectField label="Role" name="role">
          <option value="">Any role</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          Find
        </Button>
      </form>

      {people.error ? (
        <ErrorMessage message={people.error} onRetry={() => void people.reload()} />
      ) : !people.data ? (
        <LoadingRows />
      ) : people.data.data.length === 0 ? (
        <EmptyState title="Nobody found">
          Try part of the name or email, or a different role.
        </EmptyState>
      ) : (
        <div aria-busy={people.loading}>
          <p className="mb-2 text-sm text-ink-soft">
            {total === 1 ? '1 person' : `${total.toLocaleString('en-IN')} people`}
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {people.data.data.map((person) => (
              <Person
                key={person.user_id}
                person={person}
                departments={departments.data ?? []}
                onChanged={changed}
              />
            ))}
          </ul>
          <Pager page={page} pageCount={lastPage} onChange={setPage} />
        </div>
      )}
    </>
  );
}

function Person({
  person,
  departments,
  onChanged,
}: {
  person: MemberView;
  departments: Department[];
  onChanged: () => Promise<void>;
}) {
  const { me } = useAuth();
  const showToast = useToast();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<'remove' | 'reset' | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const self = person.user_id === me?.id;
  const place = [
    person.department,
    person.course,
    person.semester && `semester ${person.semester}`,
  ].filter(Boolean);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
    } finally {
      setBusy(false);
    }
  }

  const path = `/admin/users/${person.user_id}`;
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = personFromForm(new FormData(event.currentTarget));
    void run(async () => {
      await authed(path, { method: 'PATCH', body: self ? { ...body, role: undefined } : body });
      showToast('Saved');
      setEditing(false);
      await onChanged();
    });
  };
  const remove = () =>
    void run(async () => {
      await authed(path, { method: 'DELETE' });
      showToast(`${person.name} removed`);
      await onChanged();
    });
  const reset = () =>
    void run(async () => {
      const result = await authed<Pick<AddMemberResult, 'temporary_password'>>(
        `${path}/reset-password`,
        { method: 'POST' },
      );
      setPassword(result.temporary_password ?? null);
      setAsking(null);
    });

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-medium">
            {person.name}
            {self && <span className="font-normal text-ink-soft"> (you)</span>}
          </h2>
          <p className="break-words text-sm text-ink-soft">{person.email}</p>
          <p className="text-sm">
            {ROLE_LABELS[person.role]}
            {place.length > 0 && `, ${place.join(', ')}`}
          </p>
        </div>
        <Button
          variant="quiet"
          aria-expanded={editing}
          aria-label={`${editing ? 'Close' : 'Edit'} ${person.name}`}
          onClick={() => {
            setEditing(!editing);
            setAsking(null);
          }}
        >
          {editing ? 'Close' : 'Edit'}
        </Button>
      </div>

      {password && (
        <div role="status" className="mt-3 rounded bg-paper-notice px-4 py-3">
          <p>
            Temporary password for {person.name}:{' '}
            <strong className="select-all break-all">{password}</strong>
          </p>
          <p className="mt-1 text-sm">
            Give it to them now, it won’t be shown again. They’ll choose their own when they sign
            in.
          </p>
        </div>
      )}

      {editing && (
        <div className="mt-4 rounded border border-line bg-white p-4">
          <form onSubmit={save}>
            <PersonFields departments={departments} person={person} lockRole={self} />
            <Button type="submit" busy={busy} className="mt-4">
              Save changes
            </Button>
          </form>
          {!self && (
            <div className="mt-4 border-t border-line pt-4">
              {asking ? (
                <div role="alertdialog" aria-label="Please confirm">
                  <p className="mb-3 max-w-prose">
                    {asking === 'remove'
                      ? `Remove ${person.name}? They lose access straight away. Documents they uploaded stay.`
                      : `Reset ${person.name}’s password? Their old one stops working and they are signed out.`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      busy={busy}
                      onClick={asking === 'remove' ? remove : reset}
                    >
                      {asking === 'remove' ? 'Remove' : 'Reset password'}
                    </Button>
                    <Button variant="quiet" onClick={() => setAsking(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setAsking('reset')}>
                    Reset password
                  </Button>
                  <Button variant="danger" onClick={() => setAsking('remove')}>
                    Remove from institution
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
