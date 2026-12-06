/**
 * Stream B (1.2): the signed-out landing page, the opening animation, Log in / Create Account pages and the entering animation.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12ben = {} as const;

export type V12BKey = keyof typeof v12ben;
export type V12BDict = Record<V12BKey, string>;
