/**
 * Lane app-data (1.5): offline. The one line, under every page's bar, that says the phone is
 * offline and that what is shown are the copies saved on it (said once, when it goes offline);
 * what is said when it is back; and why an account change made offline was not made. Spread
 * after the base dictionary and the earlier parts (../../en.ts). Every language file of this part
 * has exactly these keys (a missing or extra one is a type error).
 */
export const v15dataen = {
  /** The app-wide line while the phone is offline (src/offline/OfflineLine.tsx). */
  "offline.line": "You're offline. Showing saved copies.",
  /** Said once when the phone is online again, if going offline was said (OfflineVoice). */
  "offline.backOnline": "You're back online.",
  /** An account change (name, password, photo, …) tried while offline: nothing was changed. */
  "offline.changesNeedInternet":
    "You're offline. This change needs the internet, so nothing was changed. Connect to the internet and try again.",
} as const;

export type V15DataDict = Record<keyof typeof v15dataen, string>;
