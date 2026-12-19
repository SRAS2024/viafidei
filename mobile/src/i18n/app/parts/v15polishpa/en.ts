/**
 * Lane polish-prayalong (1.5): what Pray along says when it was pressed while the phone is online
 * and no answer about the prayer's audio came in two minutes (src/audio/words.ts, PlayerError
 * noAnswer). Never "offline" while the phone is online: offline, the offline words stay
 * (prayAlong.offlineNotDownloaded). The first sentence is that of the part v15fixpa without a
 * language; the second is the website's own for audio not ready yet
 * (site:prayAlong.status.unavailable), in each language's register. Spread after the earlier
 * parts (../../en.ts); every language file of this part has exactly these keys.
 */
export const v15polishpaen = {
  /** Said once and shown under the boxes: the prayer did not begin, and may be pressed again. */
  "prayAlong.noAnswer":
    "No answer came back for this prayer's audio. Please try again in a little while.",
} as const;

export type V15PolishPaKey = keyof typeof v15polishpaen;
export type V15PolishPaDict = Record<V15PolishPaKey, string>;
