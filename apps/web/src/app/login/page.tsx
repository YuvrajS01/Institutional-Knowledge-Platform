'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '../../components/ui/button';
import { ErrorMessage } from '../../components/ui/feedback';
import { TextField } from '../../components/ui/field';
import { apiRequest, errorMessage } from '../../lib/api';
import { getSession, safeNextPath, setCachedProfile, setSession } from '../../lib/auth';
import type { Me } from '../../lib/auth-context';
import { PRODUCT_NAME } from '../../lib/brand';

/** Accounts created by `pnpm db:seed`. Compiled out of production builds. */
const DEMO_ACCOUNTS =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        { label: 'Student', email: 'student@example.edu' },
        { label: 'Approver', email: 'approver@example.edu' },
        { label: 'Admin', email: 'admin@example.edu' },
      ];

const BOARD = [
  'bg-paper-notice h-44 sm:h-64',
  'bg-paper-circular h-32 sm:h-48',
  'bg-paper-form h-40 sm:h-56',
  'bg-paper-policy h-28 sm:h-40',
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nextPath = () => safeNextPath(new URLSearchParams(window.location.search).get('next'));

  useEffect(() => {
    if (getSession()) router.replace(nextPath());
  }, [router]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const login = await apiRequest<{ access_token: string; refresh_token: string }>(
        '/auth/login',
        { method: 'POST', body: { email, password } },
      );
      const me = await apiRequest<Me>('/auth/me', { token: login.access_token });
      const membership = me.memberships[0];
      if (!membership) {
        setError('This account isn’t linked to an institution. Ask your admin to add you.');
        return;
      }
      setSession({
        accessToken: login.access_token,
        refreshToken: login.refresh_token,
        institutionId: membership.institution_id,
      });
      setCachedProfile(me);
      router.replace(nextPath());
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <div className="flex flex-col justify-between overflow-hidden bg-baize px-6 pt-8 text-white sm:px-10 md:min-h-screen md:pt-14">
        <div>
          <p className="font-medium">{PRODUCT_NAME}</p>
          <p className="type-sign mt-4 max-w-lg text-2xl md:mt-10 md:text-3xl">
            Every official notice, on one board you can search.
          </p>
        </div>
        <div aria-hidden className="mt-8 hidden items-end gap-3 md:flex">
          {BOARD.map((paper) => (
            <div
              key={paper}
              className={`sheet flex-1 ${paper}`}
              style={{ '--fold': '26px' } as React.CSSProperties}
            />
          ))}
        </div>
        <div className="h-8 md:hidden" />
      </div>

      <div className="flex items-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <h1 className="type-sign text-2xl">Sign in</h1>
          <p className="mt-1 text-ink-soft">Use the account your institution gave you.</p>
          <form className="mt-6 space-y-4" onSubmit={(event) => void signIn(event)}>
            <TextField
              label="Email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {error && <ErrorMessage message={error} />}
            <Button type="submit" busy={busy} className="w-full">
              {busy ? 'Signing in' : 'Sign in'}
            </Button>
          </form>
          {DEMO_ACCOUNTS.length > 0 && (
            <div className="mt-8 border-t border-line pt-4">
              <p className="text-sm text-ink-soft">Development only: fill in a seeded account</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <Button
                    key={account.email}
                    variant="secondary"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword('Password123!');
                    }}
                  >
                    {account.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
