import { describe, expect, it } from 'vitest';

import { daysUntil, describeDaysUntil, formatDate, toIsoDay } from './format';

describe('dates', () => {
  it('reads calendar dates as local days', () => {
    expect(formatDate('2026-08-18')).toBe('18 Aug 2026');
    expect(toIsoDay(new Date(2026, 7, 5))).toBe('2026-08-05');
  });

  it('counts whole days regardless of the time of day', () => {
    const lateEvening = new Date(2026, 7, 17, 23, 59);
    expect(daysUntil('2026-08-18', lateEvening)).toBe(1);
    expect(daysUntil('2026-08-17', lateEvening)).toBe(0);
    expect(daysUntil('2026-08-10', lateEvening)).toBe(-7);
  });

  it('describes distance in plain words and tolerates bad input', () => {
    expect([0, 1, -1, 5, -5].map(describeDaysUntil)).toEqual([
      'Today',
      'Tomorrow',
      'Yesterday',
      'In 5 days',
      '5 days ago',
    ]);
    expect(formatDate('not a date')).toBe('');
    expect(formatDate(null)).toBe('');
    expect(daysUntil('not a date')).toBeNull();
  });
});
