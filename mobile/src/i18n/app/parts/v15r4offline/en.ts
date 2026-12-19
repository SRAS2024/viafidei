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
  /**
   * Round 2: the screens that still told the member to check the connection while it was there.
   * Create account, the Terms & Conditions could not be had (account.agreementUnreachable,
   * offline): no answer, or a fault of the website.
   */
  "noAnswer.agreementUnreachable":
    "The Terms & Conditions could not be loaded from Via Fidei right now, so no account was made yet. Please try again in a little while.",
  /** The Agreement page, its text could not be had (terms.notLoaded, offline). */
  "noAnswer.termsNotLoaded":
    "The Terms & Conditions could not be loaded from Via Fidei right now. Please try again in a little while.",
  /** Log out of every device went out, and no answer came (account.everywhere.noAnswer, offline). */
  "noAnswer.everywhere":
    "Via Fidei isn't answering right now, so your devices may still be logged in. Please try again in a little while.",
  /** Support's Send got no answer (site:support.error.offline, offline). */
  "noAnswer.support":
    "Via Fidei isn't answering right now, so your request could not be sent. Please try again in a little while. Your message is still here.",
  /** Download for offline (downloads.failed, offline): no answer, or a fault of the website. */
  "noAnswer.downloadFailed":
    "{title} could not be downloaded from Via Fidei right now. Please try again in a little while.",
  /**
   * What waits on this device for want of an answer (the waits.* words, offline): it is sent again
   * by itself, and goes to the account once Via Fidei answers again.
   */
  "noAnswer.waits.saved":
    "Saved on this device. It goes to your account once Via Fidei answers again.",
  "noAnswer.waits.newPage":
    "This is only on this device so far. It goes to your account by itself once Via Fidei answers again.",
  "noAnswer.waits.changePage":
    "Your changes are only on this device so far. They go to your account by themselves once Via Fidei answers again.",
  "noAnswer.waits.notKept":
    "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until Via Fidei answers again, or free some space.",
  /**
   * Pray along, a line's audio did not come while it prays (prayAlong.waitingNetwork, offline): it
   * is asked for again, and the prayer goes on when it comes. The first sentence is
   * prayAlong.noAnswer's.
   */
  "prayAlong.waitingNoAnswer":
    "No answer came back for this prayer's audio. Praying along continues as soon as it comes.",
} as const;

export type V15R4OfflineDict = Record<keyof typeof v15r4offlineen, string>;
