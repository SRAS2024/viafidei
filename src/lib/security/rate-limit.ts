import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type RatePolicy = {
  windowMs: number;
  max: number;
};

export const RATE_POLICIES = {
  publicRead: { windowMs: 60_000, max: 120 },
  search: { windowMs: 60_000, max: 30 },
  login: { windowMs: 15 * 60_000, max: 5 },
  // Wrong passwords at one account from every connection together (discovery S14: the
  // per-connection limit alone let many addresses share out a guessing run). Only wrong
  // passwords count, and a full bucket still lets in the browsers and app installs that
  // have signed in to the account before, so guessing cannot lock a member out
  // (src/lib/auth/login-guard.ts); a password reset empties it.
  loginAccount: { windowMs: 15 * 60_000, max: 30 },
  // Wrong passwords from one connection at any accounts together (an IPv6 /64 counts as
  // one connection). Trying one breached password at each of many accounts never fills
  // `loginAccount`, nor `login` (one connection and one address), so the connection is
  // counted as well. Each attempt takes its place before the password is checked, so a
  // burst sent all at once cannot slip past, and gives it back unless the password was
  // wrong: in the end only wrong passwords count. A full bucket still lets in the
  // browsers and app installs that have signed in to the account before
  // (src/lib/auth/login-guard.ts). There is no daily cap: a parish hall's Wi-Fi or a
  // phone carrier's shared address must never be held for a whole day.
  loginNetwork: { windowMs: 15 * 60_000, max: 20 },
  // Wrong passwords on the whole site: the administrator is warned once a window when
  // they reach this many (many connections guessing together). Nothing is refused by it.
  loginSiteAlarm: { windowMs: 15 * 60_000, max: 50 },
  // Emails about `loginSiteAlarm`, on the whole site: a long run could otherwise warn
  // every 15 minutes. Past these the warning is still recorded, not mailed.
  loginSiteAlarmEmails: { windowMs: 24 * 60 * 60_000, max: 4 },
  register: { windowMs: 60 * 60_000, max: 5 },
  // Accounts made in a day: from one connection, and on the whole site. Each new account
  // sends a welcome email, so these bound what a bot that gets past the form's other
  // guards can send to strangers (see @/lib/auth/signup-guard). A household stays inside
  // the first (a group signing up on one connection already meets `register`'s five an
  // hour); the second is many times the site's real sign-ups, and leaves room for the 18
  // accounts one run of the browser tests makes, and its retries.
  registerDaily: { windowMs: 24 * 60 * 60_000, max: 5 },
  registerSiteDaily: { windowMs: 24 * 60 * 60_000, max: 50 },
  // The apps' sign-ups (/api/v1/auth/register) have their own allowance, so a script
  // driving the API can never use up the website form's day, nor the form the apps'.
  // Until the device's attestation is really checked (app-attestation.ts), an app
  // sign-up is held to the website's own caps: the registration note has no trap field
  // and no page script to prove, the two checks that caught the 2026 sign-up bots.
  appRegisterDaily: { windowMs: 24 * 60 * 60_000, max: 5 },
  appRegisterSiteDaily: { windowMs: 24 * 60 * 60_000, max: 50 },
  // A sign-up whose App Attest / Play Integrity verdict is "verified" (a genuine app on
  // a real device) gets room for a phone network's many people behind one address and
  // for launch day. Nothing reaches these until verifyAppAttestation can say "verified".
  appRegisterVerifiedDaily: { windowMs: 24 * 60 * 60_000, max: 15 },
  appRegisterVerifiedSiteDaily: { windowMs: 24 * 60 * 60_000, max: 500 },
  // Registration notes the apps ask for (app-registration.ts), per connection.
  appRegistrationToken: { windowMs: 60 * 60_000, max: 30 },
  // Account changes that need the current password: change password, delete account.
  accountSecurity: { windowMs: 15 * 60_000, max: 10 },
  // One account per copy of the sign-up form: a copy's note is spent once used. The
  // window covers the note's whole life (SIGNUP_FORM_MAX_AGE_MS).
  signupFormToken: { windowMs: 24 * 60 * 60_000, max: 1 },
  // Password-reset requests (`forgot:<ip>`) and reset forms sent (`reset:<ip>`), per
  // connection, an hour. Room for the many people behind one shared address (a parish
  // hall's Wi-Fi, a phone carrier): a reset is the way back in for a member whose
  // connection is held after someone else's wrong passwords. Reset emails to one account
  // have their own cap (`passwordResetAddress`), so this does not need to be tight.
  passwordReset: { windowMs: 60 * 60_000, max: 20 },
  // Reset emails to one account, from every connection together, so nobody can fill a
  // member's inbox (or spend the site's sending allowance) from many connections. The
  // window is a reset link's 15-minute life, and a request is held only while a link that
  // still works is already in the member's inbox (src/lib/auth/password-reset-request.ts).
  // Counted off the response path, so the answer is the same for every address.
  passwordResetAddress: { windowMs: 15 * 60_000, max: 3 },
  // Verification emails sent to one account ("Resend", from the website and the apps
  // together: `verify-email-issue:<userId>`), an hour, and a day. Each email brings a new
  // code with five tries of its own, so the day's ceiling also bounds the guesses at codes
  // an account can buy by asking for emails.
  emailVerification: { windowMs: 60 * 60_000, max: 5 },
  emailVerificationDaily: { windowMs: 24 * 60 * 60_000, max: 10 },
  // "Resend" from one connection (getEdgeClientIp; an IPv6 /64 counts as one), to any
  // accounts, an hour: room for a parish hall's members, while one connection cannot send
  // for an endless list of them.
  emailVerificationNetwork: { windowMs: 60 * 60_000, max: 30 },
  // Verification links opened, per connection: the website's /verify-email page and the
  // apps' POST /api/v1/auth/verify-email-link. A link carries 256 random bits, so this
  // only bounds the load; room for many members behind one address verifying together.
  emailVerificationLink: { windowMs: 60 * 60_000, max: 30 },
  // Tries at the six-digit code sent with the link (src/lib/auth/email-code.ts), per account
  // from the website and the apps together: a quarter-hour's and a day's. Only real tries
  // count here (six digits, with a live code to compare them with), each taken before the
  // comparison so a burst cannot slip past. Each code also stops after five tries of its own.
  emailCodeAccount: { windowMs: 15 * 60_000, max: 10 },
  emailCodeAccountDaily: { windowMs: 24 * 60 * 60_000, max: 20 },
  // Every code request from one connection, whatever it holds.
  emailCodeNetwork: { windowMs: 15 * 60_000, max: 60 },
  adminLogin: { windowMs: 15 * 60_000, max: 10 },
  userWrite: { windowMs: 60_000, max: 30 },
  savedItem: { windowMs: 60_000, max: 60 },
  goalWrite: { windowMs: 60_000, max: 60 },
  profileWrite: { windowMs: 60_000, max: 20 },
  mediaUpload: { windowMs: 60_000, max: 10 },
  adminWrite: { windowMs: 60_000, max: 60 },
  // Emails about what a browser reported (the admin pages' tamper detector), on the whole
  // site. A browser's report cannot be checked by the server, so however many arrive,
  // at most this many reach the administrator's inbox an hour; the rest are recorded.
  clientSecurityAlerts: { windowMs: 60 * 60_000, max: 5 },
  ingestionTrigger: { windowMs: 60 * 60_000, max: 12 },
  // Pray-along playlists: the player asks once per press and every few seconds while
  // a clip it waits for is being made, so a minute holds a long wait comfortably.
  prayAlong: { windowMs: 60_000, max: 90 },
  // The app API (/api/v1, docs/api-v1.md §1.6), per client IP while signed out. Reads
  // are cheap and an app opening a section asks for a few at once; search, near-me and
  // offline bundles cost more and are held tighter.
  apiRead: { windowMs: 60_000, max: 600 },
  apiSearch: { windowMs: 60_000, max: 60 },
  apiNear: { windowMs: 60_000, max: 30 },
  apiBundle: { windowMs: 60_000, max: 60 },
  // Support requests (@/lib/support/limits). The desk may write to the address a request
  // gives, so these bound what a bot could make it send: a few an hour from one
  // connection and to one address, a few dozen a day from the whole site (many times
  // the requests a site of this size gets). Averentium's desk keeps its own limits too.
  supportRequest: { windowMs: 60 * 60_000, max: 5 },
  supportAddress: { windowMs: 60 * 60_000, max: 5 },
  supportSiteDaily: { windowMs: 24 * 60 * 60_000, max: 200 },
  // One request per copy of the form; the window covers the note's life.
  supportFormToken: { windowMs: 24 * 60 * 60_000, max: 1 },
  // Emails telling the administrator that a support request never reached the desk and
  // was removed (src/lib/support/outbox.ts), on the whole site. Past these it is still
  // recorded in the error log. A stuck erase is always mailed, once per member.
  supportLostAlerts: { windowMs: 24 * 60 * 60_000, max: 10 },
} as const satisfies Record<string, RatePolicy>;

