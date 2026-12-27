import type { Role } from '@ikp/shared';

import type { DbPool } from '../../infrastructure/db/db-pool.js';
import { TenantRepository } from '../../infrastructure/db/tenant-repository.js';

export interface MemberRow {
  user_id: string;
  name: string;
  email: string;
  role: Role;
  department_id: string | null;
  department: string | null;
  course: string | null;
  semester: number | null;
  joined_at: Date;
}

export interface MemberPlacement {
  role: Role;
  department_id: string | null;
  course: string | null;
  semester: number | null;
}

export interface MemberFilter {
  search?: string;
  role?: Role;
  department_id?: string;
  limit: number;
  offset: number;
}

const COLUMNS = `m.user_id, u.name, u.email, m.role, m.department_id, d.name AS department,
  m.course, m.semester, m.created_at AS joined_at`;
const TABLES = `institution_memberships m
  JOIN users u ON u.id = m.user_id
  LEFT JOIN departments d ON d.id = m.department_id`;

export class MembersRepository extends TenantRepository {
  constructor(pool: DbPool) {
    super(pool);
  }

  async list(
    institutionId: string,
    filter: MemberFilter,
  ): Promise<{ rows: MemberRow[]; total: number }> {
    const params: unknown[] = [this.tenantId(institutionId)];
    const bind = (value: unknown) => `$${params.push(value)}`;
    const where = [this.tenantCondition('m', 1)];
    if (filter.search) {
      const pattern = bind(`%${filter.search.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(u.name ILIKE ${pattern} OR u.email ILIKE ${pattern})`);
    }
    if (filter.role) where.push(`m.role = ${bind(filter.role)}`);
    if (filter.department_id) where.push(`m.department_id = ${bind(filter.department_id)}`);
    const matching = `FROM ${TABLES} WHERE ${where.join(' AND ')}`;

    const count = await this.pool.query(`SELECT count(*)::int AS total ${matching}`, [...params]);
    const rows = await this.pool.query(
      `SELECT ${COLUMNS} ${matching} ORDER BY lower(u.name), u.id
       LIMIT ${bind(filter.limit)} OFFSET ${bind(filter.offset)}`,
      params,
    );
    return {
      rows: rows.rows as unknown as MemberRow[],
      total: (count.rows[0] as { total: number }).total,
    };
  }

  async find(institutionId: string, userId: string): Promise<MemberRow | null> {
    const result = await this.pool.query(
      `SELECT ${COLUMNS} FROM ${TABLES} WHERE m.institution_id = $1 AND m.user_id = $2`,
      [this.tenantId(institutionId), userId],
    );
    return (result.rows[0] as unknown as MemberRow | undefined) ?? null;
  }

  async findUserIdByEmail(email: string): Promise<string | null> {
    const result = await this.pool.query('SELECT id FROM users WHERE lower(email) = lower($1)', [
      email,
    ]);
    return (result.rows[0] as { id: string } | undefined)?.id ?? null;
  }

  /** Creates the account and its membership together. Null if the email is already in use. */
  async createWithAccount(
    institutionId: string,
    account: { name: string; email: string; passwordHash: string },
    placement: MemberPlacement,
  ): Promise<string | null> {
    const result = await this.pool.query(
      `WITH account AS (
         INSERT INTO users (name, email, password_hash, must_change_password)
         VALUES ($2, $3, $4, true)
         ON CONFLICT (lower(email)) DO NOTHING
         RETURNING id
       )
       INSERT INTO institution_memberships
         (institution_id, user_id, role, department_id, course, semester)
       SELECT $1, id, $5, $6, $7, $8 FROM account
       RETURNING user_id`,
      [
        this.tenantId(institutionId),
        account.name,
        account.email,
        account.passwordHash,
        placement.role,
        placement.department_id,
        placement.course,
        placement.semester,
      ],
    );
    return (result.rows[0] as { user_id: string } | undefined)?.user_id ?? null;
  }

  /** Adds an existing account to the institution. False if it was already a member. */
  async addExisting(
    institutionId: string,
    userId: string,
    placement: MemberPlacement,
  ): Promise<boolean> {
    const result = await this.pool.query(
      `INSERT INTO institution_memberships
         (institution_id, user_id, role, department_id, course, semester)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (institution_id, user_id) DO NOTHING`,
      [
        this.tenantId(institutionId),
        userId,
        placement.role,
        placement.department_id,
        placement.course,
        placement.semester,
      ],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async update(institutionId: string, userId: string, placement: MemberPlacement): Promise<void> {
    await this.pool.query(
      `UPDATE institution_memberships
       SET role = $3, department_id = $4, course = $5, semester = $6
       WHERE institution_id = $1 AND user_id = $2`,
      [
        this.tenantId(institutionId),
        userId,
        placement.role,
        placement.department_id,
        placement.course,
        placement.semester,
      ],
    );
  }

  async remove(institutionId: string, userId: string): Promise<void> {
    await this.pool.query(
      'DELETE FROM institution_memberships WHERE institution_id = $1 AND user_id = $2',
      [this.tenantId(institutionId), userId],
    );
  }

  async belongsElsewhere(institutionId: string, userId: string): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT 1 FROM institution_memberships WHERE user_id = $2 AND institution_id <> $1 LIMIT 1',
      [this.tenantId(institutionId), userId],
    );
    return result.rows.length > 0;
  }

  async departmentIds(institutionId: string): Promise<Set<string>> {
    const result = await this.pool.query('SELECT id FROM departments WHERE institution_id = $1', [
      this.tenantId(institutionId),
    ]);
    return new Set((result.rows as Array<{ id: string }>).map((row) => row.id));
  }
}
