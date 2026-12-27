import { describe, expect, it } from 'vitest';

import { withoutQuestionWords } from './question-words.js';

describe('withoutQuestionWords', () => {
  it('keeps the topic of a Hinglish question', () => {
    expect(withoutQuestionWords('exam form ka last date kya hai')).toBe('exam form');
    expect(withoutQuestionWords('hostel fee kab tak')).toBe('hostel fee');
  });
  it('leaves other queries alone', () => {
    expect(withoutQuestionWords('Semester 6 date sheet')).toBe('Semester 6 date sheet');
    expect(withoutQuestionWords('परीक्षा फॉर्म की तिथि')).toBe('परीक्षा फॉर्म की तिथि');
    expect(withoutQuestionWords('last date')).toBe('last date');
  });
});
