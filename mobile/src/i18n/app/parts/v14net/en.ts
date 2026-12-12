/**
 * 1.4: what the app says about its line to the website (Support, and a page that was refused
 * because too many ask at once). Spread after the base dictionary and the earlier parts
 * (../../en.ts). Every language file of this part has exactly these keys (a missing or extra one
 * is a type error).
 */
export const v14neten = {
  /** Over the Support form, opened again: the words it was left with are in it. */
  "support.draftBack": "What you wrote is back, as you left it.",
  /** Over the Support form, while the phone does not take its words (its storage is full, for one). */
  "support.notKept":
    "This device cannot keep what you write right now. Its storage may be full. Send your request before you leave this page.",
  /** In place of a page the website refused for a moment: nobody has to do anything. */
  "error.busyNow": "Too many requests. This page will try again by itself in a moment.",
  /** Pray along was refused so: the prayer begins as soon as it may. */
  "prayAlong.busy": "Too many requests. The prayer will begin by itself in a moment.",
} as const;
export type V14NetKey = keyof typeof v14neten;
export type V14NetDict = Record<V14NetKey, string>;
