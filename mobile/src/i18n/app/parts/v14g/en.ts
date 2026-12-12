/**
 * Lane wheel (1.4): the month and year wheel of sign-up. Spread after the base dictionary, the
 * earlier parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must
 * be listed in ./overrides.ts. Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v14gen = {} as const;
export type V14GKey = keyof typeof v14gen;
export type V14GDict = Record<V14GKey, string>;
