import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { TenantRepository } from '../../infrastructure/db/tenant-repository.js';

export interface DocumentMetadataUpdateInput {
  academic_year?: string | null;
  course?: string | null;
  semester?: number | null;
  audience?: Record<string, unknown> | null;
  tags?: string[];
  extracted_dates?: unknown[];
  extra?: Record<string, unknown> | null;
}

export interface DocumentMetadataRow {
  id: string;
  document_id: string;
  academic_year: string | null;
  course: string | null;
  semester: number | null;
  audience: Record<string, unknown>;
  tags: unknown[];
  extracted_dates: unknown[];
  extra: Record<string, unknown>;
}

/**
 * Metadata is document-owned; the institution scope is required for
 * consistency with the tenant pattern even though the row is reached via the
 * document id (validated by the caller against the tenant).
 */
export class DocumentMetadataRepository extends TenantRepository {
  constructor(pool: DbPool) {
    super(pool);
  }

  async create(
    documentId: string,
    institutionId: string,
    input: DocumentMetadataUpdateInput = {},
  ): Promise<void> {
    this.tenantId(institutionId);
    await this.pool.query(
      `INSERT INTO document_metadata (document_id, academic_year, course, semester, audience, tags, extracted_dates, extra)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        documentId,
        input.academic_year ?? null,
        input.course ?? null,
        input.semester ?? null,
        input.audience ?? {},
        JSON.stringify(input.tags ?? []),
        JSON.stringify(input.extracted_dates ?? []),
        input.extra ?? {},
      ],
    );
  }

  /** Changes only the fields given: `undefined` leaves a field alone, `null` clears it. */
  async update(
    documentId: string,
    institutionId: string,
    input: DocumentMetadataUpdateInput,
  ): Promise<void> {
    this.tenantId(institutionId);
    const values: Record<string, unknown> = {
      academic_year: input.academic_year,
      course: input.course,
      semester: input.semester,
      audience: input.audience === null ? {} : input.audience,
      tags: input.tags && JSON.stringify(input.tags),
      extracted_dates: input.extracted_dates && JSON.stringify(input.extracted_dates),
      extra: input.extra === null ? {} : input.extra,
    };
    const changes = Object.entries(values).filter(([, value]) => value !== undefined);
    if (changes.length === 0) return;
    await this.pool.query(
      `UPDATE document_metadata
       SET ${changes.map(([column], index) => `${column} = $${index + 2}`).join(', ')}, updated_at = now()
       WHERE document_id = $1`,
      [documentId, ...changes.map(([, value]) => value)],
    );
  }

  async findByDocumentId(
    institutionId: string,
    documentId: string,
  ): Promise<DocumentMetadataRow | null> {
    this.tenantId(institutionId);
    const result = await this.pool.query(
      `SELECT id, document_id, academic_year, course, semester, audience, tags, extracted_dates, extra
       FROM document_metadata
       WHERE document_id = $1`,
      [documentId],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id as string,
      document_id: row.document_id as string,
      academic_year: (row.academic_year as string | null) ?? null,
      course: (row.course as string | null) ?? null,
      semester: (row.semester as number | null) ?? null,
      audience: (row.audience as Record<string, unknown>) ?? {},
      tags: (row.tags as unknown[]) ?? [],
      extracted_dates: (row.extracted_dates as unknown[]) ?? [],
      extra: (row.extra as Record<string, unknown>) ?? {},
    };
  }
}
