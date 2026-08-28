'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { apiRequest } from '../../lib/api';
import { setSession } from '../../lib/auth';

interface LoginResponse {
  user: { id: string; name: string; email: string };
  access_token: string;
  refresh_token: string;
}

interface MeResponse {
  id: string;
  name: string;
  email: string;
  memberships: { institution_id: string; institution_name: string; role: string }[];
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const login = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      const me = await apiRequest<MeResponse>('/auth/me', {
        token: login.access_token,
      });
      const membership = me.memberships[0];
      if (!membership) {
        setError('Your account is not a member of any institution yet.');
        return;
      }
      setSession({
        accessToken: login.access_token,
        refreshToken: login.refresh_token,
        institutionId: membership.institution_id,
      });
      router.push('/');
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <div className="mb-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#1d4ed8] text-white font-bold">IK</div>
        <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-500">Sign in to Institutional Knowledge Platform</p>
      </div>

      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use your institutional credentials. Demo accounts are seeded in development.</CardDescription>
        </CardHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input
            label="Email"
            type="email"
            required
            autoComplete="username"
            placeholder="student@example.edu"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          {error && (
            <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" loading={submitting} className="w-full h-11 text-sm">
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>

          <p className="text-center text-xs text-slate-500">
            No account? Contact your institution admin or{' '}
            <Link href="/" className="font-medium text-[#1d4ed8] hover:underline">
              browse as guest
            </Link>
            .
          </p>
        </form>
      </Card>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-semibold text-slate-700">Demo credentials (development)</p>
        <div className="mt-2 grid gap-2 text-xs">
          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-slate-600">Admin</span>
            <span className="font-mono text-slate-900">admin@example.edu / password123</span>
          </div>
          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-slate-600">Student</span>
            <span className="font-mono text-slate-900">student@example.edu / password123</span>
          </div>
        </div>
      </div>
    </div>
  );
}
