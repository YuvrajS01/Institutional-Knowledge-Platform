import { randomUUID } from 'node:crypto';

import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AuditLogService } from '../../apps/api/src/modules/audit/audit-log.service.js';
import { DocumentsService } from '../../apps/api/src/modules/documents/documents.service.js';
import { SearchAnalyticsRepository } from '../../apps/api/src/modules/search/search-analytics.repository.js';
import { UnresolvedSearchesRepository } from '../../apps/api/src/modules/search/unresolved-searches.repository.js';
import { registerPool, requireTestDatabaseUrl } from './helpers/db.js';
import { seedInstitutionWithUsers } from './helpers/seed.js';

let pool: Pool;
let tenant: Awaited<ReturnType<typeof seedInstitutionWithUsers>>;

beforeAll(async () => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
  tenant = await seedInstitutionWithUsers(pool, ['APPROVER', 'STUDENT', 'FACULTY']);
});
afterAll(() => pool.end());

async function publish(audience: object, database: Pool = pool): Promise<string[]> {
  const approver = tenant.users[0]!.userId;
  const document = await pool.query(
    `INSERT INTO documents (institution_id, title, slug, created_by, status, document_type)
     VALUES ($1, 'Fee circular', $2, $3, 'APPROVED', 'CIRCULAR') RETURNING id`,
    [tenant.institutionId, `publish-${randomUUID()}`, approver],
  );
  const id = (document.rows[0] as { id: string }).id;
  await pool.query('INSERT INTO document_metadata (document_id, audience) VALUES ($1, $2)', [
    id,
    JSON.stringify(audience),
  ]);
  const service = new DocumentsService(database, {} as never, new AuditLogService(pool));
  const actor = { institutionId: tenant.institutionId, userId: approver, role: 'APPROVER' };
  const published = await service.transition(actor as never, id, 'PUBLISHED');
  expect(published).toMatchObject({ status: 'PUBLISHED' });
  const sent = await pool.query(
    'SELECT user_id, title, body FROM notifications WHERE entity_id = $1',
    [id],
  );
  for (const row of sent.rows) {
    expect(row).toMatchObject({ title: 'Fee circular', body: 'New circular.' });
  }
  return (sent.rows as Array<{ user_id: string }>).map((row) => row.user_id).sort();
}

describe('publishing a document', () => {
  it('tells everyone it is for, except the person publishing', async () => {
    const [, student, faculty] = tenant.users.map((user) => user.userId);
    expect(await publish({})).toEqual([student, faculty].sort());
  });

  it('never mentions a restricted document to someone who can’t open it', async () => {
    expect(await publish({ roles: ['STUDENT'] })).toEqual([tenant.users[1]!.userId]);
  });

  it('still publishes when notifying fails', async () => {
    const query = vi.fn((sql: string, params?: unknown[]) =>
      sql.includes('INTO notifications')
        ? Promise.reject(new Error('down'))
        : pool.query(sql, params),
    );
    expect(await publish({}, { query } as unknown as Pool)).toEqual([]);
  });
});

describe('search gaps', () => {
  it('counts what members report as well as searches that found nothing', async () => {
    const student = tenant.users[1]!.userId;
    const analytics = new SearchAnalyticsRepository(pool);
    await analytics.log(tenant.institutionId, student, 'bus routes', 0, 5);
    await analytics.log(tenant.institutionId, student, 'fees', 3, 5);
    await new UnresolvedSearchesRepository(pool).create(
      tenant.institutionId,
      student,
      'bus routes',
    );
    expect(await analytics.unresolvedQueries(tenant.institutionId)).toMatchObject([
      { query: 'bus routes', count: 2 },
    ]);
  });
});
