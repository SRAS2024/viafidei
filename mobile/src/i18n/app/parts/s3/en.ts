/**
 * S3's app words for 1.1 (Today, Prayers, Calendar, pages; DESIGN-1.1 §9.3, §10.8).
 * Spread after the base dictionary (../../en.ts), so a key here wins: a key that changes a
 * base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const s3en = {
  "today.eyebrowToday": "{date} · Today",
  "today.jumpHint": "Moves to the section.",
  "today.chip.saints": "Saints",
  "today.chip.prayer": "Prayer",
  "today.chip.hours": "Hours",
  "calendar.saints": "Saints of the day",
  "calendar.previousWeek": "Previous week",
  "calendar.nextWeek": "Next week",
  "calendar.weekOf": "Week of {date}",
  "calendar.date": "Date",
  "calendar.dayAdjustHint": "Swipe up or down to change the day.",
  "player.voiceAndSpeed": "Voice and speed",
  "player.nowPraying": "Now praying",
  "player.openPrayer": "Open prayer",
  "player.praying": "Praying",
  "player.paused": "Paused",
  "player.preparing": "Preparing",
  "hub.searchField": "Search prayers, saints and more",
} as const;

export type S3Key = keyof typeof s3en;
export type S3Dict = Record<S3Key, string>;
