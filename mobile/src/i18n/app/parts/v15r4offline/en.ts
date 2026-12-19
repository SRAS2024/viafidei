/**
 * Round 4, lane offline (1.5): the phone is online, and Via Fidei did not answer (it took too long,
 * or the answer broke off). That is never told as "You're offline": these words say what is known,
 * and the offline words stand only while src/offline/network.ts says the phone is offline
 * (offlineNow). Spread after the base dictionary and the earlier parts (../../en.ts). Every
 * language file of this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15r4offlineen = {
  /** Over a page that shows what was saved on this device (offline.showingSaved, offline). */
  "noAnswer.showingSaved":
    "Via Fidei isn't answering right now. Showing what was saved on this device.",
  /** A page with nothing saved on this device (offline.nothingSaved, offline). */
  "noAnswer.nothingSaved":
    "Via Fidei isn't answering right now, and this hasn't been saved on this device yet.",
  /**
   * What was asked for got no answer, and asking again is what helps: a form (Log in, Create
   * account, Forgot password, Verify email, the Agreement), the next page of a list, My Parish's
   * card, a sacrament's description (account.offline, offline).
   */
  "noAnswer.tryAgain": "Via Fidei isn't answering right now. Please try again in a little while.",
  /**
   * A change that could not go out, because the login could not be renewed without an answer
   * (offline.changesNeedInternet and account.everywhere.offline, offline): it changed nothing.
   */
  "noAnswer.nothingChanged":
    "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.",
} as const;

export type V15R4OfflineDict = Record<keyof typeof v15r4offlineen, string>;
