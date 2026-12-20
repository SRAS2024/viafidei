/**
 * Lane polish, round 7 (1.5, iOS final F6): words that say what happened.
 * - A reminder added today after its time today first comes tomorrow (src/reminders/today.ts
 *   `madeAfterItsTime`): its card says so, not "Due today". Each language joins its
 *   myContent.state.later ("Next: …") to its myContent.state.due's time.
 * - Removing one of two reminders of the same prayer leaves the other, and the prayer, in Saved
 *   (src/mycontent/PrayingCard.tsx, the reminder editor): said in the words of the question asked
 *   before (saved.removeBodyKept), never "removed from Prayers & Devotions".
 * Spread after the base dictionary and the earlier parts (../../en.ts). Every language file of
 * this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15r7polishen = {
  /** A reminder added today after its time: when it first comes. */
  "myContent.state.tomorrow": "Next: tomorrow at {time}",
  /** One of two reminders of the same prayer removed: the other, and the prayer, stay. */
  "saved.said.reminderRemoved": "This reminder was removed. “{title}” stays in Saved.",
} as const;

export type V15R7PolishDict = Record<keyof typeof v15r7polishen, string>;
