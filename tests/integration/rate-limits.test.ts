import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp, parseTrustProxy } from '../../apps/api/src/app.js';
import { registerPool, requireTestDatabaseUrl } from './helpers/db.js';
import { SEED_PASSWORD, seedInstitutionWithUsers } from './helpers/seed.js';

let pool: Pool;
let app: Awaited<ReturnType<typeof buildApp>>;
let tenant: Awaited<ReturnType<typeof seedInstitutionWithUsers>>;

const signIn = (email: string, password: string, headers = {}) =>
  app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password }, headers });

beforeAll(async () => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
  tenant = await seedInstitutionWithUsers(pool, ['STUDENT', 'STUDENT']);
  app = await buildApp({
    logger: false,
    pool,
    auth: {
      pool,
      tokenConfig: {
        secret: 'rate-limit-test-secret-0123456789-012345',
        accessTtlMinutes: 15,
        refreshTtlDays: 30,
      },
    },
  });
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe('rate limits on a shared campus address', () => {
  it('lets one person search without using up everyone else’s searches', async () => {
    const tokens = await Promise.all(
      tenant.users.map(async (user) => {
        const response = await signIn(user.userEmail, SEED_PASSWORD);
        return (response.json() as { data: { access_token: string } }).data.access_token;
      }),
    );
    const search = async (token: string) =>
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/search?q=fees',
          headers: {
            authorization: `Bearer ${token}`,
            'x-institution-id': tenant.institutionId,
          },
        })
      ).statusCode;
    for (let i = 0; i < 60; i++) expect(await search(tokens[0]!)).toBe(200);
    expect(await search(tokens[0]!)).toBe(429);
    expect(await search(tokens[1]!)).toBe(200);
  });

  it('stops password guessing for one account, whatever address it claims to come from', async () => {
    const target = tenant.users[0]!.userEmail;
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const headers = { 'x-forwarded-for': `203.0.113.${i}` };
      statuses.push(
        (await signIn(i % 2 ? target : ` ${target.toUpperCase()}`, 'x', headers)).statusCode,
      );
    }
    expect(statuses.at(-1)).toBe(429);
    expect((await signIn(tenant.users[1]!.userEmail, SEED_PASSWORD)).statusCode).toBe(200);
  });
});

describe('parseTrustProxy', () => {
  it('trusts nobody unless told to', () => {
    expect(parseTrustProxy()).toBe(false);
    expect(parseTrustProxy(' ')).toBe(false);
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('10.0.0.1, 10.0.0.2')).toEqual(['10.0.0.1', '10.0.0.2']);
  });
});
