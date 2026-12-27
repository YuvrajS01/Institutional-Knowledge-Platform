import type { Role } from '@ikp/shared';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  registerPool,
  requireTestDatabaseUrl,
} from '../../../../../tests/integration/helpers/db.js';
import {
  SEED_PASSWORD,
  seedInstitutionWithUsers,
  type SeedIdentity,
} from '../../../../../tests/integration/helpers/seed.js';
import { buildApp } from '../../app.js';
import {
  createS3ObjectStorage,
  ensureStorageBucket,
  type S3ObjectStorageConfig,
} from '../../infrastructure/storage/s3-object-storage.js';
import { DocumentsRepository } from '../../modules/documents/documents.repository.js';
import { HybridSearchService } from '../../modules/search/hybrid-search.service.js';
import { PermissionAwareRetrievalService } from '../../modules/search/permission-aware-retrieval.service.js';
import { VectorSearchRepository } from '../../modules/search/vector-search.repository.js';
import { canViewDocument, SYSTEM_VIEWER, type DocumentViewer } from './document-access.js';

const STORAGE_CONFIG: S3ObjectStorageConfig = {
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  bucket: process.env.S3_BUCKET ?? 'institutional-documents',
  accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin',
  secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
};

const ROLES: Role[] = ['STUDENT', 'STUDENT', 'FACULTY', 'DEPARTMENT_ADMIN', 'APPROVER'];

let pool: Pool;
let app: Awaited<ReturnType<typeof buildApp>>;
let institutionId: string;
let departmentId: string;
let users: SeedIdentity[];
let tokens: string[];
let viewers: DocumentViewer[];
const [INSIDER, OUTSIDER, FACULTY, DEPT_ADMIN, APPROVER] = [0, 1, 2, 3, 4] as const;

async function call(who: number, method: 'GET' | 'POST' | 'PATCH', path: string, payload?: object) {
  return app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { authorization: `Bearer ${tokens[who]}`, 'x-institution-id': institutionId },
    payload,
  });
}

async function insertDocument(
  title: string,
  audience: unknown,
  options: { status?: string; createdBy?: number } = {},
): Promise<string> {
  const { status = 'PUBLISHED', createdBy = APPROVER } = options;
  const result = await pool.query(
    `INSERT INTO documents (institution_id, title, slug, document_type, status, created_by, published_at)
     VALUES ($1, $2, gen_random_uuid()::text, 'NOTICE', $3, $4, now()) RETURNING id`,
    [institutionId, title, status, users[createdBy]!.userId],
  );
  const id = result.rows[0].id as string;
  await pool.query(
    `INSERT INTO document_metadata (document_id, audience, extracted_dates) VALUES ($1, $2, $3)`,
    [
      id,
      JSON.stringify(audience),
      JSON.stringify([{ raw: '1 June 2031', isoDate: '2031-06-01', label: title }]),
    ],
  );
  const version = await pool.query(
    `INSERT INTO document_versions
       (document_id, version_number, storage_key, mime_type, size_bytes, sha256, created_by)
     VALUES ($1, 1, $2, 'application/pdf', 8, 'x', $3) RETURNING id`,
    [id, `${institutionId}/documents/${id}/v1/original.pdf`, users[createdBy]!.userId],
  );
  await pool.query('UPDATE documents SET current_version_id = $2 WHERE id = $1', [
    id,
    version.rows[0].id,
  ]);
  await pool.query(
    `INSERT INTO document_chunks (document_version_id, chunk_index, content, token_count, embedding)
     VALUES ($1, 0, $2, 5, $3::vector)`,
    [version.rows[0].id, title, `[${Array(1024).fill(0.1).join(',')}]`],
  );
  return id;
}

beforeAll(async () => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
  await ensureStorageBucket(STORAGE_CONFIG);
  const tenant = await seedInstitutionWithUsers(pool, ROLES);
  institutionId = tenant.institutionId;
  users = tenant.users;
  const department = await pool.query(
    `INSERT INTO departments (institution_id, name, code) VALUES ($1, 'Physics', 'PHY') RETURNING id`,
    [institutionId],
  );
  departmentId = department.rows[0].id as string;
  await pool.query(
    `UPDATE institution_memberships SET department_id = $2, course = 'B.Tech', semester = 3
     WHERE user_id = $1`,
    [users[INSIDER]!.userId, departmentId],
  );
  viewers = users.map((user, index) => ({
    userId: user.userId,
    role: ROLES[index]!,
    departmentId: index === INSIDER ? departmentId : null,
    course: index === INSIDER ? 'B.Tech' : null,
    semester: index === INSIDER ? 3 : null,
  }));

  app = await buildApp({
    logger: false,
    pool,
    auth: {
      pool,
      tokenConfig: {
        secret: 'document-access-test-secret-0123456789-0123456789',
        accessTtlMinutes: 15,
        refreshTtlDays: 30,
      },
    },
    authRateLimit: { max: 1000, timeWindow: '1 minute' },
    storage: createS3ObjectStorage(STORAGE_CONFIG),
  });
  tokens = await Promise.all(
    users.map(async (user) => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: user.userEmail, password: SEED_PASSWORD },
      });
      return response.json().data.access_token as string;
    }),
  );
});

