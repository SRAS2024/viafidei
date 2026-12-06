/**
 * Lane cathedral (1.3): the entering animation into the owner's cathedral picture (A1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13den = {} as const;

export type V13DKey = keyof typeof v13den;
export type V13DDict = Record<V13DKey, string>;
