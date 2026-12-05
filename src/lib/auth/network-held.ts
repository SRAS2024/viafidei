/**
 * The website's words for a held connection: after many wrong passwords from one
 * connection at any accounts (RATE_POLICIES.loginNetwork, src/lib/auth/login-guard.ts),
 * new devices on it may not sign in for the rest of the 15-minute window. The sign-in
 * route sends the reader back to `/login?error=network_held&minutes=N`, and the page says
 * for how many minutes, and what lets the member in now: a password reset in this browser
 * (which remembers the browser for the account) or another network, such as mobile data.
 *
 * Kept apart from login-guard.ts so the sign-in page does not load the database client.
 */

export const NETWORK_HELD_ERROR = "network_held";

/** The connection's window, in minutes (RATE_POLICIES.loginNetwork; a test pins the two). */
export const NETWORK_HOLD_MAX_MINUTES = 15;

function clampMinutes(minutes: number): number {
  return Math.min(NETWORK_HOLD_MAX_MINUTES, Math.max(1, minutes));
}

/** Whole minutes left of a hold, from the seconds the gate gave: at least 1, at most 15. */
export function networkHeldMinutes(retryAfterSeconds: number): number {
  if (!Number.isFinite(retryAfterSeconds)) return NETWORK_HOLD_MAX_MINUTES;
  return clampMinutes(Math.ceil(retryAfterSeconds / 60));
}

/** Where the sign-in route sends a reader whose connection is held. */
export function networkHeldPath(retryAfterSeconds: number): string {
  return `/login?error=${NETWORK_HELD_ERROR}&minutes=${networkHeldMinutes(retryAfterSeconds)}`;
}

/**
 * The minutes the sign-in page shows, read from its URL. Anything that is not a whole
 * number from 1 to 15 (a hand-edited or repeated parameter) shows the whole window.
 */
export function networkHeldMinutesFromQuery(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? undefined : value;
  if (!raw || !/^\d{1,2}$/.test(raw)) return NETWORK_HOLD_MAX_MINUTES;
  const minutes = Number(raw);
  return minutes >= 1 && minutes <= NETWORK_HOLD_MAX_MINUTES ? minutes : NETWORK_HOLD_MAX_MINUTES;
}
