/**
 * Stream C (1.2): the content pages (section lists, cards, item pages, calendar) in the website's look, and section search.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12cen = {} as const;

export type V12CKey = keyof typeof v12cen;
export type V12CDict = Record<V12CKey, string>;
