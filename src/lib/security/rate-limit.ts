import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

import { mailboxOf } from "./mailbox";
import { takeRead } from "./read-limit";

export type RatePolicy = {
  windowMs: number;
  max: number;
  /**
   * For reads only: how many a caller may ask for at once, before `max` a window holds them.
   * Such a limit guards nothing but this server's work, so it is counted in its memory
   * (./read-limit.ts); every other limit is counted in the database.
   */
  burst?: number;
};

/** A limit on reads: `burst` at once, then `max` a window. */
export type ReadPolicy = RatePolicy & { burst: number };

const isReadPolicy = (policy: RatePolicy): policy is ReadPolicy => policy.burst !== undefined;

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
  // The website's sign-up form: tries an hour from one connection.
  register: { windowMs: 60 * 60_000, max: 5 },
  // Accounts made in a day with the website's form: from one connection, and on the whole
  // site. Each new account sends a welcome email, so these bound what a bot that gets past
  // the form's other guards can send to strangers (see @/lib/auth/signup-guard). A
  // household stays inside the first (a group signing up on one connection already meets
  // `register`'s five an hour); the second is many times the form's real sign-ups.
  registerDaily: { windowMs: 24 * 60 * 60_000, max: 5 },
  registerSiteDaily: { windowMs: 24 * 60 * 60_000, max: 50 },
  // The apps' sign-ups (POST /api/v1/auth/register, src/lib/auth/app-registration.ts).
  // The apps open only with an account, so these leave room for the many people one address
  // can hold: a parish that announces the app on a Sunday is one Wi-Fi, and a phone carrier
  // puts thousands behind one address. They are counted apart from the website's form, so
  // neither can use up the other's day. A connection is the address the edge saw, an IPv6
  // /64 counted as one (login-guard.ts signInNetwork).
  //
  // Tries an hour from one connection that made no account (the address has one already, the
  // note was used before). A try takes its place before the accounts are asked, so a burst
  // cannot slip past, and gives it back when it makes an account: the people of one hall
  // never stand in each other's way, and the day's accounts hold a script instead. A mistake
  // on the screen (the age, the password, an old Agreement) takes nothing. So this holds how
  // fast one connection can ask which addresses have an account.
  appRegister: { windowMs: 60 * 60_000, max: 60 },
  // Registration notes an hour for one connection. The sign-up screen asks for one each time
  // it opens and again after a refusal: room for three for each of the day's accounts. A note
  // is worth nothing to a script without a try, so this only bounds the load, and it must
  // never be what stops a person: refused one, the apps before 1.4 say the phone is offline.
  appRegistrationToken: { windowMs: 60 * 60_000, max: 900 },
  // Accounts a day: from one connection, and in the apps together. A refusal here sends away
  // somebody who wants to pray, on the app's best days: a Sunday when every Mass hears of it,
  // a school, a conference, a post that many share. An account by itself costs next to
  // nothing (its email is held below), so these only keep a script from running for days
  // unseen, and the administrator hears of the day long before (`newAccountsAlarm`).
  appRegisterDaily: { windowMs: 24 * 60 * 60_000, max: 300 },
  appRegisterSiteDaily: { windowMs: 24 * 60 * 60_000, max: 20_000 },
  // What a bot would want from the apps' sign-up is the email it sends to a stranger, so
  // that is what is held tightly: the emails a new account sends by itself, a day, from one
  // connection and from the apps together. Past these the account is made all the same,
  // without the email, and the app offers Resend (the limits further down).
  appWelcomeDaily: { windowMs: 24 * 60 * 60_000, max: 60 },
  appWelcomeSiteDaily: { windowMs: 24 * 60 * 60_000, max: 300 },
  // New accounts a day, the website's and the apps' together: when they reach this many the
  // administrator gets one email (src/lib/auth/new-accounts.ts). Nothing is refused by it.
  newAccountsAlarm: { windowMs: 24 * 60 * 60_000, max: 100 },
  newAccountsAlarmEmails: { windowMs: 24 * 60 * 60_000, max: 1 },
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
  // Reset emails to an address nobody has verified, which may be a stranger's that a script
  // signed up (whose own install then counts as a known one): they are held like the other
  // emails such an address can be sent, or every account would open the way to any number of
  // them. A day, to one mailbox: asked from the devices that have signed in to the account;
  // asked from any one other connection; and from all of those together, so one machine that
  // keeps asking cannot use up what the member may ask for from somewhere else. Then to any
  // addresses: from one connection, and for the whole service, apart from Resend's, so a full
  // day of Resends keeps nobody from a new password. A member who has verified meets none of
  // these.
  passwordResetUnverified: { windowMs: 24 * 60 * 60_000, max: 5 },
  passwordResetUnverifiedMailbox: { windowMs: 24 * 60 * 60_000, max: 20 },
  passwordResetUnverifiedNetwork: { windowMs: 24 * 60 * 60_000, max: 30 },
  passwordResetUnverifiedSiteDaily: { windowMs: 24 * 60 * 60_000, max: 200 },
  // Verification emails sent to one account ("Resend", from the website and the apps
  // together: `verify-email-issue:<userId>`), an hour, and a day. Each email brings a new
  // code with five tries of its own, so the day's ceiling also bounds the guesses at codes
  // an account can buy by asking for emails.
  emailVerification: { windowMs: 60 * 60_000, max: 5 },
  emailVerificationDaily: { windowMs: 24 * 60 * 60_000, max: 10 },
  // Verification emails to one mailbox a day, the apps' automatic ones and Resend's together,
  // for however many accounts: an account that is deleted and made again starts its own
  // counts afresh, and maria+1@, maria+2@ … are one person's inbox. Room for one account's
  // whole day and for a helper who signs up a few people with one mailbox.
  emailVerificationMailboxDaily: { windowMs: 24 * 60 * 60_000, max: 30 },
  // "Resend" from one connection (getEdgeClientIp; an IPv6 /64 counts as one), to any
  // accounts, an hour: room for a parish hall's members, also when their connection has
  // used up its day's automatic emails (`appWelcomeDaily`) and each has to ask, while one
  // connection cannot send for an endless list of them.
  emailVerificationNetwork: { windowMs: 60 * 60_000, max: 60 },
  // "Resend" for the whole service, website and apps together, a day. With the welcome
  // emails' own limits (`registerSiteDaily`, `appWelcomeSiteDaily`) it bounds every
  // verification email sent, whoever asks and from however many connections.
  emailVerificationSiteDaily: { windowMs: 24 * 60 * 60_000, max: 500 },
  // Verification links opened, per connection: the website's /verify-email page and the
  // apps' POST /api/v1/auth/verify-email-link. A link carries 256 random bits, so this
  // only bounds the load; room for everybody who can sign up behind one address
  // (`appRegisterDaily`) to open theirs from there too, twice over, within the hour.
  emailVerificationLink: { windowMs: 60 * 60_000, max: 600 },
  // Tries at the six-digit code sent with the link (src/lib/auth/email-code.ts), per account
  // from the website and the apps together: a quarter-hour's and a day's. Only real tries
  // count here (six digits, with a live code to compare them with), each taken before the
  // comparison so a burst cannot slip past. Each code also stops after five tries of its own.
  emailCodeAccount: { windowMs: 15 * 60_000, max: 10 },
  emailCodeAccountDaily: { windowMs: 24 * 60 * 60_000, max: 20 },
  // Every code request from one connection, whatever it holds. The guesses are held by each
  // code's five tries and by the account's two limits above; this bounds the load, with room
  // for everybody who can sign up behind one address (`appRegisterDaily`) to mistype the code
  // once and enter it again within the same quarter-hour, as people in one hall do.
  emailCodeNetwork: { windowMs: 15 * 60_000, max: 600 },
  adminLogin: { windowMs: 15 * 60_000, max: 10 },
  // Wrong passwords at one admin from every connection together: at `max` the Super Admin is
  // emailed, once a window. Nobody is locked out by it (src/lib/admin/sign-in-alarm.ts).
  adminLoginAlarm: { windowMs: 60 * 60_000, max: 12 },
  // "Forgot password" on the admin sign-in page, from one connection, and to one address.
  adminForgot: { windowMs: 60 * 60_000, max: 10 },
  adminForgotAddress: { windowMs: 60 * 60_000, max: 3 },
  // Passwords sent with an invitation or reset link, from one connection.
  adminSetPassword: { windowMs: 60 * 60_000, max: 20 },
  // Tries at one's own current password on My sign-in.
  adminOwnPassword: { windowMs: 15 * 60_000, max: 8 },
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
  // Reads (docs/api-v1.md §1.6), by connection while signed out. The apps ask for everything
  // public without a login, and one address can hold hundreds of people who open the app in the
  // same minute: a parish hall's Wi-Fi, a phone carrier. So each lets that many ask at once
  // (`burst`), and then holds a program that goes on and on to `max` a minute.
  //
  // What an opening asks for is the same for everybody, so nearly all of it is kept a moment for
  // the next (src/lib/cache/shared.ts) and costs about a millisecond. What has to be made afresh
  // costs from 2 to 40, and one connection's are made a few at a time
  // (src/lib/security/in-turn.ts), so one that uses its whole burst at once does not hold up the
  // others. What was measured stands in docs/api-v1.md §1.6.
  //
  // 700 people who open the app within a minute (an opening is up to 16 reads: today, the pages
  // of prayers, the catalog, the login renewed, a photo).
  apiRead: { windowMs: 60_000, max: 600, burst: 12_000 },
  // Searches, and the parish directory, whose every page is looked up among all the parishes: 500
  // people who each type one name (a request for each pause in the typing).
  apiSearch: { windowMs: 60_000, max: 60, burst: 3_000 },
  // 500 people who press "near me" together, and each see three pages.
  apiNear: { windowMs: 60_000, max: 30, burst: 1_500 },
  // What a phone keeps for later: 500 people who each keep three things, or one who signs in on a
  // new phone and has hundreds of favorites fetched.
  apiBundle: { windowMs: 60_000, max: 60, burst: 1_500 },
  // Pray-along playlists: the player asks once for each press, and every 2.5 seconds while a clip
  // it waits for is being made: 500 people who wait half a minute for the same prayer.
  prayAlong: { windowMs: 60_000, max: 120, burst: 6_000 },
  // Support requests (@/lib/support/limits). The desk may write to the address a request
  // gives, so these bound what a bot could make it send: a few an hour from one
  // connection and to one address, a few dozen a day from the whole site (many times
  // the requests a site of this size gets).
  supportRequest: { windowMs: 60 * 60_000, max: 5 },
  supportAddress: { windowMs: 60 * 60_000, max: 5 },
  supportSiteDaily: { windowMs: 24 * 60 * 60_000, max: 200 },
  // One request per copy of the form; the window covers the note's life.
  supportFormToken: { windowMs: 24 * 60 * 60_000, max: 1 },
  // The same request sent again by an app that never got the answer: marked as counted once
  // it has taken its places above, then let through again without taking more. Each time it
  // finds the one already kept, so this only stops a program that repeats it for ever.
  supportCounted: { windowMs: 24 * 60 * 60_000, max: 1 },
  supportAgain: { windowMs: 60 * 60_000, max: 30 },
  // Emails telling the administrator that a support request was removed without becoming a
  // ticket (src/lib/support/outbox.ts), on the whole site. Past these it is still recorded in
  // the error log.
  supportLostAlerts: { windowMs: 24 * 60 * 60_000, max: 10 },
  // Emails to Support (src/lib/support/inbound.ts), from one address and in all: a flood is
  // taken from the mail room and dropped.
  supportInboundSender: { windowMs: 60 * 60_000, max: 20 },
  supportInboundAll: { windowMs: 60 * 60_000, max: 300 },
  // The console's Support desk, for one admin: what they change and send, the files they
  // attach, and the drafts the page saves while they type.
  supportWrite: { windowMs: 60_000, max: 60 },
  supportUpload: { windowMs: 60_000, max: 20 },
  supportDraft: { windowMs: 60_000, max: 120 },
  supportSearch: { windowMs: 60_000, max: 60 },
} as const satisfies Record<string, RatePolicy>;

