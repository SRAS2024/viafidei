/**
 * Lane profile (1.4): Profile settings, Account management, Delete account, the name and
 * password pages, Log out of every device. Spread after the base dictionary, the earlier parts
 * and v14 (../../en.ts), so a key here wins: a key that changes a base word must be listed in
 * ./overrides.ts. Every language file of this part has exactly these keys (a missing or extra
 * one is a type error).
 */
export const v14aen = {} as const;
export type V14AKey = keyof typeof v14aen;
export type V14ADict = Record<V14AKey, string>;
