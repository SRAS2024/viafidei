/**
 * Lane cathedral (1.3.1): the entering after every sign-in, with a screen reader running too (A2).
 * Spread after the base dictionary and the 1.1, 1.2 and 1.3 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v131aen = {
  /**
   * The one element VoiceOver and TalkBack meet while the entering plays (the drawing colours in,
   * the view zooms toward the doors and they open): it takes the screen reader at the start.
   */
  "landing.doorsOpening": "The cathedral doors are opening.",
  /** Its hint: activating it (or the magic tap, or the escape gesture) skips to the end. */
  "landing.doorsOpeningHint": "Double-tap to skip.",
} as const;
export type V131AKey = keyof typeof v131aen;
export type V131ADict = Record<V131AKey, string>;
