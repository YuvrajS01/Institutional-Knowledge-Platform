'use client';

import type { MemberView, Role } from '@ikp/shared';

import { ROLE_LABELS } from '../../lib/format';
import type { Department } from '../../lib/types';
import { SelectField, TextField } from '../ui/field';

/** Platform admins aren't an institution's to give out. */
const ROLES = (Object.keys(ROLE_LABELS) as Role[]).filter((role) => role !== 'PLATFORM_ADMIN');

/** Role, department, course and semester, for adding or editing someone. */
export function PersonFields({
  departments,
  person,
  lockRole = false,
}: {
  departments: Department[];
  person?: MemberView;
  lockRole?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Role"
        name="role"
        defaultValue={person?.role ?? 'STUDENT'}
        disabled={lockRole}
        hint={lockRole ? 'Another admin has to change your role.' : undefined}
      >
        {(person?.role === 'PLATFORM_ADMIN' ? [person.role] : ROLES).map((role) => (
          <option key={role} value={role}>
            {ROLE_LABELS[role]}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Department"
        name="department_id"
        defaultValue={person?.department_id ?? ''}
      >
        <option value="">None</option>
        {departments
          .filter(({ id, status }) => status === 'ACTIVE' || id === person?.department_id)
          .map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
      </SelectField>
      <TextField
        label="Course"
        name="course"
        maxLength={100}
        placeholder="B.Tech"
        defaultValue={person?.course ?? ''}
      />
      <TextField
        label="Semester"
        name="semester"
        type="number"
        min={1}
        max={12}
        defaultValue={person?.semester ?? ''}
      />
    </div>
  );
}

export function personFromForm(form: FormData) {
  const semester = String(form.get('semester') ?? '');
  return {
    role: (form.get('role') ?? undefined) as Role | undefined,
    department_id: String(form.get('department_id') ?? '') || null,
    course: String(form.get('course') ?? '').trim() || null,
    semester: semester ? Number(semester) : null,
  };
}
