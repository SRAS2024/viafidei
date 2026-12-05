import { create } from "zustand";

import { VERIFY_TOKEN } from "./links";

/**
 * The token of an incoming "Verify email" link (docs/api-v1.md §7.6), kept in memory only
 * until its screen has sent it: it never becomes part of a route, is never stored and is
 * never written to a log, since it is the proof the address is the member's.
 */
export type PendingVerifyLink = { token: string; n: number };

export const useVerifyLink = create<{ pending: PendingVerifyLink | null }>(() => ({
  pending: null,
}));

let count = 0;

/**
 * Every incoming route passes here (+native-intent, a notification's tap): a verify link's
 * token is taken out and kept, and the app opens its screen without it.
 */
export function holdVerifyToken(route: string): string {
  const prefix = "/verify-email?token=";
  if (!route.startsWith(prefix)) return route;
  const token = route.slice(prefix.length);
  if (!VERIFY_TOKEN.test(token)) return "/verify-email";
  count += 1;
  useVerifyLink.setState({ pending: { token, n: count } });
  return "/verify-email";
}

/** The screen has the token: it leaves memory (unless a newer link came meanwhile). */
export function releaseVerifyToken(n: number): void {
  if (useVerifyLink.getState().pending?.n === n) useVerifyLink.setState({ pending: null });
}
