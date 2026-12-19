/**
 * Lane fix-prayalong (1.5 review, PA-4): what Pray along says when no answer about the prayer
 * language asked for (the Latin and Greek chips) came in two minutes while the phone is online, so
 * the prayer goes on in the language it was said in (src/audio/words.ts languageNoteWords). As in
 * the part v15pa: {language} is the language asked for and {current} the one the prayer goes on
 * in, each as the chips name it, written small inside the sentence where the language writes its
 * languages' names small. Spread after the earlier parts (../../en.ts); every language file of
 * this part has exactly these keys.
 */
export const v15fixpaen = {
  /**
   * Said once (and shown under the boxes and in Now praying): online, the website did not answer
   * about the new language for two minutes. Never "offline" when the phone is not.
   */
  "prayAlong.languageNoAnswer":
    "No answer came back for this prayer's {language} audio, so it goes on in {current}.",
} as const;

export type V15FixPaKey = keyof typeof v15fixpaen;
export type V15FixPaDict = Record<V15FixPaKey, string>;
