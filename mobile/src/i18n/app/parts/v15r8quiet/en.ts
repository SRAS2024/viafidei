/**
 * Round 8, lane quiet (1.5; iOS nit-4, Android A6): with two reminders for one prayer, removing
 * one of them (the card's Remove, the reminder editor's Remove) took only that reminder, and the
 * prayer stayed in Saved, but the card's action, its Remove link and the editor's button said
 * "Remove from Prayers & Devotions", and the card's question "Remove from Prayers & Devotions?".
 * Where the prayer keeps another reminder they say that this reminder is removed. Spread after the
 * base dictionary and the earlier parts (../../en.ts). Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v15r8quieten = {
  /** The card's action and the editor's button, where the prayer keeps another reminder. */
  "saved.action.removeReminder": "Remove this reminder",
  /** The card's question then (its body: saved.removeBodyKept). */
  "saved.removeReminderTitle": "Remove this reminder?",
  /** The card's Remove link, as the screen reader says it then. */
  "saved.removeReminderNamed": "Remove this reminder for {title}",
} as const;

export type V15R8QuietDict = Record<keyof typeof v15r8quieten, string>;
