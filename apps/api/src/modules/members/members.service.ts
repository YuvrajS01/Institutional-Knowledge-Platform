import { randomInt } from 'node:crypto';

import { ROLES, type AddMemberResult, type MemberView, type Role } from '@ikp/shared';
import { z } from 'zod';

import { AppError } from '../../common/errors.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';
import type { AuditLogService } from '../audit/audit-log.service.js';
import { hashPassword } from '../auth/password.js';
import { RefreshTokenRepository } from '../auth/refresh-token.repository.js';
import { UsersRepository } from '../auth/users.repository.js';
import {
  MembersRepository,
  type MemberFilter,
  type MemberPlacement,
  type MemberRow,
} from './members.repository.js';

export interface MembersActor {
  institutionId: string;
  userId: string;
  role: Role;
}

const optionalText = z
  .string()
  .trim()
  .max(100)
  .nullish()
  .transform((value) => value || null);

const placementFields = {
  role: z.enum(ROLES),
  department_id: z.string().uuid().nullish(),
  course: optionalText,
  semester: z.number().int().min(1).max(12).nullish(),
};

export const newMemberSchema = z.object({
  name: z.string().trim().min(1, 'Name is missing.').max(200),
  email: z.string().trim().toLowerCase().email('Email address is not valid.').max(320),
  ...placementFields,
});

export const memberChangesSchema = z
  .object({
    role: placementFields.role.optional(),
    department_id: placementFields.department_id,
    course: z.string().trim().max(100).nullish(),
    semester: placementFields.semester,
  })
  .strict()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Nothing to change.',
  });

/** Without 0/O, 1/l/I and the like, because these get read out and copied from paper. */
const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXY34679';

