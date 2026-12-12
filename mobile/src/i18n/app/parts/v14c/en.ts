/**
 * Lane streak (1.4): the prayer streak: its line on Profile and the row that erases it. Spread
 * after the base dictionary, the earlier parts and v14 (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part
 * has exactly these keys (a missing or extra one is a type error).
 */
export const v14cen = {} as const;
export type V14CKey = keyof typeof v14cen;
export type V14CDict = Record<V14CKey, string>;
