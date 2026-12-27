import type { DocumentStatus } from '@ikp/shared';
import type { FastifyRequest } from 'fastify';

import { AppError } from '../errors.js';

/**
 * The single rule for who may read a document. Every read path (list, detail,
 * file, search, AI retrieval, dates, bookmarks, related, notifications) must use
 * it, in one of its two forms: `canViewDocument` for a loaded document and
 * `audienceCondition` inside a query. Keep the two in step.
 *
 * An audience is a list of who a document is for. A member is included when they
 * match ANY entry (`.agent/architecture/TECHNICAL_SPEC.md` §15). An empty
 * audience means everyone in the institution.
 */
export interface DocumentAudience {
  roles?: string[];
  courses?: string[];
  semesters?: number[];
  departments?: string[];
}

export interface AudienceMember {
  role: string;
  departmentId?: string | null;
  course?: string | null;
  semester?: number | null;
}

export interface DocumentViewer extends AudienceMember {
  userId: string;
}

/** Background work that reads on nobody's behalf. Never use it to answer a request. */
export const SYSTEM_VIEWER = 'system';
export type Viewer = DocumentViewer | typeof SYSTEM_VIEWER;

const AUDIENCE_KEYS = ['roles', 'courses', 'semesters', 'departments'] as const;
/** What members who only read documents can see. */
const READER_STATUSES: readonly DocumentStatus[] = ['PUBLISHED', 'SUPERSEDED'];

export function isReader(role: string): boolean {
  return role === 'STUDENT' || role === 'FACULTY';
}

/** Roles that manage every document, whoever it is addressed to. */
export function isDocumentManager(role: string): boolean {
  return role === 'APPROVER' || role === 'INSTITUTION_ADMIN' || role === 'PLATFORM_ADMIN';
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || (Array.isArray(value) && value.length === 0);
}

export function isRestricted(audience: unknown): boolean {
  if (!audience || typeof audience !== 'object') return false;
  return AUDIENCE_KEYS.some((key) => !isEmpty((audience as Record<string, unknown>)[key]));
}

export function matchesAudience(audience: unknown, member: AudienceMember): boolean {
  if (!isRestricted(audience)) return true;
  const { roles, courses, semesters, departments } = audience as Record<string, unknown>;
  const includes = (list: unknown, value: unknown) =>
    value !== null && value !== undefined && Array.isArray(list) && list.includes(value);
  const course = member.course?.toLowerCase();
  return (
    includes(roles, member.role) ||
    includes(semesters, member.semester) ||
    includes(departments, member.departmentId) ||
    (Boolean(course) &&
      Array.isArray(courses) &&
      courses.some((entry) => typeof entry === 'string' && entry.toLowerCase() === course))
  );
}

export function canViewDocument(
  viewer: DocumentViewer,
  document: { status: DocumentStatus; created_by: string },
  audience: unknown,
): boolean {
  if (isReader(viewer.role) && !READER_STATUSES.includes(document.status)) return false;
  if (isDocumentManager(viewer.role) || document.created_by === viewer.userId) return true;
  return matchesAudience(audience, viewer);
}

/**
 * SQL form of the audience rule, for queries that join `documents d` and
 * `document_metadata m`. Status is filtered separately by each caller.
 * Without a viewer only unrestricted documents match, so a caller that forgets
 * to pass one cannot expose a restricted document.
 */
export function audienceCondition(
  viewer: Viewer | undefined,
  bind: (value: unknown) => string,
): string {
  if (viewer === SYSTEM_VIEWER || (viewer && isDocumentManager(viewer.role))) return 'TRUE';
  const unrestricted = AUDIENCE_KEYS.map(
    (key) => `COALESCE(m.audience->'${key}', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb)`,
  ).join(' AND ');
  if (!viewer) return `(${unrestricted})`;

  const allowed = [
    `(${unrestricted})`,
    `d.created_by = ${bind(viewer.userId)}::uuid`,
    `m.audience->'roles' @> jsonb_build_array(${bind(viewer.role)}::text)`,
  ];
  if (viewer.departmentId) {
    allowed.push(
      `m.audience->'departments' @> jsonb_build_array(${bind(viewer.departmentId)}::text)`,
    );
  }
  if (viewer.course) {
    allowed.push(
      `lower((m.audience->'courses')::text)::jsonb @> jsonb_build_array(lower(${bind(viewer.course)}::text))`,
    );
  }
  if (viewer.semester !== null && viewer.semester !== undefined) {
    allowed.push(`m.audience->'semesters' @> jsonb_build_array(${bind(viewer.semester)}::int)`);
  }
  return `(${allowed.join(' OR ')})`;
}

/** The signed-in member, as resolved by `requireMember` or `guard`. */
export function actorFrom(request: FastifyRequest): DocumentViewer & { institutionId: string } {
  const { institution, user } = request;
  if (!institution || !user) {
    throw new AppError('VALIDATION_ERROR', 'Institution context is required.', 400);
  }
  return {
    institutionId: institution.id,
    userId: user.id,
    role: institution.role,
    departmentId: institution.departmentId,
    course: institution.course,
    semester: institution.semester,
  };
}