afterAll(async () => {
  await app.close();
});

describe('document audience', () => {
  it('gives the same answer in a query as for a loaded document', async () => {
    const audiences: unknown[] = [
      {},
      { roles: [] },
      { roles: null },
      { roles: ['STUDENT'] },
      { roles: ['FACULTY', 'DEPARTMENT_ADMIN'] },
      { courses: ['b.tech'] },
      { courses: ['MBA'] },
      { semesters: [3, 4] },
      { semesters: [33] },
      { departments: [departmentId] },
      { departments: ['00000000-0000-4000-8000-000000000000'] },
      { roles: ['FACULTY'], semesters: [3] },
      { roles: 'STUDENT' },
    ];
    const documents = await Promise.all(
      audiences.map(async (audience, index) => ({
        audience,
        created_by: users[index % 2 === 0 ? APPROVER : DEPT_ADMIN]!.userId,
        id: await insertDocument(`Paritycheck ${index}`, audience, {
          createdBy: index % 2 === 0 ? APPROVER : DEPT_ADMIN,
        }),
      })),
    );
    const repository = new DocumentsRepository(pool);
    const vectors = new VectorSearchRepository(pool);
    for (const viewer of viewers) {
      const expected = documents
        .filter((document) =>
          canViewDocument(viewer, { ...document, status: 'PUBLISHED' }, document.audience),
        )
        .map(({ id }) => id)
        .sort();
      const listed = await repository.list(institutionId, {
        search: 'Paritycheck',
        viewer,
        limit: 100,
        offset: 0,
      });
      expect(listed.map(({ id }) => id).sort()).toEqual(expected);
      expect(await repository.listCount(institutionId, { search: 'Paritycheck', viewer })).toBe(
        expected.length,
      );
      const chunks = await vectors.searchByEmbedding(institutionId, Array(1024).fill(0.1), {
        viewer,
        limit: 100,
      });
      const ids = new Set(documents.map(({ id }) => id));
      expect(
        chunks
          .map((chunk) => chunk.document_id)
          .filter((id) => ids.has(id))
          .sort(),
      ).toEqual(expected);
    }
  });

  it('hides restricted documents when a caller does not say who is asking', async () => {
    const open = await insertDocument('Defaultcheck open', {});
    const restricted = await insertDocument('Defaultcheck restricted', { roles: ['STUDENT'] });
    const hybrid = new HybridSearchService(pool);
    const ids = async (viewer?: typeof SYSTEM_VIEWER) =>
      (await hybrid.search(institutionId, 'Defaultcheck', { viewer, limit: 100 })).map(
        (result) => result.document_id,
      );
    expect(await ids()).toContain(open);
    expect(await ids()).not.toContain(restricted);
    expect(await ids(SYSTEM_VIEWER)).toContain(restricted);
  });

  it('is enforced by every way of reaching a document', async () => {
    const id = await insertDocument('Reachcheck restricted', { semesters: [3] });
    const open = await insertDocument('Reachcheck open', {});
    const reaches = async (who: number) => {
      const search = await call(who, 'GET', '/search?q=Reachcheck&limit=100');
      const list = await call(who, 'GET', '/documents?search=Reachcheck');
      const dates = await call(who, 'GET', '/dates?from=2031-01-01&limit=100');
      const related = await call(who, 'GET', `/documents/${open}/related?limit=20`);
      const answers = await new PermissionAwareRetrievalService(pool).retrieve(
        { ...viewers[who]!, institutionId },
        'Reachcheck',
        { limit: 100 },
      );
      const has = (rows: Array<Record<string, unknown>>, key: string) =>
        rows.some((row) => row[key] === id);
      return {
        detail: (await call(who, 'GET', `/documents/${id}`)).statusCode === 200,
        file: (await call(who, 'GET', `/documents/${id}/file`)).statusCode === 200,
        versions: (await call(who, 'GET', `/documents/${id}/versions`)).statusCode === 200,
        processing:
          (await call(who, 'GET', `/documents/${id}/processing-status`)).statusCode === 200,
        share: (await call(who, 'POST', `/documents/${id}/share`)).statusCode === 200,
        bookmark: (await call(who, 'POST', '/bookmarks', { document_id: id })).statusCode === 201,
        search: has(search.json().data.results, 'document_id'),
        list: has(list.json().data, 'id'),
        dates: has(dates.json().data, 'source_document_id'),
        related: has(related.json().data, 'document_id'),
        answers: answers.some((result) => result.document_id === id),
      };
    };
    const all = (value: boolean) =>
      Object.fromEntries(
        'detail file versions processing share bookmark search list dates related answers'
          .split(' ')
          .map((key) => [key, value]),
      );
    expect(await reaches(INSIDER)).toEqual(all(true));
    expect(await reaches(APPROVER)).toEqual(all(true));
    expect(await reaches(OUTSIDER)).toEqual(all(false));
    expect(await reaches(FACULTY)).toEqual(all(false));

    // Narrowing the audience takes a saved document away again; `null` reopens it to everyone.
    await call(APPROVER, 'PATCH', `/documents/${id}`, { audience: { roles: ['FACULTY'] } });
    const saved = (await call(INSIDER, 'GET', '/bookmarks')).json().data;
    expect(saved.map((row: { document_id: string }) => row.document_id)).not.toContain(id);
    await call(APPROVER, 'PATCH', `/documents/${id}`, { audience: null });
    expect(await reaches(OUTSIDER)).toEqual(all(true));
  });

  it('never names a replacement the reader cannot open', async () => {
    const old = await insertDocument('Old rules', {});
    const draft = await insertDocument('Secret draft', {}, { status: 'DRAFT' });
    const replacement = await insertDocument('Faculty rules', { roles: ['FACULTY'] });
    const supersede = (by: string) =>
      call(APPROVER, 'POST', `/documents/${old}/supersede`, { superseded_by_document_id: by });
    expect((await supersede(draft)).statusCode).toBe(409);
    expect((await supersede(replacement)).statusCode).toBe(200);
    const asStudent = (await call(INSIDER, 'GET', `/documents/${old}`)).json().data;
    expect(asStudent.status).toBe('SUPERSEDED');
    expect(asStudent.superseded_by).toBeNull();
    const asFaculty = (await call(FACULTY, 'GET', `/documents/${old}`)).json().data;
    expect(asFaculty.superseded_by).toEqual({ id: replacement, title: 'Faculty rules' });
  });

  it('refuses an audience it does not understand', async () => {
    const create = (audience: object) =>
      call(DEPT_ADMIN, 'POST', '/documents', { title: 'A', mime_type: 'text/plain', audience });
    expect((await create({ role: ['STUDENT'] })).statusCode).toBe(422);
    expect((await create({ roles: ['STUDENTS'] })).statusCode).toBe(422);
    expect((await create({ departments: [departmentId] })).statusCode).toBe(201);
  });

  it('stops an uploader changing a document after submitting it', async () => {
    const id = await insertDocument('Own notice', {}, { createdBy: DEPT_ADMIN });
    const edit = (who: number) =>
      call(who, 'PATCH', `/documents/${id}`, { audience: { roles: ['FACULTY'] } });
    expect((await edit(DEPT_ADMIN)).statusCode).toBe(403);
    expect((await edit(APPROVER)).statusCode).toBe(200);
  });
});

