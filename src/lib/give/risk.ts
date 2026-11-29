import crypto from "node:crypto";
import { isIP } from "node:net";
import type { PrismaClient } from "@prisma/client";
import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, type RatePolicy } from "@/lib/security/rate-limit";

/**
 * The card-testing guard for gifts on /give.
 *
 * A public "give any amount" form is the classic place to test stolen card numbers: a
 * script asks for many small gifts and tries a card on each, and the few that pass are
 * sold. Each try costs Stripe's fee, the ones that pass bring chargebacks, and enough
 * declines get the account reviewed. So, in layers, each cheap for a person giving once:
 *
 *  1. The page: a signed note of when it was handed out, a proof only its own script
 *     writes, and a field only a machine fills in (@/lib/give/form-guard). Each note
 *     starts one gift.
 *  2. Per source: the visitor's address (an IPv6 address as its /64), their email when
 *     given (plus-tags and Gmail dots folded away), their device (the site's device
 *     cookie, else the browser on that network): 5 gifts an hour and 10 a day; the whole
 *     /24 or /48 network 20 an hour and 60 a day.
 *  3. Everybody together: 200 gifts an hour. Counted straight from the Donation table;
 *     over it, or when it cannot be counted, every gift is refused ("paused": it fails
 *     closed) and the owner is emailed once.
 *  4. Velocity on failures: 3 failed payments in 24 hours from one address, email or card
 *     (Stripe's card fingerprint, known before the charge because the server confirms
 *     the payment) and that source is blocked for 24 hours.
 *  5. Small-gift bursts: more than 3 gifts under US$5 in a day from one source is
 *     testing, not giving.
 *  6. Nothing about a decline goes back to the browser; the page says one sentence.
 *  7. A gift that succeeds on a card or from a source with failures today is flagged for
 *     the console (refund it as fraud before it becomes a chargeback).
 *  8. 3-D Secure whenever the card's bank asks, Stripe's Radar session from the page, and
 *     the Radar rules the owner can add (docs/give.md).
 *
 * Nothing here stores an address, an email or a card: only HMAC-SHA256 digests under the
 * "give-risk" key (HKDF from SESSION_SECRET), pruned after 30 days.
 */

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

export const GIVE_LIMITS = {
  sourceHour: { windowMs: HOUR, max: 5 },
  sourceDay: { windowMs: DAY, max: 10 },
  networkHour: { windowMs: HOUR, max: 20 },
  networkDay: { windowMs: DAY, max: 60 },
} as const satisfies Record<string, RatePolicy>;

/** Gifts started across the whole site in an hour before giving pauses. */
export const SITE_HOURLY_CEILING = 200;
export const SMALL_GIFT_CENTS = 500;
export const SMALL_GIFTS_PER_DAY = 3;
export const FAILURES_TO_BLOCK = 3;
export const BLOCK_MS = DAY;
/** A spike of failed payments across the site in an hour that emails the owner. */
export const DECLINE_SPIKE_PER_HOUR = 10;
export const RISK_EVENTS_KEPT_MS = 30 * DAY;

export type RiskSubject = "ip" | "network" | "email" | "device" | "card" | "intent" | "site";

export function riskHash(subject: RiskSubject, value: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("give-risk"))
    .update(`${subject}:${value}`)
    .digest("base64url");
}

/** An email as a tester's variations of it collapse: lower case, no +tag, no dots in a Gmail name. */
export function emailForRisk(address: string): string {
  const lower = address.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at <= 0) return lower;
  let local = lower.slice(0, at).split("+")[0] ?? "";
  const domain = lower.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") local = local.replace(/\./g, "");
  return `${local}@${domain === "googlemail.com" ? "gmail.com" : domain}`;
}

