import { describe, expect, it } from 'vitest';

import { parseCells, passwordsCsv, PEOPLE_TEMPLATE, readPeople } from './people';

const departments = [{ id: 'dep-1', name: 'Computer Science', code: 'CSE', status: 'ACTIVE' }];

describe('readPeople', () => {
  it('reads its own template', () => {
    expect(readPeople(PEOPLE_TEMPLATE, departments)).toEqual({
      problems: [],
      people: [
        {
          name: 'Asha Rao',
          email: 'asha@example.edu',
          role: 'STUDENT',
          department_id: 'dep-1',
          course: 'B.Tech',
          semester: 6,
        },
      ],
    });
  });

  it('accepts cells pasted from a spreadsheet, in any column order', () => {
    const { people } = readPeople(
      'Email\tName\tRole\r\nb@x.edu\tB\tDepartment admin\r\n',
      departments,
    );
    expect(people).toMatchObject([{ email: 'b@x.edu', name: 'B', role: 'DEPARTMENT_ADMIN' }]);
  });

  it('says which rows are wrong and keeps the rest', () => {
    const { people, problems } = readPeople(
      'name,email,role,department,semester\nA,a@x.edu,wizard,,\nB,b@x.edu,,Arts,\nC,c@x.edu,,,20\nD,d@x.edu,,computer science,',
      departments,
    );
    expect(people).toMatchObject([{ name: 'D', role: 'STUDENT', department_id: 'dep-1' }]);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('Row 2 (a@x.edu)');
  });

  it('asks for a header row', () => {
    expect(readPeople('A,a@x.edu', departments).problems[0]).toContain('first row');
    expect(readPeople('', departments).people).toEqual([]);
  });
});

describe('CSV', () => {
  it('handles quotes, commas and line breaks inside cells', () => {
    expect(parseCells('a,"b, ""c""\nd"\n\n')).toEqual([['a', 'b, "c"\nd']]);
  });
  it('does not write formulas', () => {
    const csv = passwordsCsv([
      { email: '=1+1@x.edu', outcome: 'created', temporary_password: 'abc' },
      { email: 'old@x.edu', outcome: 'added' },
    ]);
    expect(csv).toBe('email,temporary password\n"\'=1+1@x.edu","abc"\n');
  });
});
