/** Hindi filler words as typed in English letters: "exam form ka last date kya hai". */
export const HINGLISH_FILLER =
  'ka ki ke ko kya hai hain kab kaise kahan kaun kaunsa mein me se aur ya par liye chahiye batao bataye mujhe tak hoga hogi kitna kitni kitne kyun kis'.split(
    ' ',
  );

const FILLER = new RegExp(`(?<![\\p{L}])(${HINGLISH_FILLER.join('|')})(?![\\p{L}])`, 'giu');

/**
 * Drops words that ask rather than describe, which documents don't contain and
 * which would otherwise count against a match. English ones are already ignored
 * by the database's text search.
 */
export function withoutQuestionWords(query: string): string {
  const kept = query
    .replace(FILLER, ' ')
    .replace(/\blast date\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(kept) ? kept : query;
}
