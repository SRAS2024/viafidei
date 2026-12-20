/**
 * Round 7, lane engine (1.5, iPhone F3): a prayer downloaded while its pray-along audio was still
 * being made keeps its text, and its audio downloads by itself once it is ready and the phone is
 * online (src/offline/downloads.ts completeDownloads). Until then the page's Download box says so,
 * and offline Pray along says the audio comes by itself (not "choose Download for offline", which
 * the box already reads). Spread after the base dictionary and the earlier parts (../../en.ts).
 * Every language file of this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15r7engineen = {
  /** The Download box of a page downloaded without its audio (downloads.saved otherwise). */
  "downloads.savedAudioLater": "Text downloaded, audio to follow",
  /** Its hint (downloads.savedHint otherwise): what waits, and what a press does. */
  "downloads.savedAudioLaterHint":
    "Its pray-along audio is still being prepared, and downloads by itself once it's ready. Opens your downloads.",
  /** Said when such a download ends (downloads.done otherwise). */
  "downloads.doneAudioLater":
    "The text of {title} is downloaded for offline use. Its pray-along audio is still being prepared, and downloads by itself once it's ready.",
  /**
   * Pray along offline, the prayer downloaded without its audio (prayAlong.offlineNotDownloaded
   * otherwise): said at once, in place of "Preparing the audio…".
   */
  "prayAlong.offlineAudioLater":
    "You're offline, and this prayer's audio was not ready yet when it was downloaded. It will download by itself once you're back online.",
} as const;

export type V15R7EngineDict = Record<keyof typeof v15r7engineen, string>;
