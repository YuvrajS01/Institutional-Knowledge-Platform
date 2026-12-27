import {
  isRestricted,
  matchesAudience,
  type DocumentAudience,
} from '../../common/auth/document-access.js';
import type { DbPool } from '../../infrastructure/db/db-pool.js';

export interface RelevanceContext {
  institutionId: string;
  documentId: string;
  departmentId?: string | null;
  audience?: DocumentAudience | null;
  tags?: string[];
}

export interface UserMembership {
  userId: string;
  email: string;
  role: string;
  departmentId: string | null;
  course: string | null;
  semester: number | null;
}

/**
 * Decides who is notified about a document (P7-005).
 *
 * - A restricted document notifies exactly the members its audience names, so
 *   nobody is told about something they can't open.
 * - Otherwise a department's document notifies that department.
 * - Otherwise everyone in the institution is notified.
 */
export class RelevanceRules {
  constructor(private readonly pool: DbPool) {}

  async resolveRecipients(context: RelevanceContext): Promise<UserMembership[]> {
    // Fetch all active members of the institution with their membership details
    const result = await this.pool.query(
      `SELECT im.user_id AS user_id, u.email, im.role, im.department_id, im.course, im.semester
       FROM institution_memberships im
       JOIN users u ON u.id = im.user_id
       WHERE im.institution_id = $1 AND u.status = 'ACTIVE'`,
      [context.institutionId],
    );
    const members = (
      result.rows as Array<{
        user_id: string;
        email: string;
        role: string;
        department_id: string | null;
        course: string | null;
        semester: number | null;
      }>
    ).map((r) => ({
      userId: r.user_id,
      email: r.email,
      role: r.role,
      departmentId: r.department_id,
      course: r.course,
      semester: r.semester,
    }));

    return members.filter((member) => this.isRelevant(member, context));
  }

  isRelevant(member: UserMembership, context: RelevanceContext): boolean {
    if (isRestricted(context.audience)) return matchesAudience(context.audience, member);
    return !context.departmentId || member.departmentId === context.departmentId;
  }
}
