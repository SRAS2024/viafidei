/**
 * Lane menu (1.3.1): the two-level ≡ menu, its content-type pages and their search (M2).
 * Spread after the base dictionary and the 1.1, 1.2 and 1.3 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v131ben = {
  /** The hint of a content type in the ≡ menu's first page that opens its page of sections. */
  "menu.typeHint": "Shows its sections.",
} as const;
export type V131BKey = keyof typeof v131ben;
export type V131BDict = Record<V131BKey, string>;