export type RatePolicyName = keyof typeof RATE_POLICIES;

/**
 * A bucket-key part for a personal value (an email address): its SHA-256, so the
 * rate-limit table never holds the address itself.
 */
export function privateKeyPart(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/**
 * A bucket-key part for the mailbox an address is delivered to (./mailbox.ts), for counts of
 * the emails one person is sent. Never the address itself, like privateKeyPart.
 */
export function privateMailboxKeyPart(email: string): string {
  return privateKeyPart(mailboxOf(email));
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
    "X-RateLimit-Limit": String(policy.burst ?? policy.max),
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

/**
 * What has ended leaves the memory whenever there is much of it, and in any case with the first
 * count of each hour, also long after the database is back: a key holds a network address or the
 * fingerprint of an email address, and the Privacy Policy (section 37) says that request
 * counters are deleted within 7 days.
 */
const PRUNE_MEMORY_FROM = 1_000;
const PRUNE_MEMORY_EVERY_MS = 60 * 60_000;
let pruneMemoryAt = PRUNE_MEMORY_FROM;
let pruneMemoryDue = 0;

function pruneMemory(now: number): void {
  for (const [key, { resetAt }] of memoryBuckets) {
    if (resetAt < now) memoryBuckets.delete(key);
  }
  pruneMemoryAt = Math.max(PRUNE_MEMORY_FROM, memoryBuckets.size * 2);
  pruneMemoryDue = now + PRUNE_MEMORY_EVERY_MS;
}

/** How many counts an outage of the database has left in memory (tests). */
export function countsInMemory(): number {
  return memoryBuckets.size;
}

function memoryRateLimit(key: string, policy: RatePolicy): RateLimitResult {
  const now = Date.now();
  let bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    if (memoryBuckets.size >= pruneMemoryAt) pruneMemory(now);
    bucket = { count: 0, resetAt: now + policy.windowMs };
    memoryBuckets.set(key, bucket);
  }
  // A refused try is counted too, as the database counts it, so giving one back
  // (releaseRateLimit) never frees a place that the refused try did not hold.
  bucket.count += 1;
  if (bucket.count > policy.max) return { ok: false, remaining: 0, resetAt: bucket.resetAt };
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
  if (isReadPolicy(policy)) return takeRead(key, policy);

  const now = new Date();
  if (now.getTime() >= pruneMemoryDue) pruneMemory(now.getTime());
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
