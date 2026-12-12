/**
 * Lane harden (1.4): what the app says when the phone cannot keep something, the reminders
 * beyond what the phone takes at once, and the older forms brought up to the 1.4 ones. Spread
 * after the base dictionary, the earlier parts and v14 (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part
 * has exactly these keys (a missing or extra one is a type error).
 */
export const v14hen = {
  /** Over a form whose words the phone does not take (its storage is full, for one). */
  "drafts.notKept":
    "This device cannot keep what you write right now. Its storage may be full. Save before you leave this page.",
  /** Over the prayers, while the phone does not take a change to the reminders. */
  "reminders.notKept":
    "This device cannot keep the changes to your reminders right now. Its storage may be full. Free some space so they are not lost.",
  /** Ends the last notice of a reminder the phone has been given (it takes only so many at once). */
  "reminders.last": "Open Via Fidei to keep this reminder coming.",
  /** Back from the phone's Settings, where the member has turned notifications on. */
  "reminders.allowedNow": "Notifications are on. Your reminders will come.",
  /** Beside the day's rank, for a reader in Britain whose nation is not known. */
  "day.obligationEnglandWales": "Holy day of obligation in England and Wales",
  /** United States: a holy day that falls on a Saturday or a Monday. */
  "day.obligationNotThisYear": "Not a holy day of obligation this year",
  "day.obligationNotHonolulu": "Not a holy day of obligation in the Diocese of Honolulu",
  /** Save was pressed with no prayer chosen: over the list of prayers. */
  "reminders.notChosen": "Choose the prayer first.",
  /** A day that may have either colour: "Rose or violet", "Violet, white or black". */
  "liturgical.choice": "{first} or {last}",
} as const;
export type V14HKey = keyof typeof v14hen;
export type V14HDict = Record<V14HKey, string>;
