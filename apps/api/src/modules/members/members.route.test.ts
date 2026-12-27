import { randomUUID } from 'node:crypto';

import type { AddMemberResult } from '@ikp/shared';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  registerPool,
  requireTestDatabaseUrl,
} from '../../../../../tests/integration/helpers/db.js';
import {
  SEED_PASSWORD,
  seedInstitutionWithUsers,
} from '../../../../../tests/integration/helpers/seed.js';
import { buildApp } from '../../app.js';

let pool: Pool;
let app: FastifyInstance;
let tenant: Awaited<ReturnType<typeof seedInstitutionWithUsers>>;
let adminToken: string;

const email = () => `person-${randomUUID()}@example.edu`;

async function signIn(address: string, password = SEED_PASSWORD) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: address, password },
  });
}

async function tokenFor(address: string, password?: string): Promise<string> {
  return ((await signIn(address, password)).json() as { data: { access_token: string } }).data
    .access_token;
}

async function call(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  payload?: object,
  token = adminToken,
  institutionId = tenant.institutionId,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { authorization: `Bearer ${token}`, 'x-institution-id': institutionId },
    ...(payload && { payload }),
  });
  return { status: response.statusCode, body: response.body ? response.json() : null };
}

async function add(...users: object[]): Promise<AddMemberResult[]> {
  const { status, body } = await call('POST', '/admin/users', { users });
  expect(status).toBe(200);
  return body.data;
}