export function temporaryPassword(length = 14): string {
  return Array.from({ length }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join(
    '',
  );
}

function view(row: MemberRow): MemberView {
  return { ...row, joined_at: row.joined_at.toISOString() };
}

/** Lets an institution's admin decide who belongs to it and what they can do. */
export class MembersService {
  private readonly members: MembersRepository;
  private readonly users: UsersRepository;
  private readonly refreshTokens: RefreshTokenRepository;

  constructor(
    pool: DbPool,
    private readonly audit: AuditLogService,
  ) {
    this.members = new MembersRepository(pool);
    this.users = new UsersRepository(pool);
    this.refreshTokens = new RefreshTokenRepository(pool);
  }

  async list(
    actor: MembersActor,
    filter: MemberFilter,
  ): Promise<{ rows: MemberView[]; total: number }> {
    const { rows, total } = await this.members.list(actor.institutionId, filter);
    return { rows: rows.map(view), total };
  }

  /** Adds people one by one, so that a mistake in one row doesn't stop the others. */
  async add(actor: MembersActor, rows: unknown[]): Promise<AddMemberResult[]> {
    const departments = await this.members.departmentIds(actor.institutionId);
    const results: AddMemberResult[] = [];
    for (const row of rows) results.push(await this.addOne(actor, row, departments));
    return results;
  }

  private async addOne(
    actor: MembersActor,
    row: unknown,
    departments: Set<string>,
  ): Promise<AddMemberResult> {
    const given = (row as { email?: unknown } | null)?.email;
    const parsed = newMemberSchema.safeParse(row);
    const invalid = (message: string): AddMemberResult => ({
      email: typeof given === 'string' ? given.slice(0, 320) : '',
      outcome: 'invalid',
      message,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      return invalid(
        ['name', 'email'].includes(String(issue.path[0]))
          ? issue.message
          : `${String(issue.path[0] ?? 'Row')}: ${issue.message}`,
      );
    }
    const { name, email, ...rest } = parsed.data;
    const placement: MemberPlacement = {
      role: rest.role,
      department_id: rest.department_id ?? null,
      course: rest.course,
      semester: rest.semester ?? null,
    };
    if (!this.mayGrant(actor, placement.role)) return invalid('You can’t give out this role.');
    if (placement.department_id && !departments.has(placement.department_id)) {
      return invalid('Department not found.');
    }

    let userId = await this.members.findUserIdByEmail(email);
    let password: string | undefined;
    if (!userId) {
      password = temporaryPassword();
      const passwordHash = await hashPassword(password);
      userId = await this.members.createWithAccount(
        actor.institutionId,
        { name, email, passwordHash },
        placement,
      );
      // Someone else created the same account in the meantime.
      if (!userId) return invalid('This email was just added. Try again.');
    } else if (!(await this.members.addExisting(actor.institutionId, userId, placement))) {
      return { email, outcome: 'already_member', user_id: userId };
    }
    await this.record(actor, 'member.added', userId, { name, email, role: placement.role });
    return password
      ? { email, outcome: 'created', user_id: userId, temporary_password: password }
      : { email, outcome: 'added', user_id: userId };
  }

  async update(
    actor: MembersActor,
    userId: string,
    changes: z.infer<typeof memberChangesSchema>,
  ): Promise<MemberView> {
    const member = await this.manageable(actor, userId);
    if (changes.role && changes.role !== member.role) {
      if (userId === actor.userId) {
        throw AppError.forbidden('You can’t change your own role. Ask another admin.');
      }
      if (!this.mayGrant(actor, changes.role)) {
        throw AppError.forbidden('You can’t give out this role.');
      }
    }
    if (
      changes.department_id &&
      !(await this.members.departmentIds(actor.institutionId)).has(changes.department_id)
    ) {
      throw new AppError('VALIDATION_ERROR', 'One or more fields are invalid.', 422, {
        department_id: ['Department not found.'],
      });
    }
    const keep = <T>(change: T | undefined, current: T): T =>
      change === undefined ? current : change;
    const next: MemberPlacement = {
      role: changes.role ?? member.role,
      department_id: keep(changes.department_id, member.department_id),
      course: keep(changes.course, member.course) || null,
      semester: keep(changes.semester, member.semester),
    };
    await this.members.update(actor.institutionId, userId, next);
    await this.record(actor, 'member.updated', userId, {
      name: member.name,
      ...(next.role !== member.role && { from: member.role, to: next.role }),
    });
    return view((await this.members.find(actor.institutionId, userId))!);
  }

  /** Ends the membership. The account, and anything they published, stays. */
  async remove(actor: MembersActor, userId: string): Promise<void> {
    const member = await this.manageable(actor, userId);
    if (userId === actor.userId) {
      throw AppError.forbidden('You can’t remove yourself. Ask another admin.');
    }
    await this.members.remove(actor.institutionId, userId);
    await this.record(actor, 'member.removed', userId, { name: member.name });
  }

  async resetPassword(actor: MembersActor, userId: string): Promise<string> {
    const member = await this.manageable(actor, userId);
    if (userId === actor.userId) {
      throw AppError.forbidden('Change your own password from your account page.');
    }
    // One password opens every institution they belong to, so no single one may reset it.
    if (await this.members.belongsElsewhere(actor.institutionId, userId)) {
      throw new AppError(
        'CONFLICT',
        'This person also belongs to another institution, so their password can’t be reset here.',
        409,
      );
    }
    const password = temporaryPassword();
    await this.users.setPassword(userId, await hashPassword(password), { temporary: true });
    await this.refreshTokens.revokeAll(userId);
    await this.record(actor, 'member.password_reset', userId, { name: member.name });
    return password;
  }

  private mayGrant(actor: MembersActor, role: Role): boolean {
    return role !== 'PLATFORM_ADMIN' || actor.role === 'PLATFORM_ADMIN';
  }

  private async manageable(actor: MembersActor, userId: string): Promise<MemberRow> {
    const member = await this.members.find(actor.institutionId, userId);
    if (!member) throw AppError.notFound('Member not found.');
    if (!this.mayGrant(actor, member.role)) {
      throw AppError.forbidden('Only a platform admin can manage this person.');
    }
    return member;
  }

  private record(
    actor: MembersActor,
    action: 'member.added' | 'member.updated' | 'member.removed' | 'member.password_reset',
    userId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record(actor, { action, entityType: 'user', entityId: userId, metadata });
  }
}
