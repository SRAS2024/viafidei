/**
 * Stream D (1.2): My Content (the prayers you pray, saved, downloaded, reminders), the prayer page opened from a reminder (Back + Complete) and the notifications inbox.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12den = {} as const;

export type V12DKey = keyof typeof v12den;
export type V12DDict = Record<V12DKey, string>;
