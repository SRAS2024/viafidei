/**
 * S2's app words for 1.1 (Profile, Parish, account; DESIGN-1.1 §9.3, §10.8).
 * Spread after the base dictionary (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const s2en = {} as const;

export type S2Key = keyof typeof s2en;
export type S2Dict = Record<S2Key, string>;
