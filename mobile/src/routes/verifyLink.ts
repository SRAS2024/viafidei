import { create } from "zustand";

import { VERIFY_TOKEN } from "./links";

/**
 * The token of an incoming "Verify email" link (docs/api-v1.md §7.6), kept in memory only
 * until its screen has sent it: it never becomes part of a route, is never stored and is
 * never written to a log, since it is the proof the address is the member's.
 */
/** `token` null: a link without one (the screen then offers the code or opens Today). */
export type PendingVerifyLink = { token: string | null; n: number };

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
  if (route !== "/verify-email" && !route.startsWith(prefix)) return route;
  const token = route.startsWith(prefix) ? route.slice(prefix.length) : "";
  count += 1;
  // Each arrival is news to an open screen, a link without a token too (it shows no old answer).
  useVerifyLink.setState({ pending: { token: VERIFY_TOKEN.test(token) ? token : null, n: count } });
  return "/verify-email";
}

/** The screen has the token: it leaves memory (unless a newer link came meanwhile). */
export function releaseVerifyToken(n: number): void {
  if (useVerifyLink.getState().pending?.n === n) useVerifyLink.setState({ pending: null });
}
