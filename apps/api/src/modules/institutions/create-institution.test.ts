import { randomUUID } from 'node:crypto';

import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  registerPool,
  requireTestDatabaseUrl,
} from '../../../../../tests/integration/helpers/db.js';
import { createInstitution } from './create-institution.js';

let pool: Pool;
beforeAll(() => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
});
afterAll(() => pool.end());

describe('createInstitution', () => {
  it('creates an institution with one admin, who must choose a password', async () => {
    const input = {
      name: 'New College',
      slug: `new-${randomUUID()}`,
      timezone: 'Asia/Kolkata',
      adminName: 'First Admin',
      adminEmail: `${randomUUID()}@example.edu`,
    };
    const { institutionId, password } = await createInstitution(pool, input);
    expect(password).toHaveLength(14);
    const members = await pool.query(
      `SELECT m.role, u.email, u.must_change_password FROM institution_memberships m
       JOIN users u ON u.id = m.user_id WHERE m.institution_id = $1`,
      [institutionId],
    );
    expect(members.rows).toEqual([
      { role: 'INSTITUTION_ADMIN', email: input.adminEmail, must_change_password: true },
    ]);

    await expect(createInstitution(pool, input)).rejects.toThrow('already exists');
    const second = await createInstitution(pool, { ...input, slug: `new-${randomUUID()}` });
    expect(second.password).toBeNull();
  });
});
