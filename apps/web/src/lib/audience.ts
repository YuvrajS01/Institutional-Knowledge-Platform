import type { Audience, Department } from './types';

/** Approvers and administrators can always read everything, so they aren't offered. */
export const AUDIENCE_ROLES = [
  { value: 'STUDENT', label: 'Students' },
  { value: 'FACULTY', label: 'Faculty' },
  { value: 'DEPARTMENT_ADMIN', label: 'Department admins' },
] as const;

function splitList(value: FormDataEntryValue | null): string[] {
  const items = String(value ?? '')
    .split(',')
    .map((item) => item.trim());
  return [...new Set(items)].filter(Boolean);
}

/** Reads `AudienceFields`. Null means everyone. Throws a message for the reader if it's unclear. */
export function audienceFromForm(form: FormData): Audience | null {
  if (form.get('audience') !== 'some') return null;
  const semesters = splitList(form.get('audience_semesters')).map(Number);
  if (semesters.some((semester) => !Number.isInteger(semester) || semester < 1)) {
    throw new Error('Semesters must be numbers separated by commas, such as 3, 4.');
  }
  const audience: Audience = {
    roles: form.getAll('audience_role').map(String),
    departments: form.getAll('audience_department').map(String),
    courses: splitList(form.get('audience_courses')),
    semesters,
  };
  if (Object.values(audience).every((entries) => entries.length === 0)) {
    throw new Error('Choose who can read this document, or open it to everyone.');
  }
  return audience;
}

export function isRestricted(audience: Audience): boolean {
  return Object.values(audience).some((entries) => (entries?.length ?? 0) > 0);
}

export function describeAudience(audience: Audience, departments: Department[]): string | null {
  if (!isRestricted(audience)) return null;
  return [
    ...(audience.roles ?? []).map(
      (role) => AUDIENCE_ROLES.find(({ value }) => value === role)?.label ?? 'Staff',
    ),
    ...(audience.departments ?? []).map(
      (id) => departments.find((department) => department.id === id)?.name ?? 'another department',
    ),
    ...(audience.courses ?? []),
    ...(audience.semesters ?? []).map((semester) => `semester ${semester}`),
  ].join(', ');
}
