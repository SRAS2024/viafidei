import type { RateLimitResult, ReadPolicy } from "./rate-limit";

/**
 * The count behind the limits on reads, kept in this server's memory.
 *
 * These limits keep one caller from taking the whole server and nothing else: no password,
 * email or account stands behind them, so a count that starts again with the server loses
 * nothing. Counted in the database, every read waited for one write to reach the disk, and the
 * reads of one address waited for each other as well, because they share one row: where a write
 * takes 3 ms, one parish hall held the whole server to 320 reads a second, and everybody else
 * waited with it, as each waiting read holds one of the database's few connections.
 *
 * A caller may ask for `burst` reads at once and gets `max` of them back in each window, evenly.
 * So a hall whose people open the app together passes, and a script that goes on and on is held
 * to `max` a window.
 */
interface Count {
  /** When the caller has its whole allowance back. */
  fullAt: number;
  /** The moment the next read that is refused is told to come back at. */
  nextTurn: number;
}

/** The longest a refused read is told to wait: what the apps wait out by themselves. */
export const LONGEST_READ_WAIT_MS = 30_000;

const counts = new Map<string, Count>();

/**
 * A count whose times have passed says the same as no count, so those go: whenever there are
 * many, and in any case with the first read of each hour. A key holds a network address, and the
 * Privacy Policy (section 37) says that request counters are deleted within 7 days.
 */
const SWEEP_FROM = 1_000;
const SWEEP_EVERY_MS = 60 * 60_000;
let sweepAt = SWEEP_FROM;
let sweepDue = 0;

function sweep(now: number): void {
  for (const [key, count] of counts) {
    if (count.fullAt <= now && count.nextTurn <= now) counts.delete(key);
  }
  sweepAt = Math.max(SWEEP_FROM, counts.size * 2);
  sweepDue = now + SWEEP_EVERY_MS;
}

/**
 * Takes one read from what `key` may ask for. Refused, `resetAt` is when to come back: each
 * refused read gets a moment of its own, one after the other, as the allowance comes back, so a
 * crowd that has to wait does not return all at once only to be refused again.
 */
export function takeRead(key: string, policy: ReadPolicy): RateLimitResult {
  const now = Date.now();
  const oneRead = policy.windowMs / policy.max;
  const allowance = policy.burst * oneRead;
  if (now >= sweepDue) sweep(now);
  let count = counts.get(key);
  if (!count) {
    if (counts.size >= sweepAt) sweep(now);
    count = { fullAt: 0, nextTurn: 0 };
    counts.set(key, count);
  }
  const fullAt = Math.max(count.fullAt, now) + oneRead;
  // Half a read of tolerance: the moments are fractions, and adding them up rounds.
  if (fullAt - now <= allowance + oneRead / 2) {
    count.fullAt = fullAt;
    return {
      ok: true,
      remaining: Math.max(0, Math.round((allowance - (fullAt - now)) / oneRead)),
      resetAt: fullAt,
    };
  }
  const turn = Math.min(Math.max(count.nextTurn, fullAt - allowance), now + LONGEST_READ_WAIT_MS);
  count.nextTurn = turn + oneRead;
  return { ok: false, remaining: 0, resetAt: turn };
}

/** How many callers are being counted (tests). */
export function readCounts(): number {
  return counts.size;
}