export type RatePolicyName = keyof typeof RATE_POLICIES;

/**
 * A bucket-key part for a personal value (an email address): its SHA-256, so the
 * rate-limit table never holds the address itself.
 */
export function privateKeyPart(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
};

export function rateLimitHeaders(
  result: RateLimitResult,
  policy: RatePolicy,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(policy.max),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.ok) {
    const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
    headers["Retry-After"] = String(retryAfter);
  }
  return headers;
}

export type RateLimitContext = {
  ipAddress?: string | null;
  userId?: string | null;
};

function policyNameOf(policy: RatePolicy): string {
  for (const [name, def] of Object.entries(RATE_POLICIES)) {
    if (def === policy) return name;
  }
  return "custom";
}

// In-memory fallback used only when the database is unreachable so a transient
// DB blip does not take down user-facing routes. The persistent table remains
// the source of truth across restarts and instances.
type MemoryBucket = { count: number; resetAt: number };
const memoryBuckets = new Map<string, MemoryBucket>();

function memoryRateLimit(key: string, policy: RatePolicy): RateLimitResult {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    const resetAt = now + policy.windowMs;
    memoryBuckets.set(key, { count: 1, resetAt });
    return { ok: true, remaining: policy.max - 1, resetAt };
  }
  if (bucket.count >= policy.max) {
    return { ok: false, remaining: 0, resetAt: bucket.resetAt };
  }
  bucket.count += 1;
  return { ok: true, remaining: policy.max - bucket.count, resetAt: bucket.resetAt };
}

