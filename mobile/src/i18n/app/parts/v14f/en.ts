/**
 * Lane milestones (1.4): the Milestones pages. Spread after the base dictionary, the earlier
 * parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must be
 * listed in ./overrides.ts. Every language file of this part has exactly these keys (a missing
 * or extra one is a type error).
 */
export const v14fen = {} as const;
export type V14FKey = keyof typeof v14fen;
export type V14FDict = Record<V14FKey, string>;
