/**
 * Polish lane data (1.5, round 3): a journal or goal that 1.4 kept as gone from the account while
 * the website was down (December 2026), and that the account has after all. 1.4 kept no time of
 * the account's with it, so this phone cannot tell whether it was changed there after it was
 * written here: the member says which words stand (src/waiting/listed.ts, "unsure"). These words
 * say only what is known: never that it was changed elsewhere, and never that the account's
 * version is newer. Spread after the base dictionary and the earlier parts (../../en.ts). Every
 * language file of this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15polishdataen = {
  /** On the page and its form, said once as it comes to stand there (useWaits). */
  "waits.unsure.journal":
    "This journal is in your account, but this device can't tell whether it was changed there after you wrote this. What you wrote is still here, and the version in your account has not been replaced.",
  "waits.unsure.goal":
    "This goal is in your account, but this device can't tell whether it was changed there after you wrote this. What you wrote is still here, and the version in your account has not been replaced.",
  /** The ways on that would otherwise say "newer" (waits.openNewer, waits.keepNewer). */
  "waits.openAccount": "Open the version in your account",
  "waits.keepAccount": "Keep the version in your account",
} as const;

export type V15PolishDataDict = Record<keyof typeof v15polishdataen, string>;
