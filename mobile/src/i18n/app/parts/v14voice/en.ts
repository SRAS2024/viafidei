/**
 * Lane voice (1.4): what the app says for a screen reader in its own words, where iOS or React
 * Native would say it in English or not at all. Spread after the earlier parts (../../en.ts), so a
 * key here wins: a key that changes a base word must be listed in ./overrides.ts. Every language
 * file of this part has exactly these keys (a missing or extra one is a type error).
 */
export const v14voiceen = {
  /**
   * Said after a control's name on iPhone and iPad (src/a11y/state.ts): what it is and how it
   * stands. "a11y.collapsed" is the closed fold-out.
   */
  "a11y.box.checked": "checkbox, checked",
  "a11y.box.unchecked": "checkbox, not checked",
  /** A button that is on or off ("Favorite, on"). */
  "a11y.on": "on",
  "a11y.off": "off",
  "a11y.expanded": "expanded",
  /** What was asked for is under way. */
  "a11y.busy": "busy",
  /**
   * VoiceOver's hints where links stand inside a sentence (src/a11y/language.ts): on each link, and
   * on the sentence when it has one or more of them.
   */
  "a11y.link.index": "Link {n} of {count}.",
  "a11y.link.one": "One link found, swipe to move to the link.",
  "a11y.link.many": "{count} links found, swipe to move to the first link.",
  /** The page came by itself after all, as the internet was back: in place of its notice. */
  "a11y.upToDate": "This page is up to date now.",
  /** As the website says it of a photo that could not be saved. */
  "profile.photo.removeFailed": "Could not remove photo",
} as const;
export type V14VoiceKey = keyof typeof v14voiceen;
export type V14VoiceDict = Record<V14VoiceKey, string>;
