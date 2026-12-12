/**
 * Whether a page shows English to a reader of another language, and the mark that says so.
 * A module of its own: the parts of a page that run in the browser need this and nothing of
 * the translator's rules (./rules), which ./shown-language reads as well.
 */

/** The page is in another language than the English content is written in. */
export function pageIsNotEnglish(locale: string | null | undefined): boolean {
  return !!locale && locale !== "en";
}

/** The mark of a word a page shows in English to every reader ("Feast", "Encyclical"). */
export function markEnglish(locale: string | null | undefined): "en" | undefined {
  return pageIsNotEnglish(locale) ? "en" : undefined;
}
