import type { DbPool } from '../../infrastructure/db/db-pool.js';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  status: string;
  mustChangePassword: boolean;
}

export class UsersRepository {
  constructor(private readonly pool: DbPool) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const result = await this.pool.query(
      'SELECT id, email, name, password_hash, status, must_change_password FROM users WHERE lower(email) = lower($1)',
      [email],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id as string,
      email: row.email as string,
      name: row.name as string,
      // Empty for an account without a password, which then matches nothing.
      passwordHash: (row.password_hash as string | null) ?? '',
      status: row.status as string,
      mustChangePassword: row.must_change_password as boolean,
    };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const result = await this.pool.query(
      'SELECT id, email, name, password_hash, status, must_change_password FROM users WHERE id = $1',
      [id],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id as string,
      email: row.email as string,
      name: row.name as string,
      // Empty for an account without a password, which then matches nothing.
      passwordHash: (row.password_hash as string | null) ?? '',
      status: row.status as string,
      mustChangePassword: row.must_change_password as boolean,
    };
  }

  async setPassword(
    id: string,
    passwordHash: string,
    { temporary }: { temporary: boolean },
  ): Promise<void> {
    await this.pool.query(
      `UPDATE users SET password_hash = $2, must_change_password = $3, updated_at = now()
       WHERE id = $1`,
      [id, passwordHash, temporary],
    );
  }
}
