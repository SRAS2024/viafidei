/**
 * Lane app-prayalong (1.5): what Pray along says when the reader's prayer language (the Latin and
 * Greek chips) changes while a prayer is prayed, or cannot be had (src/audio/words.ts
 * languageNoteWords). {language} is the language asked for and {current} the one the prayer is
 * said in meanwhile or instead, each as the chips name it ("Latin", "English"), written small
 * inside the sentence where the language writes its languages' names small. Spread after the
 * earlier parts (../../en.ts); every language file of this part has exactly these keys.
 */
export const v15paen = {
  /** Said once, after the chip's own word, while the new language's audio is made. */
  "prayAlong.languageWait":
    "The {language} audio is being prepared. Until it is ready, the prayer goes on in {current}.",
  /** Said once the prayer goes on in it, only after languageWait was said. */
  "prayAlong.languageNow": "The prayer now goes on in {language}.",
  /** A line still to come cannot be said in it, or the website could not give it. */
  "prayAlong.languageNone":
    "This prayer cannot be prayed aloud in {language} right now, so it goes on in {current}.",
  /** Offline, the prayer was not downloaded in it. */
  "prayAlong.languageOffline":
    "You're offline, and this prayer's {language} audio is not downloaded, so it plays in {current}.",
} as const;
export type V15PaKey = keyof typeof v15paen;
export type V15PaDict = Record<V15PaKey, string>;
