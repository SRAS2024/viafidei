/**
 * Lane saved (1.3): the Saved tab, its five cards and their pages, saved readings, the sacrament paintings and the trimmed Profile (T1, R1, K1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13ben = {} as const;

export type V13BKey = keyof typeof v13ben;
export type V13BDict = Record<V13BKey, string>;
