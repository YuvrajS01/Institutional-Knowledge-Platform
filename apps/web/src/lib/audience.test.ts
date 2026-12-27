import { describe, expect, it } from 'vitest';

import { audienceFromForm, describeAudience } from './audience';

function form(entries: Array<[string, string]>): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe('audience', () => {
  it('reads the form, and clears the audience when everyone can read', () => {
    expect(
      audienceFromForm(
        form([
          ['audience', 'everyone'],
          ['audience_role', 'STUDENT'],
        ]),
      ),
    ).toBeNull();
    expect(
      audienceFromForm(
        form([
          ['audience', 'some'],
          ['audience_role', 'FACULTY'],
          ['audience_department', 'd1'],
          ['audience_courses', 'B.Tech, MBA, B.Tech'],
          ['audience_semesters', '3, 4'],
        ]),
      ),
    ).toEqual({
      roles: ['FACULTY'],
      departments: ['d1'],
      courses: ['B.Tech', 'MBA'],
      semesters: [3, 4],
    });
  });

  it('refuses a restriction that names nobody or is not understood', () => {
    expect(() => audienceFromForm(form([['audience', 'some']]))).toThrow('Choose who');
    expect(() =>
      audienceFromForm(
        form([
          ['audience', 'some'],
          ['audience_semesters', '3, x'],
        ]),
      ),
    ).toThrow('Semesters');
  });

  it('describes who can read a document', () => {
    expect(describeAudience({}, [])).toBeNull();
    expect(
      describeAudience({ roles: ['STUDENT'], departments: ['d1', 'gone'], semesters: [3] }, [
        { id: 'd1', name: 'Physics', code: 'PHY', status: 'ACTIVE' },
      ]),
    ).toBe('Students, Physics, another department, semester 3');
  });
});