function ipv6Groups(ip: string): number[] | null {
  if (isIP(ip) !== 6) return null;
  let text = ip.toLowerCase();
  const tail = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (tail !== null) {
    const [a, b, c, d] = tail.slice(1).map(Number) as [number, number, number, number];
    text = `${text.slice(0, tail.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = "", rest = ""] = text.split("::");
  const left = head === "" ? [] : head.split(":");
  const right = rest === "" ? [] : rest.split(":");
  const groups = text.includes("::")
    ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  if (groups.length !== 8) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

/**
 * An address as the guard counts it: IPv4 as itself (IPv4-mapped and NAT64 forms read
 * as the IPv4 address), IPv6 as its /64 (one home or server is handed a whole /64, so a
 * script could otherwise take a fresh address for every request); and its network, the
 * /24 or the /48.
 */
export function addressForRisk(raw: string): { address: string; network: string } {
  const ip = raw.trim().replace(/%.*$/, "");
  if (isIP(ip) === 4) return { address: ip, network: ip.split(".").slice(0, 3).join(".") };
  const groups = ipv6Groups(ip);
  if (groups === null) return { address: ip, network: ip };
  const mapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  const nat64 =
    groups[0] === 0x64 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0);
  if (mapped || nat64) {
    const v4 = [groups[6]! >> 8, groups[6]! & 0xff, groups[7]! >> 8, groups[7]! & 0xff].join(".");
    return { address: v4, network: v4.split(".").slice(0, 3).join(".") };
  }
  const hex = groups.map((g) => g.toString(16));
  return { address: `${hex.slice(0, 4).join(":")}::/64`, network: hex.slice(0, 3).join(":") };
}

export type RiskKeys = { ip: string; network: string; email: string | null; device: string };

export function riskKeysFor(input: {
  ip: string;
  email?: string | null;
  deviceCredential?: string | null;
  userAgent?: string | null;
}): RiskKeys {
  const where = addressForRisk(input.ip);
  const device =
    input.deviceCredential && input.deviceCredential.length >= 32
      ? riskHash("device", `cookie:${input.deviceCredential}`)
      : riskHash("device", `agent:${(input.userAgent ?? "").trim()}\n${where.network}`);
  return {
    ip: riskHash("ip", where.address),
    network: riskHash("network", where.network),
    email: input.email ? riskHash("email", emailForRisk(input.email)) : null,
    device,
  };
}

/** Why a gift was not started. The page is never told which, beyond "later" or "paused". */
export type GuardRefusal =
  | "blocked"
  | "card_blocked"
  | "small_burst"
  | "source_hour"
  | "source_day"
  | "form_reused"
  | "paused"
  | "unavailable";

export type GuardVerdict = { ok: true } | { ok: false; reason: GuardRefusal };

export type RiskDb = Pick<PrismaClient, "donation" | "giftRiskEvent">;
export type Limiter = (key: string, policy: RatePolicy) => Promise<{ ok: boolean }>;

const defaultLimiter: Limiter = (key, policy) => rateLimit(key, policy);

/**
 * Whether a subject is blocked: a block written in the last 24 hours, or 3 failed
 * payments in the last 24 hours (the block is written when the third arrives).
 */
export async function isBlocked(
  db: RiskDb,
  subject: "ip" | "email" | "card",
  hash: string,
  now: Date,
): Promise<boolean> {
  const since = new Date(now.getTime() - BLOCK_MS);
  const block = await db.giftRiskEvent.findFirst({
    where: { kind: "block", subject, subjectHash: hash, createdAt: { gt: since } },
    select: { id: true },
  });
  if (block) return true;
  const failures = await db.giftRiskEvent.count({
    where: { kind: "failure", subject, subjectHash: hash, createdAt: { gt: since } },
  });
  return failures >= FAILURES_TO_BLOCK;
}

/** Failed payments from a subject in the last 24 hours. */
export async function failuresWithinDay(
  db: RiskDb,
  subject: RiskSubject,
  hash: string,
  now: Date,
): Promise<number> {
  return db.giftRiskEvent.count({
    where: {
      kind: "failure",
      subject,
      subjectHash: hash,
      createdAt: { gt: new Date(now.getTime() - DAY) },
    },
  });
}

/**
 * Whether this source may start a gift now, counting it when it may. Reads first (blocks,
 * small-gift bursts, the site's hour), then takes from the source's own allowances, so a
 * refused tester never uses up the site's hour. Anything that cannot be read refuses the
 * gift ("unavailable"); it never lets one by.
 */
export async function checkGiveGuard(
  db: RiskDb,
  keys: RiskKeys,
  giftCents: number,
  formNonce: string,
  now: Date,
  limit: Limiter = defaultLimiter,
): Promise<GuardVerdict> {
  try {
    if (await isBlocked(db, "ip", keys.ip, now)) return { ok: false, reason: "blocked" };
    if (keys.email && (await isBlocked(db, "email", keys.email, now))) {
      return { ok: false, reason: "blocked" };
    }
    if (giftCents < SMALL_GIFT_CENTS) {
      const since = new Date(now.getTime() - DAY);
      const sources: Array<{ column: "ipHash" | "emailHash" | "deviceHash"; hash: string }> = [
        { column: "ipHash", hash: keys.ip },
        { column: "deviceHash", hash: keys.device },
      ];
      if (keys.email) sources.push({ column: "emailHash", hash: keys.email });
      for (const source of sources) {
        const small = await db.donation.count({
          where: {
            [source.column]: source.hash,
            giftCents: { lt: SMALL_GIFT_CENTS },
            createdAt: { gt: since },
          },
        });
        if (small >= SMALL_GIFTS_PER_DAY) return { ok: false, reason: "small_burst" };
      }
    }
    const lastHour = await db.donation.count({
      where: { createdAt: { gt: new Date(now.getTime() - HOUR) } },
    });
    if (lastHour >= SITE_HOURLY_CEILING) return { ok: false, reason: "paused" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!(await limit(`give-form:${formNonce}`, { windowMs: DAY, max: 1 })).ok) {
    return { ok: false, reason: "form_reused" };
  }
  const per: Array<[string, RatePolicy, RatePolicy]> = [
    [`give:ip:${keys.ip}`, GIVE_LIMITS.sourceHour, GIVE_LIMITS.sourceDay],
    [`give:device:${keys.device}`, GIVE_LIMITS.sourceHour, GIVE_LIMITS.sourceDay],
    [`give:network:${keys.network}`, GIVE_LIMITS.networkHour, GIVE_LIMITS.networkDay],
  ];
  if (keys.email)
    per.push([`give:email:${keys.email}`, GIVE_LIMITS.sourceHour, GIVE_LIMITS.sourceDay]);
  for (const [key, hour, day] of per) {
    if (!(await limit(`${key}:h`, hour)).ok) return { ok: false, reason: "source_hour" };
    if (!(await limit(`${key}:d`, day)).ok) return { ok: false, reason: "source_day" };
  }
  return { ok: true };
}

/** Whether the card that is about to pay is blocked (3 failures on it in a day). */
export async function isCardBlocked(db: RiskDb, cardHash: string, now: Date): Promise<boolean> {
  try {
    return await isBlocked(db, "card", cardHash, now);
  } catch {
    return true;
  }
}

export type FailureFacts = {
  /** The failed charge, else the PaymentIntent and its failure count: one row per failure. */
  key: string;
  paymentIntentId: string | null;
  giftCents: number;
  keys: { ip: string | null; email: string | null; device: string | null; card: string | null };
};

/**
 * One failed payment, counted once against each thing that identifies it (seeing the
 * same failure twice writes nothing more). When a subject reaches 3 failures in a day a
 * block is written for it, so it stays blocked for the next 24 hours.
 */
export async function recordFailure(db: RiskDb, facts: FailureFacts, now: Date): Promise<void> {
  const rows: Array<{ subject: RiskSubject; subjectHash: string }> = [];
  if (facts.paymentIntentId) rows.push({ subject: "intent", subjectHash: facts.paymentIntentId });
  if (facts.keys.ip) rows.push({ subject: "ip", subjectHash: facts.keys.ip });
  if (facts.keys.email) rows.push({ subject: "email", subjectHash: facts.keys.email });
  if (facts.keys.device) rows.push({ subject: "device", subjectHash: facts.keys.device });
  if (facts.keys.card) rows.push({ subject: "card", subjectHash: facts.keys.card });
  if (rows.length === 0) return;
  const created = await db.giftRiskEvent.createMany({
    data: rows.map((row) => ({
      kind: "failure",
      ...row,
      giftCents: facts.giftCents,
      eventKey: `failure:${facts.key}:${row.subject}`,
      createdAt: now,
    })),
    skipDuplicates: true,
  });
  if (created.count === 0) return;
  for (const row of rows) {
    if (row.subject !== "ip" && row.subject !== "email" && row.subject !== "card") continue;
    const failures = await failuresWithinDay(db, row.subject, row.subjectHash, now);
    if (failures >= FAILURES_TO_BLOCK) {
      await db.giftRiskEvent.createMany({
        data: [
          {
            kind: "block",
            subject: row.subject,
            subjectHash: row.subjectHash,
            eventKey: `block:${row.subject}:${row.subjectHash}:${Math.floor(now.getTime() / BLOCK_MS)}`,
            createdAt: now,
          },
        ],
        skipDuplicates: true,
      });
    }
  }
}

/** Whether a source or card had failed payments today: a success from it is flagged. */
export async function hadFailuresToday(
  db: RiskDb,
  keys: { ip: string; email: string | null; card: string | null },
  now: Date,
): Promise<boolean> {
  try {
    const subjects: Array<[RiskSubject, string]> = [["ip", keys.ip]];
    if (keys.email) subjects.push(["email", keys.email]);
    if (keys.card) subjects.push(["card", keys.card]);
    for (const [subject, hash] of subjects) {
      if ((await failuresWithinDay(db, subject, hash, now)) > 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Writes a one-off event (an alert sent today, the hour the ceiling was met) and says
 * whether this call wrote it, so a thing meant to happen once happens once.
 */
export async function claimOnce(
  db: RiskDb,
  eventKey: string,
  kind: "alert" | "ceiling",
  now: Date,
): Promise<boolean> {
  try {
    const created = await db.giftRiskEvent.createMany({
      data: [{ kind, subject: "site", subjectHash: "all", eventKey, createdAt: now }],
      skipDuplicates: true,
    });
    return created.count === 1;
  } catch {
    return false;
  }
}

/** Failed payments across the site in the last hour. */
export async function siteFailuresLastHour(db: RiskDb, now: Date): Promise<number> {
  return db.giftRiskEvent.count({
    where: {
      kind: "failure",
      subject: "intent",
      createdAt: { gt: new Date(now.getTime() - HOUR) },
    },
  });
}

export async function pruneRiskEvents(db: RiskDb, now: Date): Promise<number> {
  const { count } = await db.giftRiskEvent.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - RISK_EVENTS_KEPT_MS) } },
  });
  return count;
}
