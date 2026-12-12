/**
 * Lane app-paths (1.4): the parishes near the phone when nobody knows how many there are. Spread
 * after the base dictionary and the earlier parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v14pathsen = {
  /** Over a list that may go on, where "25 parishes near you" may not be true. */
  "parish.nearest.one": "The {count} nearest parish.",
  "parish.nearest.few": "The {count} nearest parishes.",
  "parish.nearest.many": "The {count} nearest parishes.",
  "parish.nearest.other": "The {count} nearest parishes.",
} as const;
export type V14PathsKey = keyof typeof v14pathsen;
export type V14PathsDict = Record<V14PathsKey, string>;
