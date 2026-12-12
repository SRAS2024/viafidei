/**
 * Lane keep (1.4): what the landing says of what a member made here and their account does not
 * have yet. Spread after the earlier parts (../../en.ts), so a key here wins: a key that changes
 * a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v14keepen = {
  /** On the landing, after "You're logged out" (or why the login ended), while something waits. */
  "account.staysHere":
    "What has not reached your account yet stays on this device until you log in here again.",
} as const;
export type V14KeepKey = keyof typeof v14keepen;
export type V14KeepDict = Record<V14KeepKey, string>;
