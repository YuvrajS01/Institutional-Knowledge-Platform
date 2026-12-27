'use client';

import { useState } from 'react';

import { Button } from '../../../components/ui/button';
import { EmptyState, ErrorMessage, LoadingRows, PageHeader } from '../../../components/ui/feedback';
import { TextField } from '../../../components/ui/field';
import { useToast } from '../../../components/ui/toast';
import { authed, errorMessage } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import type { Department } from '../../../lib/types';
import { useResource } from '../../../lib/use-resource';

interface Institution {
  name: string;
  timezone: string;
}

export default function SettingsPage() {
  const { can } = useAuth();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const settings = useResource('settings', async () => {
    const [institution, departments] = await Promise.all([
      authed<Institution>('/institutions/current'),
      authed<Department[]>('/departments?page=1&limit=100'),
    ]);
    return { institution, departments };
  });

  async function change(path: string, method: string, done: string, body?: unknown) {
    setBusy(true);
    try {
      await authed(path, { method, body });
      showToast(done);
      await settings.reload();
      return true;
    } catch (error) {
      showToast(errorMessage(error), { failed: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!can('departments.manage')) {
    return <EmptyState title="Only institution admins can change settings" />;
  }
  if (settings.error) {
    return <ErrorMessage message={settings.error} onRetry={() => void settings.reload()} />;
  }
  if (!settings.data) return <LoadingRows />;
  const { institution, departments } = settings.data;

  async function addDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const added = await change('/departments', 'POST', 'Department added', {
      name: form.get('name'),
      code: form.get('code'),
    });
    if (added) element.reset();
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <section aria-labelledby="institution">
        <h2 id="institution" className="type-sign mb-3 text-xl">
          Institution
        </h2>
        <form
          className="grid items-end gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void change('/institutions/current', 'PATCH', 'Institution saved', {
              name: form.get('name'),
              timezone: form.get('timezone'),
            });
          }}
        >
          <TextField label="Name" name="name" required defaultValue={institution.name} />
          <TextField
            label="Time zone"
            name="timezone"
            required
            placeholder="Asia/Kolkata"
            defaultValue={institution.timezone}
          />
          <div>
            <Button type="submit" busy={busy}>
              Save institution
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="departments" className="mt-12">
        <h2 id="departments" className="type-sign mb-3 text-xl">
          Departments
        </h2>
        <ul className="divide-y divide-line border-y border-line">
          {departments.map((department) => {
            const active = department.status === 'ACTIVE';
            return (
              <li
                key={department.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className={active ? 'font-medium' : 'text-ink-soft'}>{department.name}</p>
                  <p className="text-sm text-ink-soft">
                    {department.code}
                    {!active && ', not in use'}
                  </p>
                </div>
                <Button
                  variant="quiet"
                  busy={busy}
                  aria-label={`${active ? 'Deactivate' : 'Activate'} ${department.name}`}
                  onClick={() =>
                    void (active
                      ? change(`/departments/${department.id}`, 'DELETE', 'Department deactivated')
                      : change(`/departments/${department.id}`, 'PATCH', 'Department activated', {
                          status: 'ACTIVE',
                        }))
                  }
                >
                  {active ? 'Deactivate' : 'Activate'}
                </Button>
              </li>
            );
          })}
        </ul>
        <form
          className="mt-6 grid items-end gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
          onSubmit={(event) => void addDepartment(event)}
        >
          <TextField label="New department" name="name" required />
          <TextField label="Code" name="code" required placeholder="CSE" />
          <Button type="submit" variant="secondary" busy={busy}>
            Add department
          </Button>
        </form>
      </section>
    </div>
  );
}
