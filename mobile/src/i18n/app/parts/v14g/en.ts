/**
 * Lane wheel (1.4): the month and year wheel of sign-up. Spread after the base dictionary, the
 * earlier parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must
 * be listed in ./overrides.ts. Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v14gen = {
  /** After the field's name and value, for a screen reader: what pressing it does. */
  "birth.open": "Opens the month and year picker.",
  /** Closes the wheel; the month and year under the band are the answer. */
  "birth.done": "Done",
  /** A screen reader's two actions on the years' wheel. */
  "birth.earlier": "10 years earlier",
  "birth.later": "10 years later",
} as const;
export type V14GKey = keyof typeof v14gen;
export type V14GDict = Record<V14GKey, string>;
