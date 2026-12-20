/**
 * Lane bell, round 5 (1.5): the question a card of Saved › Prayers & Devotions asks before its
 * Remove (src/mycontent/PrayingCard.tsx). saved.removeBody ends "Your downloads stay.", which a
 * moment of prayer, an Hour or the day's readings has nothing to do with (Pixel r2,
 * F-general-remove-body): they are asked the same words without it. And a prayer with another
 * reminder of it left stays in Saved when one of its reminders is removed (F-unsave-with-reminder):
 * the question says so. Each language keeps the words and terms of its saved.removeBody. Spread
 * after the base dictionary and the earlier parts (../../en.ts). Every language file of this part
 * has exactly these keys (a missing or extra one is a type error).
 */
export const v15r5bellen = {
  /** saved.removeBody without its last sentence (no downloads to speak of). */
  "saved.removeBodyPlain": "“{title}” will be removed from Saved, with its reminder.",
  /** Another reminder of the same prayer stays: only this one goes, the prayer stays saved. */
  "saved.removeBodyKept": "Only this reminder will be removed. “{title}” stays in Saved.",
} as const;

export type V15R5BellDict = Record<keyof typeof v15r5bellen, string>;
