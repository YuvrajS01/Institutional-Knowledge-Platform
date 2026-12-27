import type { HybridSearchResult } from '../search/hybrid-search.service.js';
import { HINGLISH_FILLER } from '../search/question-words.js';

/**
 * Answers a question by quoting the document, for when no language model is
 * configured or it can't be reached. It never writes a sentence of its own, so
 * it can be unhelpful but not wrong about what a document says.
 */

const STOP_WORDS = new Set([
  ...HINGLISH_FILLER,
  ...(
    'a an and are as at be by can do does for from get has have how i if in is it me my of on or our ' +
    'shall should tell that the their there these this to us was we what when where which who whom ' +
    'whose why will with would you your about any please need know'
  ).split(' '),
]);
/** Words that ask for a date rather than name a topic. */
const DATE_WORDS = new Set([
  'when',
  'date',
  'dates',
  'deadline',
  'due',
  'last',
  'day',
  'schedule',
  'kab',
]);
const HAS_DATE =
  /\b\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/i;
const MAX_QUOTE_LENGTH = 400;

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** Folds simple English endings together, so "forms" and "submitting" find "form" and "submit". */
function stem(word: string): string {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  return word
    .replace(/(ations?|ings?|ments?|ions?|ies|ed|es|s|y)$/, '')
    .replace(/([b-df-hj-np-tv-z])\1$/, '$1');
}

const stems = (text: string) => new Set(words(text).map(stem));

/** Whole word, or the start of a longer one: "exam" is in "examination". */
const contains = (found: Set<string>, term: string) =>
  found.has(term) ||
  (/^\D{4,}$/.test(term) && [...found].some((candidate) => candidate.startsWith(term)));

const ABBREVIATION = String.raw`(?<!\b(?:Rs|No|Nos|Dr|Mr|Mrs|Ms|Prof|Smt|Sr|Jr|St|Sem|Dept|vs|etc)\.\s*)`;
/**
 * A sentence ends at its full stop, or at a line that is followed by something
 * new. Scans have line breaks and blank lines inside sentences, so a line that
 * goes on in lower case still belongs to the one before.
 */
const SENTENCE_END = new RegExp(
  String.raw`${ABBREVIATION}(?:(?<=[.!?।])\s+(?=\S)|\n\s*\n\s*(?!\p{Ll})|\n(?=[A-Z\d•*-]))`,
  'u',
);

function sentences(content: string): string[] {
  return content
    .split(SENTENCE_END)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length > 0);
}

/** The passage that best answers the question, as a position in `retrieved`, or null. */
export function findQuote(
  question: string,
  retrieved: HybridSearchResult[],
): { index: number; quote: string } | null {
  const asked = words(question);
  const wantsDate = asked.some((word) => DATE_WORDS.has(word));
  const topic = [
    ...new Set(asked.filter((word) => !STOP_WORDS.has(word) && !DATE_WORDS.has(word)).map(stem)),
  ];
  if (topic.length === 0) return null;

  let best: { index: number; quote: string; score: number } | null = null;
  retrieved.forEach((document, index) => {
    if (!document.content) return;
    const title = stems(document.title);
    const passage = stems(document.content);
    // The document as a whole has to be about most of what was asked.
    const covered = topic.filter((term) => contains(title, term) || contains(passage, term)).length;
    if (covered / topic.length <= 0.5) return;

    for (const sentence of sentences(document.content)) {
      const found = stems(sentence);
      const matched = topic.filter((term) => contains(found, term)).length;
      if (matched === 0) continue;
      const dated = HAS_DATE.test(sentence);
      // Better to say nothing than to answer "when" with a sentence that has no date.
      if (wantsDate && !dated) continue;
      const score = matched / topic.length + 0.25 * (covered / topic.length) - 0.01 * index;
      if (!best || score > best.score) best = { index, quote: sentence, score };
    }
  });
  const result = best as { index: number; quote: string; score: number } | null;
  if (!result) return null;
  const { index, quote } = result;
  return {
    index,
    quote:
      quote.length > MAX_QUOTE_LENGTH ? `${quote.slice(0, MAX_QUOTE_LENGTH).trimEnd()}…` : quote,
  };
}

/**
 * True when every number in the answer also appears in what the model was given.
 * Dates, fees and percentages are what people act on, and what models invent.
 */
export function numbersAreSupported(answer: string, context: string): boolean {
  const numbers = (text: string) =>
    (text.replace(/(\d),(?=\d{2,3}\b)/g, '$1').match(/(?<![\p{L}\d])\d+(?![\p{L}\d])/gu) ?? []).map(
      (number) => number.replace(/^0+(?=\d)/, ''),
    );
  const known = new Set([
    ...numbers(context),
    // "5th", "15th" and similar in the source.
    ...(context.match(/\d+(?=(st|nd|rd|th)\b)/gi) ?? []).map((number) => number.replace(/^0+/, '')),
  ]);
  return numbers(answer.replace(/\[\d+\]/g, '')).every((number) => known.has(number));
}
