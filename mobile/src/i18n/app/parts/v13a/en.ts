/**
 * Lane shell (1.3): the header's search icon (S1), the menu without its heading (M1) and the item pages' credit lines (X1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13aen = {
  "nav.searchOpenHint": "Opens the search field.",
  "nav.searchClose": "Close search",
} as const;

export type V13AKey = keyof typeof v13aen;
export type V13ADict = Record<V13AKey, string>;
