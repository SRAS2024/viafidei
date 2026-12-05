/**
 * S1's app words for 1.1 (shell, first open; DESIGN-1.1 §9.3, §10.8).
 * Spread after the base dictionary (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const s1en = {} as const;

export type S1Key = keyof typeof s1en;
export type S1Dict = Record<S1Key, string>;
