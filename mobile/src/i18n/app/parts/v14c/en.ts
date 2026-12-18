/**
 * Lane streak (1.4): the prayer streak: its line on Profile and the row that erases it. Spread
 * after the base dictionary, the earlier parts and v14 (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part
 * has exactly these keys (a missing or extra one is a type error).
 */
export const v14cen = {
  // "Prayer streak 🔥 5 days" on Profile (streak.title is every lane's, in ../v14), and what the
  // screen reader says for it. The count keeps its noun on the same line.
  "streak.days.one": "{count}\u00a0day",
  "streak.days.few": "{count}\u00a0days",
  "streak.days.many": "{count}\u00a0days",
  "streak.days.other": "{count}\u00a0days",
  "streak.spoken.one": "Prayer streak, {count} day",
  "streak.spoken.few": "Prayer streak, {count} days in a row",
  "streak.spoken.many": "Prayer streak, {count} days in a row",
  "streak.spoken.other": "Prayer streak, {count} days in a row",
  // The row in Profile settings, its question, and what is said after it.
  "streak.erase.row": "Erase prayer streak",
  "streak.erase.title": "Erase your prayer streak?",
  "streak.erase.body":
    "This erases the days you prayed, on this device and in your account. This cannot be undone.",
  "streak.erase.confirm": "Erase",
  "streak.erase.done": "Your prayer streak was erased.",
  "streak.erase.doneHere":
    "Your prayer streak was erased on this device. It will be erased from your account as soon as this device can reach Via Fidei.",
  // Base words, changed here: what leaves this device with the account (./overrides.ts).
  "account.delete.onThisPhone":
    "On this device, Via Fidei also removes your saved content, your parish, your reminders and notifications, the prayers you marked as prayed, your prayer streak, and your prayer language, voice and speed. Your appearance, language and downloads stay.",
  "account.deleted":
    "Your account was deleted. Its saved content, parish, reminders and prayer streak were removed from this device too.",
} as const;
export type V14CKey = keyof typeof v14cen;
export type V14CDict = Record<V14CKey, string>;
