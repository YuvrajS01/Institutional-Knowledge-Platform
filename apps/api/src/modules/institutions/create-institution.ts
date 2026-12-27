import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { hashPassword } from '../auth/password.js';
import { MembersRepository, type MemberPlacement } from '../members/members.repository.js';
import { temporaryPassword } from '../members/members.service.js';

export interface NewInstitution {
  name: string;
  slug: string;
  timezone: string;
  adminName: string;
  adminEmail: string;
}

/** Returns the admin's temporary password, or null if they already had an account. */
export async function createInstitution(
  pool: DbPool,
  input: NewInstitution,
): Promise<{ institutionId: string; password: string | null }> {
  const inserted = await pool.query(
    `INSERT INTO institutions (name, slug, timezone) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [input.name, input.slug, input.timezone],
  );
  const institutionId = (inserted.rows[0] as { id: string } | undefined)?.id;
  if (!institutionId) {
    throw new Error(`An institution with the short name "${input.slug}" already exists.`);
  }

  const members = new MembersRepository(pool);
  const admin: MemberPlacement = {
    role: 'INSTITUTION_ADMIN',
    department_id: null,
    course: null,
    semester: null,
  };
  const existing = await members.findUserIdByEmail(input.adminEmail);
  if (existing) {
    await members.addExisting(institutionId, existing, admin);
    return { institutionId, password: null };
  }
  const password = temporaryPassword();
  await members.createWithAccount(
    institutionId,
    {
      name: input.adminName,
      email: input.adminEmail,
      passwordHash: await hashPassword(password),
    },
    admin,
  );
  return { institutionId, password };
}
