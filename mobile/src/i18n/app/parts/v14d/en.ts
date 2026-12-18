/**
 * Lane signup (1.4): sign-up, the one agreement control, the Terms & Conditions and Privacy
 * Policy pages, the update notice. Spread after the base dictionary, the earlier parts and v14
 * (../../en.ts), so a key here wins: a key that changes a base word must be listed in
 * ./overrides.ts. Every language file of this part has exactly these keys (a missing or extra
 * one is a type error).
 */
export const v14den = {
  /** Someone under the age an account needs ({min}): the app cannot be used without one. */
  "account.age.tooYoung": "Via Fidei accounts are for people {min} and older.",
  /** A new version: the members' page that asks again, and the one-time notice's title. */
  "terms.updated": "The Terms & Conditions were updated",
  /** The heading over a new version's one-line summary. */
  "terms.whatChanged": "What changed",
  /** The members' page when there is nothing that changed to name. */
  "terms.ask": "To keep using your account, please agree to the Terms & Conditions.",
  "terms.accepted": "You agreed to the Terms & Conditions.",
  /** The one-time notice's two buttons. OK only closes it, and never reads as agreeing. */
  "terms.read": "Read",
  "terms.ok": "OK",
  "terms.notLoaded":
    "The Terms & Conditions could not be loaded. Check your connection and try again.",
  /** Terms & Conditions or Privacy Policy, offline, before any copy was ever saved. */
  "terms.needsInternet":
    "This page needs the internet once. After that, it is kept on this device and opens without a connection.",
  /** The text could not be asked for in this language; {language} is that copy's own name. */
  "terms.savedIn": "This is the copy saved on this device, in another language: {language}.",
  "account.agreementChanged":
    "The Terms & Conditions were updated while this page was open. Please agree to them again.",
  "account.agreementUnreachable":
    "The Terms & Conditions could not be loaded, so no account was made yet. Check your connection and try again.",
  "account.agreementHeld":
    "Your account's saved content and settings are paused until you agree to the current Terms & Conditions.",
  "account.agreementNotNow": "Not now (logs out of the account)",
  "account.agreementHeldSignedOut":
    "You're logged out. Agree to the Terms & Conditions when you log in to use your account.",
} as const;
export type V14DKey = keyof typeof v14den;
export type V14DDict = Record<V14DKey, string>;
