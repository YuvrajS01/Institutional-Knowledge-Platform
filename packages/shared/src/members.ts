import type { Role } from './domain.js';

export interface MemberView {
  user_id: string;
  name: string;
  email: string;
  role: Role;
  department_id: string | null;
  department: string | null;
  course: string | null;
  semester: number | null;
  joined_at: string;
}

/** What happened to one person in `POST /admin/users`. */
export interface AddMemberResult {
  email: string;
  /** `created`: new account. `added`: they already had an account and keep its password. */
  outcome: 'created' | 'added' | 'already_member' | 'invalid';
  user_id?: string;
  /** Shown once, only for a new account. */
  temporary_password?: string;
  message?: string;
}
