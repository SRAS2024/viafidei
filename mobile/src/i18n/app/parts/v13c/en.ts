/**
 * Lane journals (1.3): journals in the Saved tab (J1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13cen = {} as const;

export type V13CKey = keyof typeof v13cen;
export type V13CDict = Record<V13CKey, string>;
