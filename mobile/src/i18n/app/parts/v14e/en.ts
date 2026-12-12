/**
 * Lane polish (1.4): words and look found wrong in the 1.3.1 pictures. Spread after the base
 * dictionary, the earlier parts and v14 (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v14een = {} as const;
export type V14EKey = keyof typeof v14een;
export type V14EDict = Record<V14EKey, string>;
