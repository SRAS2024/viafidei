/**
 * Lane signup (1.4): sign-up, the one agreement control, the Terms & Conditions and Privacy
 * Policy pages, the update notice. Spread after the base dictionary, the earlier parts and v14
 * (../../en.ts), so a key here wins: a key that changes a base word must be listed in
 * ./overrides.ts. Every language file of this part has exactly these keys (a missing or extra
 * one is a type error).
 */
export const v14den = {} as const;
export type V14DKey = keyof typeof v14den;
export type V14DDict = Record<V14DKey, string>;