// Probabilistic background pruning so the table self-cleans even if the cron
// pruner is delayed. ~0.5% of writes trigger a cheap delete. Wrapped in
// try/catch + a defensive thenable check so a transient Prisma error or a
// test mock that returns a non-Promise can never propagate back into the
// rate-limit decision path (which would otherwise force a needless fall-
// back to the in-memory limiter and skew the response).
const PRUNE_PROBABILITY = 0.005;

function maybePruneInBackground(now: Date): void {
  if (Math.random() >= PRUNE_PROBABILITY) return;
  try {
    const pending = prisma.rateLimitBucket.deleteMany({
      where: { resetAt: { lt: now } },
    });
    if (pending && typeof (pending as { catch?: unknown }).catch === "function") {
      (pending as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Pruning is best-effort and must never affect the caller's result.
  }
}

/**
 * A moment as the table's columns keep it: in UTC, as everything written without raw SQL is.
 * Left to itself the database converts it to its session's own time zone, and where that is
 * not UTC the clean-ups would take counts that are still running for ended ones.
 */
const utc = (moment: Date) => Prisma.sql`(${moment}::timestamptz AT TIME ZONE 'UTC')`;

export async function rateLimit(
  key: string,
  policy: RatePolicy,
  context: RateLimitContext = {},
): Promise<RateLimitResult> {
  const now = new Date();
  const newResetAt = new Date(now.getTime() + policy.windowMs);
  const policyName = policyNameOf(policy);
  const ipAddress = context.ipAddress ?? null;
  const userId = context.userId ?? null;
  const id = crypto.randomUUID();

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>(Prisma.sql`
      INSERT INTO "RateLimitBucket" (
        "id", "bucketKey", "policy", "count", "resetAt",
        "ipAddress", "userId", "createdAt", "updatedAt"
      )
      VALUES (
        ${id}, ${key}, ${policyName}, 1, ${utc(newResetAt)},
        ${ipAddress}, ${userId}, ${utc(now)}, ${utc(now)}
      )
      ON CONFLICT ("bucketKey") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimitBucket"."resetAt" < ${utc(now)} THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitBucket"."resetAt" < ${utc(now)} THEN ${utc(newResetAt)}
          ELSE "RateLimitBucket"."resetAt"
        END,
        "policy" = ${policyName},
        "ipAddress" = COALESCE(${ipAddress}, "RateLimitBucket"."ipAddress"),
        "userId" = COALESCE(${userId}, "RateLimitBucket"."userId"),
        "updatedAt" = ${utc(now)}
      RETURNING "count", "resetAt"
    `);

    const row = rows[0];
    if (!row) {
      return memoryRateLimit(key, policy);
    }

    maybePruneInBackground(now);

    if (row.count > policy.max) {
      return { ok: false, remaining: 0, resetAt: row.resetAt.getTime() };
    }
    return {
      ok: true,
      remaining: Math.max(0, policy.max - row.count),
      resetAt: row.resetAt.getTime(),
    };
  } catch {
    return memoryRateLimit(key, policy);
  }
}

/**
 * Whether a bucket is already at its limit, without taking from it. For limits that count
 * only some outcomes (wrong passwords: src/lib/auth/login-guard.ts), checked first and
 * taken from with rateLimit() once the outcome is known.
 */
export async function rateLimitFull(
  key: string,
  policy: RatePolicy,
): Promise<{ full: boolean; resetAt: number }> {
  const now = Date.now();
  try {
    const row = await prisma.rateLimitBucket.findUnique({
      where: { bucketKey: key },
      select: { count: true, resetAt: true },
    });
    if (!row || row.resetAt.getTime() < now) return { full: false, resetAt: 0 };
    return { full: row.count >= policy.max, resetAt: row.resetAt.getTime() };
  } catch {
    const bucket = memoryBuckets.get(key);
    if (!bucket || bucket.resetAt < now) return { full: false, resetAt: 0 };
    return { full: bucket.count >= policy.max, resetAt: bucket.resetAt };
  }
}

/**
 * Gives back one taken from a bucket by rateLimit() (never below zero). For limits that
 * take a place before the outcome is known and keep it only for some outcomes: a sign-in
 * takes one from its connection's count before the password is checked, and gives it
 * back unless the password was wrong (src/lib/auth/login-guard.ts). Best-effort, like the
 * count itself.
 *
 * The window is not part of the condition: rateLimit() starts an ended window again at 1
 * whatever its count, so taking one from an ended window changes nothing.
 */
export async function releaseRateLimit(key: string): Promise<void> {
  try {
    await prisma.rateLimitBucket.updateMany({
      where: { bucketKey: key, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
  } catch {
    // The database could not be reached, so the place was taken in memory (rateLimit).
    const bucket = memoryBuckets.get(key);
    if (bucket && bucket.count > 0) bucket.count -= 1;
  }
}

/** Empties a bucket (a password reset ends the wrong-password count of its account). */
export async function clearRateLimit(key: string): Promise<void> {
  memoryBuckets.delete(key);
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: key } });
  } catch {
    // Best-effort: the bucket also empties when its window ends.
  }
}

export async function pruneExpiredRateLimits(now: Date = new Date()): Promise<number> {
  try {
    const result = await prisma.rateLimitBucket.deleteMany({
      where: { resetAt: { lt: now } },
    });
    return result.count;
  } catch {
    return 0;
  }
}
