'use client';

import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { ErrorMessage, LoadingRows, PageHeader } from '../../components/ui/feedback';
import { TextField } from '../../components/ui/field';
import { useToast } from '../../components/ui/toast';
import { authed, errorMessage } from '../../lib/api';
import { getSession, setSession } from '../../lib/auth';
import { useAuth } from '../../lib/auth-context';
import { ROLE_LABELS } from '../../lib/format';

export default function AccountPage() {
  const { me, membership, passwordChanged } = useAuth();
  const showToast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    if (form.get('next') !== form.get('again')) {
      setError('The two new passwords are different. Type them again.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const tokens = await authed<{ access_token: string; refresh_token: string }>(
        '/auth/change-password',
        {
          method: 'POST',
          body: { current_password: form.get('current'), new_password: form.get('next') },
        },
      );
      setSession({
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        institutionId: getSession()!.institutionId,
      });
      element.reset();
      passwordChanged();
      showToast('Password changed');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  if (!me) return <LoadingRows />;
  return (
    <div className="max-w-md">
      <PageHeader title={me.must_change_password ? 'Choose your own password' : 'Your account'}>
        {me.must_change_password
          ? 'You signed in with a temporary password. Choose one only you know to continue.'
          : `${me.name}, ${me.email}${membership ? `, ${ROLE_LABELS[membership.role]}` : ''}`}
      </PageHeader>
      <form className="space-y-4" onSubmit={(event) => void changePassword(event)}>
        {!me.must_change_password && <h2 className="type-sign text-xl">Change your password</h2>}
        <TextField
          label={me.must_change_password ? 'Temporary password' : 'Current password'}
          name="current"
          type="password"
          required
          autoComplete="current-password"
        />
        <TextField
          label="New password"
          name="next"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          hint="At least 10 characters. This signs you out on your other devices."
        />
        <TextField
          label="New password again"
          name="again"
          type="password"
          required
          autoComplete="new-password"
        />
        {error && <ErrorMessage message={error} />}
        <Button type="submit" busy={busy}>
          Change password
        </Button>
      </form>
    </div>
  );
}
