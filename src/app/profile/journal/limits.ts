/** The longest a journal entry's fields may be: one source for the API and the forms. */
export const JOURNAL_TITLE_MAX = 200;
export const JOURNAL_BODY_MAX = 100_000;

/**
 * Room for any entry within those limits, which must never be turned away for how it is
 * written down on its way. JSON may take six bytes for a character (a Korean letter as
 * \uXXXX), and a plain form post nine (the same letter as %XX%XX%XX).
 */
export const JOURNAL_JSON_LIMIT_BYTES = 640 * 1024;
export const JOURNAL_FORM_LIMIT_BYTES = 1024 * 1024;

/**
 * A count as the page's language writes it. Left to the browser's language, a Spanish page
 * in an English browser says "100,000", and in Spanish a comma is a decimal mark. "en" is
 * for a language the browser has no numbers for, so that every browser and the server
 * agree.
 */
export function formatJournalCount(count: number, locale: string): string {
  return count.toLocaleString([locale, "en"]);
}
