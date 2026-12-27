'use client';

import type { ReactNode } from 'react';

import { ButtonLink } from '../../components/ui/button';
import { EmptyState, LoadingRows } from '../../components/ui/feedback';
import { useAuth } from '../../lib/auth-context';

/** Hides staff screens from members. The API enforces the same rule on every request. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const { me, can } = useAuth();
  if (!me) return <LoadingRows />;
  if (!can('document.create')) {
    return (
      <EmptyState
        title="This area is for staff who publish documents"
        action={<ButtonLink href="/">Go to home</ButtonLink>}
      >
        If you should have access, ask your institution’s admin to change your role.
      </EmptyState>
    );
  }
  return children;
}