beforeAll(async () => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
  tenant = await seedInstitutionWithUsers(pool, ['INSTITUTION_ADMIN', 'APPROVER', 'STUDENT']);
  app = await buildApp({
    logger: false,
    pool,
    auth: {
      pool,
      tokenConfig: {
        secret: 'members-test-secret-0123456789-0123456789',
        accessTtlMinutes: 15,
        refreshTtlDays: 30,
      },
    },
    authRateLimit: { max: 1000, timeWindow: '1 minute' },
  });
  adminToken = await tokenFor(tenant.users[0]!.userEmail);
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('managing members', () => {
  it('is only for admins', async () => {
    for (const user of tenant.users.slice(1)) {
      const token = await tokenFor(user.userEmail);
      expect((await call('GET', '/admin/users', undefined, token)).status).toBe(403);
      const attempt = { users: [{ name: 'X', email: email(), role: 'INSTITUTION_ADMIN' }] };
      expect((await call('POST', '/admin/users', attempt, token)).status).toBe(403);
    }
  });

  it('adds someone who can sign in, and has to choose their own password', async () => {
    const address = email();
    const [result] = await add({
      name: 'Asha Rao',
      email: address.toUpperCase(),
      role: 'STUDENT',
      department_id: tenant.departmentId,
      course: 'B.Sc',
      semester: 2,
    });
    expect(result).toMatchObject({ email: address, outcome: 'created' });

    const token = await tokenFor(address, result!.temporary_password);
    const me = async (bearer: string) =>
      (await call('GET', '/auth/me', undefined, bearer)).body.data;
    expect(await me(token)).toMatchObject({
      must_change_password: true,
      memberships: [{ role: 'STUDENT', course: 'B.Sc', semester: 2 }],
    });

    const change = (current: string, next: string) =>
      call(
        'POST',
        '/auth/change-password',
        { current_password: current, new_password: next },
        token,
      );
    expect((await change('wrong', 'a good long password')).status).toBe(422);
    expect((await change(result!.temporary_password!, 'short')).status).toBe(422);
    expect((await change(result!.temporary_password!, result!.temporary_password!)).status).toBe(
      422,
    );
    const changed = await change(result!.temporary_password!, 'a good long password');
    expect(changed.status).toBe(200);
    expect(await me(changed.body.data.access_token)).toMatchObject({ must_change_password: false });
    expect((await signIn(address, result!.temporary_password)).statusCode).toBe(401);
    expect((await signIn(address, 'a good long password')).statusCode).toBe(200);
  });

  it('reports each row of a list, and adds the good ones', async () => {
    const elsewhere = await seedInstitutionWithUsers(pool, ['STUDENT']);
    const good = email();
    const results = await add(
      { name: 'Good', email: good, role: 'FACULTY' },
      { name: '', email: email(), role: 'STUDENT' },
      { name: 'Bad email', email: 'nope', role: 'STUDENT' },
      { name: 'Too much power', email: email(), role: 'PLATFORM_ADMIN' },
      { name: 'Foreign', email: email(), role: 'STUDENT', department_id: elsewhere.departmentId },
      { name: 'Again', email: good, role: 'STUDENT' },
      { name: 'Known', email: elsewhere.users[0]!.userEmail, role: 'STUDENT' },
      null as unknown as object,
    );
    expect(results.map((result) => result.outcome)).toEqual([
      'created',
      'invalid',
      'invalid',
      'invalid',
      'invalid',
      'already_member',
      'added',
      'invalid',
    ]);
    // Someone with an account elsewhere keeps their password, and it isn't revealed.
    expect(results[6]).not.toHaveProperty('temporary_password');
    expect((await signIn(elsewhere.users[0]!.userEmail)).statusCode).toBe(200);
  });

  it('lists and filters members of this institution only', async () => {
    const unique = `Zubin${randomUUID().slice(0, 8)}`;
    await add({ name: unique, email: email(), role: 'FACULTY' });
    const search = async (query: string) => (await call('GET', `/admin/users?${query}`)).body;
    expect(await search(`search=${unique}`)).toMatchObject({
      data: [{ name: unique, role: 'FACULTY' }],
      meta: { total: 1 },
    });
    expect((await search(`search=${unique}&role=STUDENT`)).data).toEqual([]);
    expect((await search('search=%25')).data).toEqual([]);

    const other = await seedInstitutionWithUsers(pool, ['INSTITUTION_ADMIN']);
    const token = await tokenFor(other.users[0]!.userEmail);
    const theirs = await call('GET', '/admin/users', undefined, token, other.institutionId);
    expect(theirs.body.meta.total).toBe(1);
    const target = `/admin/users/${tenant.users[2]!.userId}`;
    for (const [method, path] of [
      ['PATCH', target],
      ['DELETE', target],
      ['POST', `${target}/reset-password`],
    ] as const) {
      const body = method === 'PATCH' ? { semester: 1 } : undefined;
      expect((await call(method, path, body, token, other.institutionId)).status).toBe(404);
    }
  });

  it('changes role and place, and clears fields', async () => {
    const [added] = await add({ name: 'Mover', email: email(), role: 'STUDENT', course: 'B.A.' });
    const path = `/admin/users/${added!.user_id}`;
    expect((await call('PATCH', path, { role: 'APPROVER', course: null })).body.data).toMatchObject(
      { role: 'APPROVER', course: null, name: 'Mover' },
    );
    expect((await call('PATCH', path, { role: 'PLATFORM_ADMIN' })).status).toBe(403);
    expect((await call('PATCH', path, {})).status).toBe(422);
    expect((await call('PATCH', path, { department_id: randomUUID() })).status).toBe(422);
  });

  it('stops admins from locking themselves out', async () => {
    const self = `/admin/users/${tenant.users[0]!.userId}`;
    expect((await call('PATCH', self, { role: 'STUDENT' })).status).toBe(403);
    expect((await call('DELETE', self)).status).toBe(403);
    expect((await call('POST', `${self}/reset-password`)).status).toBe(403);
  });

  it('protects platform admins', async () => {
    const mixed = await seedInstitutionWithUsers(pool, ['INSTITUTION_ADMIN', 'PLATFORM_ADMIN']);
    const token = await tokenFor(mixed.users[0]!.userEmail);
    const target = `/admin/users/${mixed.users[1]!.userId}`;
    const as = (method: 'PATCH' | 'DELETE' | 'POST', path: string, body?: object) =>
      call(method, path, body, token, mixed.institutionId);
    expect((await as('PATCH', target, { role: 'STUDENT' })).status).toBe(403);
    expect((await as('DELETE', target)).status).toBe(403);
    expect((await as('POST', `${target}/reset-password`)).status).toBe(403);
  });

  it('removes access at once, and records who did what', async () => {
    const address = email();
    const [added] = await add({ name: 'Leaver', email: address, role: 'STUDENT' });
    const token = await tokenFor(address, added!.temporary_password);
    expect((await call('GET', '/documents', undefined, token)).status).not.toBe(403);
    expect((await call('DELETE', `/admin/users/${added!.user_id}`)).status).toBe(204);
    expect((await call('GET', '/bookmarks', undefined, token)).status).toBe(403);

    const log = await call('GET', '/admin/audit-logs?entity_type=user&action=member.removed');
    expect(log.body.data[0]).toMatchObject({
      actor_name: 'Test Student',
      entity_id: added!.user_id,
      metadata: { name: 'Leaver' },
    });
  });

  it('resets a password and signs the person out', async () => {
    const student = tenant.users[2]!;
    const session = (await signIn(student.userEmail)).json() as { data: { refresh_token: string } };
    const reset = await call('POST', `/admin/users/${student.userId}/reset-password`);
    expect(reset.status).toBe(200);
    const refresh = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refresh_token: session.data.refresh_token },
    });
    expect(refresh.statusCode).toBe(401);
    expect((await signIn(student.userEmail)).statusCode).toBe(401);
    const password = reset.body.data.temporary_password as string;
    expect((await signIn(student.userEmail, password)).statusCode).toBe(200);
  });

  it('won’t reset a password that also opens another institution', async () => {
    const elsewhere = await seedInstitutionWithUsers(pool, ['INSTITUTION_ADMIN']);
    const [shared] = await add({
      name: 'Shared',
      email: elsewhere.users[0]!.userEmail,
      role: 'STUDENT',
    });
    const reset = await call('POST', `/admin/users/${shared!.user_id}/reset-password`);
    expect(reset.status).toBe(409);
    expect((await signIn(elsewhere.users[0]!.userEmail)).statusCode).toBe(200);
  });
});
