import type { AddMemberResult, Role } from '@ikp/shared';

import type { Department } from './types';

export interface NewPerson {
  name: string;
  email: string;
  role: Role;
  department_id: string | null;
  course: string | null;
  semester: number | null;
}

const COLUMNS = ['name', 'email', 'role', 'department', 'course', 'semester'] as const;
type Column = (typeof COLUMNS)[number];

export const PEOPLE_TEMPLATE = `${COLUMNS.join(',')}\nAsha Rao,asha@example.edu,student,CSE,B.Tech,6\n`;

const ROLE_WORDS: Record<string, Role> = {
  '': 'STUDENT',
  student: 'STUDENT',
  faculty: 'FACULTY',
  teacher: 'FACULTY',
  'department admin': 'DEPARTMENT_ADMIN',
  approver: 'APPROVER',
  'institution admin': 'INSTITUTION_ADMIN',
  admin: 'INSTITUTION_ADMIN',
};

/** Splits CSV or tab-separated text (as pasted from a spreadsheet) into cells. */
export function parseCells(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const separator = source.split(/\r?\n/, 1)[0]!.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  rows.push([...row, cell]);
  return rows
    .map((cells) => cells.map((value) => value.trim()))
    .filter((cells) => cells.some(Boolean));
}

/** Reads a list of people. Rows that can't be used are described in `problems`. */
export function readPeople(
  text: string,
  departments: Department[],
): { people: NewPerson[]; problems: string[] } {
  const [header, ...rows] = parseCells(text);
  const columns = (header ?? []).map((cell) => cell.toLowerCase());
  if (!columns.includes('name') || !columns.includes('email')) {
    return {
      people: [],
      problems: [`The first row must name the columns: ${COLUMNS.join(', ')}.`],
    };
  }
  const people: NewPerson[] = [];
  const problems: string[] = [];
  rows.forEach((cells, index) => {
    const value = (column: Column) => cells[columns.indexOf(column)] ?? '';
    const problem = (message: string): void => {
      problems.push(`Row ${index + 2} (${value('email') || value('name')}): ${message}`);
    };

    const role = ROLE_WORDS[value('role').toLowerCase().replaceAll('_', ' ')];
    if (!role) return problem(`“${value('role')}” is not a role.`);
    const wanted = value('department').toLowerCase();
    const department = departments.find(
      ({ code, name }) => code.toLowerCase() === wanted || name.toLowerCase() === wanted,
    );
    if (wanted && !department) return problem(`there is no department “${value('department')}”.`);
    const semester = value('semester') ? Number(value('semester')) : null;
    if (semester !== null && !(Number.isInteger(semester) && semester >= 1 && semester <= 12)) {
      return problem('the semester must be a number from 1 to 12.');
    }
    people.push({
      name: value('name'),
      email: value('email'),
      role,
      department_id: department?.id ?? null,
      course: value('course') || null,
      semester,
    });
  });
  return { people, problems };
}

/** The sign-in details to hand out, as a CSV file. */
export function passwordsCsv(results: AddMemberResult[]): string {
  // A cell starting with one of these would run as a formula in a spreadsheet.
  const cell = (value: string) =>
    `"${(/^[=+\-@\t]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
  return [
    'email,temporary password',
    ...results
      .filter((result) => result.temporary_password)
      .map((result) => `${cell(result.email)},${cell(result.temporary_password!)}`),
    '',
  ].join('\n');
}