describe('GET /documents/:id/file', () => {
  it('links to the uploaded file, with a safe name and type', async () => {
    const created = await call(DEPT_ADMIN, 'POST', '/documents', {
      title: 'Exam “Form” / 2031',
      mime_type: 'application/pdf',
      tags: ['exam'],
    });
    const { id } = created.json().data.document;
    expect((await call(DEPT_ADMIN, 'GET', `/documents/${id}/file`)).statusCode).toBe(404);
    await fetch(created.json().data.upload.upload_url, {
      method: 'PUT',
      headers: { 'content-type': 'application/pdf' },
      body: 'the file',
    });
    await call(DEPT_ADMIN, 'POST', `/documents/${id}/upload-complete`);

    // Still a draft: the uploader and approvers can open it, readers can't tell it exists.
    expect((await call(APPROVER, 'GET', `/documents/${id}/file`)).statusCode).toBe(200);
    expect((await call(INSIDER, 'GET', `/documents/${id}/file`)).statusCode).toBe(404);
    expect((await call(INSIDER, 'GET', `/documents/${id}/versions`)).statusCode).toBe(404);

    const inline = await call(DEPT_ADMIN, 'GET', `/documents/${id}/file`);
    expect(inline.headers['cache-control']).toBe('no-store');
    const shown = await fetch(inline.json().data.url);
    expect(await shown.text()).toBe('the file');
    expect(shown.headers.get('content-type')).toBe('application/pdf');
    expect(shown.headers.get('content-disposition')).toBe('inline; filename="exam-form-2031.pdf"');

    const download = await call(DEPT_ADMIN, 'GET', `/documents/${id}/file?download=true`);
    const saved = await fetch(download.json().data.url);
    expect(saved.headers.get('content-disposition')).toMatch(/^attachment/);

    const detail = (await call(DEPT_ADMIN, 'GET', `/documents/${id}`)).json().data;
    expect(detail.file).toMatchObject({ name: 'exam-form-2031.pdf', size_bytes: 8 });
    expect(detail.metadata.tags).toEqual(['exam']);
  });

  it('does not cross institutions', async () => {
    const id = await insertDocument('Tenant file', {});
    const other = await seedInstitutionWithUsers(pool, ['INSTITUTION_ADMIN']);
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: other.users[0]!.userEmail, password: SEED_PASSWORD },
    });
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/documents/${id}/file`,
      headers: {
        authorization: `Bearer ${login.json().data.access_token}`,
        'x-institution-id': other.institutionId,
      },
    });
    expect(response.statusCode).toBe(404);
  });
});
