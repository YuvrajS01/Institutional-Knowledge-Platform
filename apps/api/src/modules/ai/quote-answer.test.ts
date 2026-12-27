import { describe, expect, it } from 'vitest';

import type { HybridSearchResult } from '../search/hybrid-search.service.js';
import { findQuote, numbersAreSupported } from './quote-answer.js';

const passage = (title: string, content: string) => ({ title, content }) as HybridSearchResult;

const exam = passage(
  'Semester 6 examination forms',
  'Example College\nAll semester 6 students must submit their examination forms by 15 March 2027. ' +
    'The late fee window closes on 22 March 2027. Contact the examination cell for help.',
);
const hostel = passage(
  'Hostel fee circular',
  'Hostel fees are Rs. 12,500 per semester. Pay online before 5th July 2027.',
);

describe('findQuote', () => {
  it('quotes the sentence that answers the question', () => {
    expect(findQuote('When are examination forms due?', [exam, hostel])).toEqual({
      index: 0,
      quote: expect.stringContaining('submit their examination forms by 15 March 2027.'),
    });
    expect(findQuote('What is the hostel fee per semester?', [exam, hostel])).toEqual({
      index: 1,
      quote: 'Hostel fees are Rs. 12,500 per semester.',
    });
    expect(findQuote('when does the late fee window close', [exam])?.quote).toContain('22 March');
  });

  it('joins sentences that a scan broke over several lines', () => {
    const scan = passage(
      'Hostel fee scan',
      'EXAMPLE COLLEGE\n\nHostel fee circular\n\nAll residents must pay the hostel fee of Rs.\n\n12,500\nby 30 December 2026 at the accounts office.',
    );
    expect(findQuote('hostel fee kitna hai aur last date kya hai', [scan])?.quote).toBe(
      'All residents must pay the hostel fee of Rs. 12,500 by 30 December 2026 at the accounts office.',
    );
  });

  it('says nothing rather than something unrelated', () => {
    expect(findQuote('What is the library fine for a lost book?', [exam, hostel])).toBeNull();
    expect(findQuote('When is it?', [exam])).toBeNull();
    // On topic, but no sentence gives a date.
    expect(
      findQuote('When is the scholarship?', [
        passage('Scholarship', 'Apply for the scholarship at the office.'),
      ]),
    ).toBeNull();
    // Only the title matched, so there is nothing to quote.
    expect(
      findQuote('examination forms', [{ ...exam, content: null } as HybridSearchResult]),
    ).toBeNull();
  });

  it('understands Hinglish questions', () => {
    expect(findQuote('exam form ka last date kya hai', [exam])?.quote).toContain('15 March 2027');
  });

  it('works for Hindi', () => {
    const hindi = passage(
      'परीक्षा फॉर्म',
      'परीक्षा फॉर्म 15 मार्च 2027 तक जमा करें। विलंब शुल्क लागू होगा।',
    );
    expect(findQuote('परीक्षा फॉर्म', [hindi])?.quote).toBe(
      'परीक्षा फॉर्म 15 मार्च 2027 तक जमा करें।',
    );
  });
});

describe('numbersAreSupported', () => {
  const context = 'Submit by 05 March 2027. The fee is Rs. 12,500. Classes start on the 9th.';
  it('accepts numbers from the documents, however they are written', () => {
    expect(numbersAreSupported('By 5 March 2027 [1], pay Rs 12500.', context)).toBe(true);
    expect(numbersAreSupported('Classes start on 9 March [2].', context)).toBe(true);
    expect(numbersAreSupported('Contact the office [1].', context)).toBe(true);
  });
  it('rejects numbers that were made up', () => {
    expect(numbersAreSupported('The deadline is 18 August 2026 [1].', context)).toBe(false);
    expect(numbersAreSupported('The fee is Rs 500.', context)).toBe(false);
  });
});
