'use client';

import { hasCapability, type Role } from '@ikp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiRequest } from '../../lib/api';
import { clearSession, getSession } from '../../lib/auth';

interface Institution {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  settings: Record<string, unknown>;
}

interface Department {
  id: string;
  name: string;
  code: string;
  status: string;
}

interface MeResponse {
  id: string;
  name: string;
  email: string;
  memberships: { institution_id: string; role: Role }[];
}

type LoadState = { phase: 'loading' } | { phase: 'error'; message: string } | { phase: 'ready' };

export default function AdminPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ phase: 'loading' });
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [canManage, setCanManage] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [institutionTimezone, setInstitutionTimezone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refresh() {
    const session = getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    const [me, current, list] = await Promise.all([
      apiRequest<MeResponse>('/auth/me', { token: session.accessToken }),
      apiRequest<Institution>('/institutions/current', {
        token: session.accessToken,
        institutionId: session.institutionId,
      }),
      apiRequest<Department[]>('/departments?page=1&limit=100', {
        token: session.accessToken,
        institutionId: session.institutionId,
      }),
    ]);
    const membership = me.memberships.find((m) => m.institution_id === session.institutionId);
    setCanManage(membership ? hasCapability(membership.role, 'departments.manage') : false);
    setInstitution(current);
    setInstitutionName(current.name);
    setInstitutionTimezone(current.timezone);
    setDepartments(list);
    setState({ phase: 'ready' });
  }

  useEffect(() => {
    refresh().catch((error) => {
      if (error instanceof ApiError && error.statusCode === 401) {
        clearSession();
        router.replace('/login');
        return;
      }
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : 'Failed to load admin data.',
      });
    });
  }, [router]);

  async function createDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest('/departments', {
        method: 'POST',
        token: session.accessToken,
        institutionId: session.institutionId,
        body: { name: newName, code: newCode },
      });
      setNewName('');
      setNewCode('');
      await refresh();
      setNotice('Department created.');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Creation failed.');
    }
  }

  async function deactivateDepartment(department: Department) {
    setFormError(null);
    setNotice(null);
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest(`/departments/${department.id}`, {
        method: 'DELETE',
        token: session.accessToken,
        institutionId: session.institutionId,
      });
      await refresh();
      setNotice(`Department "${department.name}" deactivated.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Deactivation failed.');
    }
  }

  async function reactivateDepartment(department: Department) {
    setFormError(null);
    setNotice(null);
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest(`/departments/${department.id}`, {
        method: 'PATCH',
        token: session.accessToken,
        institutionId: session.institutionId,
        body: { status: 'ACTIVE' },
      });
      await refresh();
      setNotice(`Department "${department.name}" reactivated.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Reactivation failed.');
    }
  }

  async function saveInstitution(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    const session = getSession();
    if (!session) return;
    try {
      await apiRequest('/institutions/current', {
        method: 'PATCH',
        token: session.accessToken,
        institutionId: session.institutionId,
        body: { name: institutionName, timezone: institutionTimezone },
      });
      await refresh();
      setNotice('Institution settings saved.');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Save failed.');
    }
  }

  if (state.phase === 'loading') {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-100" />
        <div className="h-48 w-full animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
          {state.message}
        </p>
        <Link href="/login" className="text-sm font-medium text-[#1d4ed8] hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Institution</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">{institution?.name ?? '—'}</p>
          <p className="text-xs text-slate-500">{institution?.slug ?? ''}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Departments</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{departments.length}</p>
          <p className="text-xs text-slate-500">{departments.filter((d) => d.status === 'ACTIVE').length} active</p>
        </Card>
        <Card className="p-5 bg-gradient-to-br from-[#1d4ed8] to-[#1e40af] text-white border-0">
          <p className="text-xs font-medium uppercase tracking-wider text-blue-100">Quick actions</p>
          <div className="mt-3 flex flex-col gap-2">
            <Link href="/admin/documents/upload" className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#1d4ed8] text-center hover:bg-blue-50">
              Upload document
            </Link>
            <Link href="/admin/documents/review-queue" className="rounded-lg bg-white/15 px-3 py-2 text-xs font-medium text-white text-center hover:bg-white/20">
              Review queue →
            </Link>
          </div>
        </Card>
      </div>

      {notice && (
        <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700" role="status">
          {notice}
        </p>
      )}
      {formError && (
        <p className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700" role="alert">
          {formError}
        </p>
      )}

      {institution && (
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900">Institution settings</h2>
          <p className="mt-1 text-xs text-slate-500">
            {institution.slug} · {institution.name} — update name and timezone
          </p>
          <form className="mt-4 space-y-4" onSubmit={saveInstitution}>
            <Input label="Name" value={institutionName} disabled={!canManage} onChange={(event) => setInstitutionName(event.target.value)} />
            <Input label="Timezone" value={institutionTimezone} disabled={!canManage} onChange={(event) => setInstitutionTimezone(event.target.value)} />
            {canManage && <Button type="submit">Save institution settings</Button>}
            {!canManage && <p className="text-xs text-slate-400">You don&apos;t have permission to manage institution settings.</p>}
          </form>
        </Card>
      )}

      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Departments</h2>
          <Badge tone="neutral">{departments.length} total</Badge>
        </div>
        {departments.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No departments yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">Name</th>
                  <th className="pb-2 font-medium">Code</th>
                  <th className="pb-2 font-medium">Status</th>
                  {canManage && <th className="pb-2 font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {departments.map((department) => (
                  <tr key={department.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 font-medium text-slate-900">{department.name}</td>
                    <td className="py-3 text-slate-600">{department.code}</td>
                    <td className="py-3">
                      <Badge tone={department.status === 'ACTIVE' ? 'success' : 'neutral'}>{department.status}</Badge>
                    </td>
                    {canManage && department.status === 'ACTIVE' && (
                      <td className="py-3">
                        <Button variant="danger" size="sm" onClick={() => void deactivateDepartment(department)}>
                          Deactivate
                        </Button>
                      </td>
                    )}
                    {canManage && department.status !== 'ACTIVE' && (
                      <td className="py-3">
                        <Button variant="secondary" size="sm" onClick={() => void reactivateDepartment(department)}>
                          Activate
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canManage && (
          <form className="mt-6 flex flex-wrap gap-2" onSubmit={createDepartment}>
            <input
              placeholder="Department name"
              aria-label="Department name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              required
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <input
              placeholder="Code (e.g. CSE)"
              aria-label="Department code"
              value={newCode}
              onChange={(event) => setNewCode(event.target.value)}
              required
              className="h-9 w-32 rounded-lg border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
            <Button type="submit">Add department</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
