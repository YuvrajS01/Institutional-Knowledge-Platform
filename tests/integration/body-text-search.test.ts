import { createHash, randomUUID } from 'node:crypto';

import { DisabledEmbeddingProvider } from '@ikp/processing';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HybridSearchService } from '../../apps/api/src/modules/search/hybrid-search.service.js';
import { registerPool, requireTestDatabaseUrl } from './helpers/db.js';
import { seedIdentity, type SeedIdentity } from './helpers/seed.js';

let pool: Pool;
let identity: SeedIdentity;
let search: HybridSearchService;

/** Adds a published document. Each entry of `versions` is one version's passages. */
async function publish(title: string, versions: string[][]): Promise<string> {
  const suffix = randomUUID();
  const document = await pool.query(
    `INSERT INTO documents (institution_id, title, slug, created_by, status, published_at)
     VALUES ($1, $2, $3, $4, 'PUBLISHED', now()) RETURNING id`,
    [identity.institutionId, title, `body-${suffix}`, identity.userId],
  );
  const id = (document.rows[0] as { id: string }).id;
  await pool.query('INSERT INTO document_metadata (document_id) VALUES ($1)', [id]);
  for (const [index, passages] of versions.entries()) {
    const version = await pool.query(
      `INSERT INTO document_versions
         (document_id, version_number, storage_key, mime_type, size_bytes, sha256, created_by)
       VALUES ($1, $2, $3, 'application/pdf', 1, $4, $5) RETURNING id`,
      [
        id,
        index + 1,
        `test/${suffix}/${index}`,
        createHash('sha256').update(`${suffix}${index}`).digest('hex'),
        identity.userId,
      ],
    );
    const versionId = (version.rows[0] as { id: string }).id;
    for (const [chunk, content] of passages.entries()) {
      await pool.query(
        `INSERT INTO document_chunks (document_version_id, page_number, chunk_index, content, token_count)
         VALUES ($1, $2, $3, $4, 10)`,
        [versionId, chunk + 1, chunk, content],
      );
    }
    await pool.query('UPDATE documents SET current_version_id = $2 WHERE id = $1', [id, versionId]);
  }
  return id;
}

beforeAll(async () => {
  pool = new Pool({ connectionString: requireTestDatabaseUrl() });
  registerPool(pool);
  identity = await seedIdentity(pool, { role: 'STUDENT' });
  search = new HybridSearchService(pool, { embeddingProvider: new DisabledEmbeddingProvider() });
});

afterAll(() => pool.end());

describe('searching the text of documents, without an embedding model', () => {
  it('finds words that are only inside the document, and shows where', async () => {
    const id = await publish('Notice 14 of 2027', [
      [
        'General instructions for the campus.',
        'Vehicles need a parking sticker from the gate office.',
      ],
    ]);
    const [first, ...rest] = await search.search(identity.institutionId, 'parking stickers');
    expect(first).toMatchObject({ document_id: id, page_number: 2 });
    expect(first!.snippet).toContain('parking sticker');
    expect(first!.content).toContain('gate office');
    expect(rest).toEqual([]);
  });

  it('matches the start of longer words', async () => {
    const id = await publish('Revaluation of examination papers', [['Apply at the counter.']]);
    const results = await search.search(identity.institutionId, 'exam papers');
    expect(results.map((result) => result.document_id)).toContain(id);
  });

  it('ignores text from an older version', async () => {
    await publish('Canteen timings', [
      ['Open until midnight on weekdays.'],
      ['Closed for repair.'],
    ]);
    expect(await search.search(identity.institutionId, 'open midnight weekdays')).toEqual([]);
  });

  it('returns nothing when most of the words are missing', async () => {
    expect(await search.search(identity.institutionId, 'parking rules for helicopters')).toEqual(
      [],
    );
  });

  it('copes with punctuation and search syntax in the query', async () => {
    for (const query of [`'; DROP TABLE x; --`, 'a & | !', `it's "quoted" \\ 50%`, ':*', '???']) {
      await expect(search.search(identity.institutionId, query)).resolves.toBeInstanceOf(Array);
    }
  });
});
