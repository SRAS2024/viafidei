/**
 * Lane goals (1.4): the Goals pages and a goal's journal. Spread after the base dictionary, the
 * earlier parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must
 * be listed in ./overrides.ts. Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v14ben = {} as const;
export type V14BKey = keyof typeof v14ben;
export type V14BDict = Record<V14BKey, string>;
