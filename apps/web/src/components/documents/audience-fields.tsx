'use client';

import { useState } from 'react';

import { AUDIENCE_ROLES, isRestricted } from '../../lib/audience';
import type { Audience, Department } from '../../lib/types';
import { TextField } from '../ui/field';

/** Form fields for who can read a document. Read them back with `audienceFromForm`. */
export function AudienceFields({
  audience = {},
  departments,
}: {
  audience?: Audience;
  departments: Department[];
}) {
  const [restricted, setRestricted] = useState(isRestricted(audience));
  const offered = departments.filter(
    ({ id, status }) => status === 'ACTIVE' || audience.departments?.includes(id),
  );
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">Who can read it</legend>
      <div className="space-y-1.5">
        <Choice
          type="radio"
          name="audience"
          value="everyone"
          label="Everyone in the institution"
          checked={!restricted}
          onChange={() => setRestricted(false)}
        />
        <Choice
          type="radio"
          name="audience"
          value="some"
          label="Only some people"
          checked={restricted}
          onChange={() => setRestricted(true)}
        />
      </div>
      {restricted && (
        <div className="mt-3 space-y-4 rounded-lg border border-line bg-white p-4">
          <p className="text-sm text-ink-soft">
            Anyone who matches at least one of these can read it. Approvers and administrators
            always can.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5" role="group" aria-label="Roles">
            {AUDIENCE_ROLES.map(({ value, label }) => (
              <Choice
                key={value}
                type="checkbox"
                name="audience_role"
                value={value}
                label={label}
                defaultChecked={audience.roles?.includes(value)}
              />
            ))}
          </div>
          {offered.length > 0 && (
            <div className="space-y-1.5" role="group" aria-label="Departments">
              {offered.map((department) => (
                <Choice
                  key={department.id}
                  type="checkbox"
                  name="audience_department"
                  value={department.id}
                  label={department.name}
                  defaultChecked={audience.departments?.includes(department.id)}
                />
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Courses"
              name="audience_courses"
              hint="Separate with commas, spelled as in members’ profiles"
              defaultValue={audience.courses?.join(', ')}
            />
            <TextField
              label="Semesters"
              name="audience_semesters"
              hint="Separate with commas, such as 3, 4"
              defaultValue={audience.semesters?.join(', ')}
            />
          </div>
        </div>
      )}
    </fieldset>
  );
}

function Choice({ label, ...input }: { label: string } & React.ComponentProps<'input'>) {
  return (
    <label className="flex items-center gap-2">
      <input {...input} className="h-4 w-4 shrink-0 accent-baize" />
      {label}
    </label>
  );
}
