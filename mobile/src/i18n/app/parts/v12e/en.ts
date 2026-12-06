/**
 * Stream E (1.2): the Profile tab in the website's look with Settings inside it, and the My Parish website view.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12een = {} as const;

export type V12EKey = keyof typeof v12een;
export type V12EDict = Record<V12EKey, string>;
