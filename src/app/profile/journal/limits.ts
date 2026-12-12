/** The longest a journal entry's fields may be: one source for the API and the forms. */
export const JOURNAL_TITLE_MAX = 200;
export const JOURNAL_BODY_MAX = 20000;

/**
 * Room for any entry within those limits. JSON turns a control character into six bytes,
 * so this is more than the 64 KB the other routes allow: an entry that is within its
 * limits must never be turned away for its encoded size.
 */
export const JOURNAL_JSON_LIMIT_BYTES = 128 * 1024;

/**
 * A count as the page's language writes it. Left to the browser's language, a Spanish page
 * in an English browser says "20,000", and in Spanish a comma is a decimal mark. "en" is
 * for a language the browser has no numbers for, so that every browser and the server
 * agree.
 */
export function formatJournalCount(count: number, locale: string): string {
  return count.toLocaleString([locale, "en"]);
}
