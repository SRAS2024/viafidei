import {
  rateLimit,
  RATE_POLICIES,
  releaseRateLimit,
  type RateLimitContext,
  type RatePolicyName,
} from "./rate-limit";

/** One bucket to take a place in. A count everybody shares gives no context (no one's row). */
export type Place = { key: string; policy: RatePolicyName; context?: RateLimitContext };

export type PlacesTaken =
  /** A place is held in every bucket; `giveBack` returns them all (nothing came of it). */
  | { ok: true; giveBack: () => Promise<void> }
  /** None is held. `refusedBy` is the full bucket that stays full longest. */
  | { ok: false; refusedBy: RatePolicyName; retryAfterSeconds: number };

/**
 * Takes one place in every bucket, or in none of them.
 *
 * For something several limits hold at once (a member's, a connection's, the whole
 * service's). What one of them refuses must use up nothing of the others, or a person who
 * keeps pressing a button, or a script on one connection, would spend the places that
 * belong to everybody. So:
 *
 *  - the buckets are asked in steps, the narrowest first, and a step is reached only when
 *    every bucket before it had room: a connection at its own limit never touches the
 *    whole service's count;
 *  - the buckets of one step are all asked, so the wait that is told is the true one (the
 *    longest), not merely the first one met;
 *  - on a refusal everything taken is given back, the refusing bucket's own count too.
 *
 * Each place is taken in one step of the database (rateLimit), so two requests crossing at
 * the last place cannot both have it.
 */
export async function takePlaces(steps: ReadonlyArray<ReadonlyArray<Place>>): Promise<PlacesTaken> {
  const taken: string[] = [];
  const giveBack = async () => {
    for (const key of taken.splice(0)) await releaseRateLimit(key);
  };

  for (const step of steps) {
    let full: { policy: RatePolicyName; resetAt: number } | null = null;
    for (const place of step) {
      const limit = await rateLimit(place.key, RATE_POLICIES[place.policy], place.context);
      taken.push(place.key);
      if (!limit.ok && (!full || limit.resetAt > full.resetAt)) {
        full = { policy: place.policy, resetAt: limit.resetAt };
      }
    }
    if (full) {
      await giveBack();
      return {
        ok: false,
        refusedBy: full.policy,
        retryAfterSeconds: Math.max(1, Math.ceil((full.resetAt - Date.now()) / 1000)),
      };
    }
  }
  return { ok: true, giveBack };
}
