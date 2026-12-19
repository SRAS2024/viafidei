/**
 * Parish websites confirmed by the parish's own address and independent signals (owner,
 * 2026-12-05: the software "should always be trying to match a website to each given
 * parish by verification of address and if not it will just show that parish's about
 * card"; "very efficient and smart"; "it can use railway resources").
 *
 * The apps and the site show a parish's website only when "website" is in the payload's
 * `verifiedFields` (parish-confirmed.ts). Official directories confirmed ~700; most of the
 * ~28,600 websites on file came from OpenStreetMap and stay hidden. This module walks the
 * catalog in bounded batches. It runs on Railway as the cron service
 * `parish-website-check` (scripts/parishes/website-check-cron.ts), never on the Mac's
 * worker. For each parish with a website and a numbered street on file, it reads that site
 * (safe-fetch.ts) and confirms the website when a page shows the parish's address and at
 * least one more signal agrees (website-check.ts). Nothing is ever removed:
 *
 *   - confirmed → "website" joins `verifiedFields` (the row is snapshotted into
 *     PublishedContentVersion first, its version and updatedAt move so the apps' change
 *     feed carries it) and the evidence goes to the internal ParishFieldVerification table
 *     (field "website", method "address-match", source kind "parish_site"): the URL, the
 *     page, what matched, every signal, an excerpt, the date. Sources and dates never
 *     enter the payload.
 *   - re-checked every 90 days, first with a conditional request for the confirming page
 *     (a 304 costs one request). A re-check that fails twice for a passing reason (the site
 *     down) or once for a lasting one (the address gone) marks the check "stale" (listed on
 *     the Diagnostics page, and logged as a review item); the website stays shown until
 *     the owner decides (his rule: no fix may reduce content without his own yes).
 *   - not confirmed → the check is recorded ("unconfirmable", with its outcome) and tried
 *     again later: sooner for a site that was down (7 days, doubling to 120), later for a
 *     site that does not show the address (120 days), at once when the website or the
 *     address on file changes. Nothing is re-checked before it is due.
 *   - taken over, parked or moved away (any shown website, official ones through a health
 *     check every 30 days, or 2 days after one that could not tell) → hidden only when a
 *     second reading at least 24 hours after the first finds it so again (STRIKE_GAP_MS);
 *     the first is recorded as a suspicion and the site read again a day later. A site
 *     that does not answer is never hidden.
 *
 * Writes: a confirmation is one short transaction (it changes the listing); every other
 * check is written in batches of 25 (one statement each).
 *
 * A website an official directory confirmed (another method) is never re-checked or
 * touched here. A parish's other confirmed details are untouched.
 *
 * Switches (the cron service's variables): PARISH_WEBSITE_CHECK=off pauses it;
 * PARISH_WEBSITE_CHECK_LIMIT (parishes a run), _CONCURRENCY (sites at once),
 * _BUDGET_MS (a run's wall clock), _RUN_REQUESTS (requests a run) and _DAILY_REQUESTS
 * (requests a UTC day) bound it.
 */
import { randomUUID } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

import { confirmedParishFields } from "@/lib/content-shared/parish-confirmed";
import { SafeFetcher } from "@/lib/parish-verification/safe-fetch";
import {
  checkParishWebsite,
  checkWebsiteHealth,
  notReadCheck,
  type HtmlFetcher,
  type PreviousConfirmation,
  type WebsiteCheck,
  type WebsiteHealth,
  type WebsiteOutcome,
  type WebsiteSignals,
} from "@/lib/parish-verification/website-check";

import { writeAdminWorkerLog } from "./logs";
import {
  DAY_KEY,
  SUMMARY_KEY,
  SUSPICION_STANDS_MS,
  WEBSITE_MATCH_METHOD,
  readMemoryValue,
  websiteMatchEnabled,
} from "./parish-website-match-summary";

export { WEBSITE_MATCH_METHOD, websiteMatchEnabled };

const CURSOR_KEY = "parish-website-match";
const DAY_MS = 24 * 60 * 60 * 1000;
const LOCK_TIMEOUT_MS = 3000;
const STATEMENT_TIMEOUT_MS = 10_000;
const WRITE_BATCH = 25;

/** Re-check cadence for a confirmed website, and for one marked stale. */
export const RECHECK_CONFIRMED_MS = 90 * DAY_MS;
export const RECHECK_STALE_MS = 30 * DAY_MS;

/** When an unconfirmed check is tried again, by outcome. */
const RETRY_AFTER_MS: Record<WebsiteOutcome, number> = {
  confirmed: RECHECK_CONFIRMED_MS,
  "single-signal": 120 * DAY_MS,
  "no-address-match": 120 * DAY_MS,
  "address-differs": 120 * DAY_MS,
  "name-missing": 120 * DAY_MS,
  "directory-page": 180 * DAY_MS,
  "generic-page": 180 * DAY_MS,
  parked: 180 * DAY_MS,
  placeholder: 120 * DAY_MS,
  hijacked: 180 * DAY_MS,
  merged: 180 * DAY_MS,
  "moved-away": 180 * DAY_MS,
  "bot-challenge": 14 * DAY_MS,
  // Small sites often serve an incomplete certificate chain; Node does not repair it, so
  // trying weekly would never succeed (verification itself always stays on).
  "tls-error": 180 * DAY_MS,
  // Never stored: a parish not read because the run's budget ran out is simply not done.
  budget: 0,
  "communion-doubt": 365 * DAY_MS,
  "needs-browser": 180 * DAY_MS,
  "no-street-on-file": 180 * DAY_MS,
  "denied-host": 365 * DAY_MS,
  "robots-disallowed": 90 * DAY_MS,
  unreachable: 7 * DAY_MS,
  "http-error": 7 * DAY_MS,
  "not-html": 180 * DAY_MS,
  "giving-redirect": 365 * DAY_MS,
  "blocked-address": 365 * DAY_MS,
  "bad-url": 365 * DAY_MS,
};

/**
 * Verdicts that hide a website whoever confirmed it (official directories included): a
 * domain taken over by spam, a parked domain, a redirect to a site that does not name the
 * parish. The data stays; "website" leaves verifiedFields after a snapshot, the finding is
 * recorded for the owner, and a later healthy check puts it back. Never on one reading:
 * see STRIKE_GAP_MS.
 */
export const SUPPRESSING: ReadonlySet<string> = new Set(["hijacked", "parked", "moved-away"]);

/**
 * Two bad readings, at least this far apart, before a shown website is hidden (the owner's
 * decision for 1.5, "Parish tab website"). The first is only recorded, as a suspicion (the
 * health verdict "suspect", or `suspect` in an address-match check's value), and the site is
 * read again in full a day later: a second bad reading hides it, a good one (healthy, or the
 * address confirmed) clears the suspicion, and one that cannot tell (the site did not
 * answer) keeps it waiting. A suspicion no second bad reading follows within
 * SUSPECT_LAPSE_MS is forgotten, so a site that stays silent is not read every day for ever.
 */
export const STRIKE_GAP_MS = DAY_MS;
/** A suspect website is read again a day after its last check. */
export const SUSPECT_RECHECK_MS = DAY_MS;
/** A suspicion stands for a week (the admin console's list reads the same constant). */
export const SUSPECT_LAPSE_MS = SUSPICION_STANDS_MS;

/** Every officially confirmed website's health is looked at every 30 days... */
const HEALTH_EVERY_MS = 30 * DAY_MS;
/** ...and after 2 days when its health could not be told (the site did not answer). */
export const HEALTH_UNKNOWN_RECHECK_MS = 2 * DAY_MS;
const HEALTH_KEY_FIELD = "websiteHealth";

/** A first bad reading of a shown website, waiting for a second before it is hidden. */
export interface Suspicion {
  /** What it found: hijacked, parked or moved-away. */
  verdict: string;
  /** When (ISO): the second reading must come at least STRIKE_GAP_MS later. */
  at: string;
  detail: string;
}

/**
 * The suspicion a stored check holds for this website while it stands: the same website it
 * was found on, and less than SUSPECT_LAPSE_MS old. Null otherwise.
 */
export function standingSuspicion(
  value: { url?: unknown; suspect?: unknown } | null | undefined,
  website: string | null,
  now: number,
): Suspicion | null {
  const s = value?.suspect;
  if (!s || typeof s !== "object") return null;
  const { verdict, at, detail } = s as Partial<Record<keyof Suspicion, unknown>>;
  if (typeof verdict !== "string" || typeof at !== "string") return null;
  if ((value?.url ?? null) !== website) return null; // another website: a fresh start
  const found = Date.parse(at);
  if (!Number.isFinite(found) || now - found >= SUSPECT_LAPSE_MS) return null;
  return { verdict, at, detail: typeof detail === "string" ? detail : "" };
}

/**
 * What a reading does to a shown website: nothing ("none": not bad, or nothing shown to
 * hide), a first strike (recorded, still shown), one too early to count ("early": less than
 * STRIKE_GAP_MS after the first, still shown) or the second strike (hidden).
 */
export type Strike = "none" | "first" | "early" | "second";

export function strikeOf(
  bad: boolean,
  shown: boolean,
  suspicion: Suspicion | null,
  now: number,
): Strike {
  if (!bad || !shown) return "none";
  if (!suspicion) return "first";
  return now - Date.parse(suspicion.at) >= STRIKE_GAP_MS ? "second" : "early";
}

/**
 * How long after its hiding a website hidden on ONE bad reading is read again every day.
 * Until 1.5 (2026-12-05 to the 1.5 deploy) one hijacked, parked or moved-away reading hid a
 * website at once. Those are caught up: read again a day after their last check, as a
 * suspicion is, until a reading settles them. A second bad reading a day or more after the
 * first is the second strike the rule asks for: the website stays hidden, and the record
 * says when the first was (firstFoundAt), which ends the catch-up. A healthy reading (or its
 * address confirmed again) shows it. One that cannot tell keeps it hidden and waiting. After
 * this long the hidden website is read with the others, every 30 days, as before.
 */
export const ONE_READING_CATCH_UP_MS = 30 * DAY_MS;

/**
 * When a website was hidden on one bad reading (ONE_READING_CATCH_UP_MS): the health record's
 * `suppressedAt`, for a hidden verdict whose record has no `firstFoundAt` (every website
 * hidden since 1.5 has one), made for this website, less than ONE_READING_CATCH_UP_MS ago.
 * Null for any other record.
 */
export function hiddenOnOneReading(
  verdict: string | null | undefined,
  value: Record<string, unknown> | null | undefined,
  website: string | null,
  now: number,
): string | null {
  if (!verdict || !SUPPRESSING.has(verdict) || !value) return null;
  if (value.firstFoundAt != null) return null;
  const at = value.suppressedAt;
  if (typeof at !== "string" || (value.url ?? null) !== website) return null;
  const hidden = Date.parse(at);
  if (!Number.isFinite(hidden) || now - hidden >= ONE_READING_CATCH_UP_MS) return null;
  return at;
}

/**
 * A bad reading that settles a website hidden on one reading: the first reading's time when
 * this one is the second strike (a day or more later), else null.
 */
function settledHiding(oneReading: string | null, bad: boolean, now: number): string | null {
  if (!oneReading || !bad) return null;
  return now - Date.parse(oneReading) >= STRIKE_GAP_MS ? oneReading : null;
}

/** Outcomes that say the site is down for now, not that its address is gone. */
const PASSING: ReadonlySet<WebsiteOutcome> = new Set([
  "unreachable",
  "http-error",
  "robots-disallowed",
  "bot-challenge",
]);

export interface CheckValue {
  /** The website value the check was made for. */
  url: string;
  /** The address on file then (a change makes the parish due again). */
  address: string | null;
  outcome: WebsiteOutcome;
  finalUrl: string | null;
  page: string | null;
  locality: "postal" | "town" | null;
  exactNumber: boolean | null;
  nameFound: boolean;
  /** Every signal found (the evidence of a confirmation). */
  signals: WebsiteSignals | null;
  supporting: number;
  negatives: string[];
  /** The confirming page's validators, for the next conditional re-check. */
  validators: { page: string; etag: string | null; lastModified: string | null } | null;
  /** Failed checks in a row (for the retry backoff and the stale rule). */
  failures: number;
  firstConfirmedAt: string | null;
  lastConfirmedAt: string | null;
  detail: string;
  /** A first bad reading of the shown website, waiting for a second (STRIKE_GAP_MS). */
  suspect?: Suspicion;
}

export interface PriorCheck {
  verdict: string;
  method: string;
  checkedAt: Date;
  value: Partial<CheckValue> | null;
}

/** When a parish's website is next due, from its last check. */
export function nextCheckAt(prior: PriorCheck): number {
  const at = prior.checkedAt.getTime();
  // Found bad once and still shown: read again a day later, while the suspicion stands.
  const suspectAt = Date.parse(String(prior.value?.suspect?.at ?? ""));
  if (Number.isFinite(suspectAt) && at + SUSPECT_RECHECK_MS < suspectAt + SUSPECT_LAPSE_MS) {
    return at + SUSPECT_RECHECK_MS;
  }
  if (prior.verdict === "confirmed") {
    // A confirmed site that was just down is looked at again in a week.
    return at + ((prior.value?.failures ?? 0) > 0 ? 7 * DAY_MS : RECHECK_CONFIRMED_MS);
  }
  if (prior.verdict === "stale") return at + RECHECK_STALE_MS;
  const outcome = (prior.value?.outcome ?? "no-address-match") as WebsiteOutcome;
  const base = RETRY_AFTER_MS[outcome] ?? 120 * DAY_MS;
  if (PASSING.has(outcome)) {
    const failures = Math.max(1, prior.value?.failures ?? 1);
    return at + Math.min(120 * DAY_MS, base * 2 ** (failures - 1));
  }
  return at + base;
}

/** Whether a parish should be checked now. */
export function websiteMatchDue(args: {
  website: string | null;
  address: string | null;
  verifiedFields: ReadonlySet<string>;
  prior: PriorCheck | null;
  now: number;
  /** The website's health record (field "websiteHealth"), when it has one. */
  health?: { verdict: string | null; value: Record<string, unknown> | null } | null;
}): boolean {
  const { website, prior } = args;
  if (!website || !website.trim()) return false;
  if (!prior) {
    // Confirmed without a check of ours (the code-listed parishes, an official row lost):
    // an official confirmation is never re-checked here.
    return !args.verifiedFields.has("website");
  }
  if (prior.method !== WEBSITE_MATCH_METHOD) return false;
  if ((prior.value?.url ?? null) !== website) return true; // a new website
  // The owner withheld this website (verdict "withheld"): never re-checked or re-shown
  // unless the website itself changes.
  if (prior.verdict === "withheld") return false;
  if (prior.verdict === "confirmed" && !args.verifiedFields.has("website")) return true; // heal
  if (prior.verdict !== "confirmed" && prior.verdict !== "stale") {
    if ((prior.value?.address ?? null) !== (args.address ?? null)) return true; // a new address
  }
  // Hidden on one bad reading before 1.5: read again a day after its last check, until a
  // reading settles it (ONE_READING_CATCH_UP_MS).
  if (
    !args.verifiedFields.has("website") &&
    hiddenOnOneReading(args.health?.verdict, args.health?.value, website, args.now) &&
    prior.checkedAt.getTime() + SUSPECT_RECHECK_MS <= args.now
  ) {
    return true;
  }
  return nextCheckAt(prior) <= args.now;
}

function envNumber(name: string, fallback: number): number {
  const n = Number((process.env[name] ?? "").trim());
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export interface CandidateRow {
  id: string;
  slug: string;
  title: string;
  website: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  phone: string | null;
  diocese: string | null;
  latitude: number | null;
  longitude: number | null;
  verifiedFields: unknown;
  verdict: string | null;
  method: string | null;
  checkedAt: Date | null;
  value: Partial<CheckValue> | null;
  /** The website's health record (hidden or shown again by a check), when it has one. */
  healthVerdict?: string | null;
  healthValue?: Record<string, unknown> | null;
}

function priorOf(row: CandidateRow): PriorCheck | null {
  return row.verdict && row.method && row.checkedAt
    ? {
        verdict: row.verdict,
        method: row.method,
        checkedAt: new Date(row.checkedAt),
        value: row.value,
      }
    : null;
}

/**
 * The earlier confirmation of the same website, for a conditional re-check. None while a
 * suspicion is held: a taken-over site can leave the confirming page unchanged (a 304)
 * while its home page carries spam, so a suspect site is read in full.
 */
function previousOf(row: CandidateRow): PreviousConfirmation | null {
  const prior = priorOf(row);
  const v = prior?.value;
  if (prior?.verdict !== "confirmed" || v?.url !== row.website || !v?.validators?.page) {
    return null;
  }
  if (v.suspect) return null;
  return {
    page: v.validators.page,
    etag: v.validators.etag ?? null,
    lastModified: v.validators.lastModified ?? null,
    signals: v.signals ?? null,
  };
}

function hostKey(url: string | null): string {
  try {
    return new URL(url ?? "").hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

const readMemory = readMemoryValue;

/** A memory read that throws on a database error (a failed read must not count as "none"). */
async function readMemoryStrict(
  prisma: PrismaClient,
  key: string,
): Promise<Record<string, unknown> | null> {
  const row = await prisma.adminWorkerMemory.findUnique({
    where: { memoryType_memoryKey: { memoryType: "GENERIC", memoryKey: key } },
    select: { memoryValue: true },
  });
  const v = row?.memoryValue;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

const LEASE_KEY = "parish-website-match:lease";
const HOSTS_KEY = "parish-website-match:hosts";

/**
 * Take the run lease, or null when another run holds an unexpired one. One statement: the
 * row is created, or taken over only when its lease has ended, so two runs never both win.
 */
async function takeLease(prisma: PrismaClient, holder: string, until: Date): Promise<boolean> {
  const value = JSON.stringify({ holder, until: until.toISOString() });
  const rows = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `INSERT INTO "AdminWorkerMemory" ("id", "memoryType", "memoryKey", "memoryValue", "lastUsedAt", "createdAt", "updatedAt")
     VALUES ($1, 'GENERIC', $2, $3::jsonb, now(), now(), now())
     ON CONFLICT ("memoryType", "memoryKey") DO UPDATE
       SET "memoryValue" = EXCLUDED."memoryValue", "updatedAt" = now(), "lastUsedAt" = now()
     WHERE coalesce(("AdminWorkerMemory"."memoryValue"->>'until')::timestamptz, 'epoch') < now()
     RETURNING "id"`,
    `awm_${randomUUID()}`,
    LEASE_KEY,
    value,
  );
  return rows.length > 0;
}

async function releaseLease(prisma: PrismaClient, holder: string): Promise<void> {
  await prisma
    .$executeRawUnsafe(
      `UPDATE "AdminWorkerMemory"
          SET "memoryValue" = jsonb_build_object('holder', $2::text, 'until', 'epoch'), "updatedAt" = now()
        WHERE "memoryType" = 'GENERIC' AND "memoryKey" = $1 AND "memoryValue"->>'holder' = $2`,
      LEASE_KEY,
      holder,
    )
    .catch(() => undefined);
}

/**
 * Add requests to today's tally in one statement (a new UTC day starts at the given count),
 * so the daily budget holds even when a run is cut short.
 */
async function addRequestsToday(prisma: PrismaClient, day: string, n: number): Promise<void> {
  if (n <= 0) return;
  await prisma.$executeRawUnsafe(
    `INSERT INTO "AdminWorkerMemory" ("id", "memoryType", "memoryKey", "memoryValue", "lastUsedAt", "createdAt", "updatedAt")
     VALUES ($1, 'GENERIC', $2, jsonb_build_object('day', $3::text, 'requests', $4::int), now(), now(), now())
     ON CONFLICT ("memoryType", "memoryKey") DO UPDATE
       SET "memoryValue" = CASE
             WHEN "AdminWorkerMemory"."memoryValue"->>'day' = $3::text
               THEN jsonb_build_object('day', $3::text, 'requests',
                      coalesce(("AdminWorkerMemory"."memoryValue"->>'requests')::int, 0) + $4::int)
             ELSE jsonb_build_object('day', $3::text, 'requests', $4::int)
           END,
           "updatedAt" = now(), "lastUsedAt" = now()`,
    `awm_${randomUUID()}`,
    DAY_KEY,
    day,
    n,
  );
}

async function writeMemory(prisma: PrismaClient, key: string, value: Record<string, unknown>) {
  await prisma.adminWorkerMemory
    .upsert({
      where: { memoryType_memoryKey: { memoryType: "GENERIC", memoryKey: key } },
      update: { memoryValue: value as never, lastUsedAt: new Date() },
      create: {
        memoryType: "GENERIC",
        memoryKey: key,
        memoryValue: value as never,
        lastUsedAt: new Date(),
      },
    })
    .catch(() => undefined);
}

/**
 * How many published parishes hold a website on each host shared by two or more. Counted
 * at most every 6 hours (kept in AdminWorkerMemory, since every cron run is a new process)
 * and only when a run has something due.
 */
let sharedHostsCache: { at: number; hosts: Map<string, number>; withWebsite: number } | null = null;

async function sharedHosts(prisma: PrismaClient, now: number, write: boolean) {
  if (sharedHostsCache && now - sharedHostsCache.at < 6 * 60 * 60 * 1000) return sharedHostsCache;
  const stored = await readMemory(prisma, HOSTS_KEY);
  const storedAt = typeof stored?.at === "string" ? Date.parse(stored.at) : NaN;
  if (stored && Number.isFinite(storedAt) && now - storedAt < 6 * 60 * 60 * 1000) {
    sharedHostsCache = {
      at: storedAt,
      hosts: new Map(Object.entries((stored.hosts as Record<string, number>) ?? {})),
      withWebsite: Number(stored.withWebsite ?? 0),
    };
    return sharedHostsCache;
  }
  const rows = await prisma.$queryRawUnsafe<Array<{ host: string | null; n: number }>>(
    `SELECT lower(regexp_replace(substring("payload"->>'website' from '^[A-Za-z]+://([^/:?#]+)'), '^www\\.', '')) AS host,
            count(*)::int AS n
       FROM "PublishedContent"
      WHERE "contentType" = 'PARISH' AND "isPublished" AND coalesce("payload"->>'website', '') <> ''
      GROUP BY 1`,
  );
  const hosts = new Map<string, number>();
  let withWebsite = 0;
  for (const r of rows) {
    withWebsite += r.n;
    if (r.host && r.n > 1) hosts.set(r.host, r.n);
  }
  sharedHostsCache = { at: now, hosts, withWebsite };
  if (write) {
    await writeMemory(prisma, HOSTS_KEY, {
      at: new Date(now).toISOString(),
      withWebsite,
      hosts: Object.fromEntries(hosts),
    });
  }
  return sharedHostsCache;
}

/** Test seam: forget the shared-host counts. */
export function resetSharedHostCache(): void {
  sharedHostsCache = null;
}

async function loadBatch(prisma: PrismaClient, cursorId: string | null, take: number) {
  return prisma.$queryRawUnsafe<CandidateRow[]>(
    `SELECT c."id", c."slug", c."title",
            c."payload"->>'website' AS "website", c."payload"->>'address' AS "address",
            c."payload"->>'city' AS "city", c."payload"->>'postalCode' AS "postalCode",
            c."payload"->>'phone' AS "phone", c."payload"->>'diocese' AS "diocese",
            c."latitude", c."longitude",
            c."payload"->'verifiedFields' AS "verifiedFields",
            v."verdict", v."method", v."checkedAt", v."value",
            h."verdict" AS "healthVerdict", h."value" AS "healthValue"
       FROM "PublishedContent" c
       LEFT JOIN "ParishFieldVerification" v ON v."contentId" = c."id" AND v."field" = 'website'
       LEFT JOIN "ParishFieldVerification" h
         ON h."contentId" = c."id" AND h."field" = '${HEALTH_KEY_FIELD}'
      WHERE c."contentType" = 'PARISH' AND c."isPublished"
        AND c."id" > $1
        AND coalesce(c."payload"->>'website', '') <> ''
      ORDER BY c."id"
      LIMIT $2`,
    cursorId ?? "",
    take,
  );
}

/** An officially confirmed website due for its health check. */
export interface HealthRow {
  id: string;
  slug: string;
  title: string;
  website: string | null;
  verifiedFields: unknown;
  healthVerdict: string | null;
  healthValue: Record<string, unknown> | null;
}

/**
 * hiddenOnOneReading in SQL, over the health record `h` and the listing `c` ($6: the oldest
 * hiding still caught up). Times are compared as the ISO text they are stored as.
 */
const ONE_READING_SQL = `(h."verdict" IN ('hijacked', 'parked', 'moved-away')
      AND h."value"->>'firstFoundAt' IS NULL
      AND coalesce(h."value"->>'suppressedAt', '') > $6
      AND h."value"->>'url' = c."payload"->>'website')`;

/**
 * Officially confirmed websites due for a health check, at most `take`: every 30 days, after
 * 2 days when the last check could not tell (`unknown`), a day after a first bad reading
 * (`suspect`) and after the last reading of one hidden on one reading before 1.5
 * (hiddenOnOneReading), and at once when the website changed. Never checked first, then
 * suspects and those hidden on one reading, then the oldest. Not walked by the cursor, so a
 * taken-over site is found within days, not at the next lap of the catalog.
 */
async function loadHealthBatch(prisma: PrismaClient, now: number, take: number) {
  return prisma.$queryRawUnsafe<HealthRow[]>(
    `SELECT c."id", c."slug", c."title", c."payload"->>'website' AS "website",
            c."payload"->'verifiedFields' AS "verifiedFields",
            h."verdict" AS "healthVerdict", h."value" AS "healthValue"
       FROM "PublishedContent" c
       JOIN "ParishFieldVerification" w
         ON w."contentId" = c."id" AND w."field" = 'website'
        AND w."method" <> $3 AND w."verdict" = 'confirmed'
       LEFT JOIN "ParishFieldVerification" h
         ON h."contentId" = c."id" AND h."field" = '${HEALTH_KEY_FIELD}'
      WHERE c."contentType" = 'PARISH' AND c."isPublished"
        AND coalesce(c."payload"->>'website', '') <> ''
        AND (h."id" IS NULL
             OR h."checkedAt" < ($1::timestamptz AT TIME ZONE 'UTC')
             OR (h."verdict" = 'unknown' AND h."checkedAt" < ($4::timestamptz AT TIME ZONE 'UTC'))
             OR (h."verdict" = 'suspect' AND h."checkedAt" < ($5::timestamptz AT TIME ZONE 'UTC'))
             OR (${ONE_READING_SQL} AND h."checkedAt" < ($5::timestamptz AT TIME ZONE 'UTC'))
             OR coalesce(h."value"->>'url', '') <> c."payload"->>'website')
      ORDER BY (h."id" IS NOT NULL),
               coalesce(h."verdict" = 'suspect' OR ${ONE_READING_SQL}, false) DESC,
               h."checkedAt" ASC, c."id"
      LIMIT $2`,
    new Date(now - HEALTH_EVERY_MS).toISOString(),
    take,
    WEBSITE_MATCH_METHOD,
    new Date(now - HEALTH_UNKNOWN_RECHECK_MS).toISOString(),
    new Date(now - SUSPECT_RECHECK_MS).toISOString(),
    new Date(now - ONE_READING_CATCH_UP_MS).toISOString(),
  );
}

/** What one health check does, decided before anything is written. */
export interface HealthPlan {
  /** hide: "website" leaves verifiedFields; show: it comes back; record: the finding only. */
  action: "hide" | "show" | "record";
  verdict: string;
  value: Record<string, unknown>;
  sourceUrl: string;
  /** A bad reading of a shown website that did not hide it (a first, or one too early). */
  suspected: boolean;
}

/**
 * Decide what one official website's health check does. Pure. A shown website is hidden
 * only by a second bad reading at least STRIKE_GAP_MS after the first; a site that could
 * not be read (`unknown`) is never hidden and keeps a suspicion waiting; a healthy one
 * clears it, and shows again a website a takeover had hidden (never one the owner hid
 * himself: the record must hold a bad verdict).
 */
export function planHealth(
  row: HealthRow,
  health: { status: WebsiteHealth; finalUrl: string | null; detail: string },
  now: Date,
): HealthPlan | null {
  if (health.status === "budget") return null; // not read: nothing to store
  const at = now.getTime();
  const iso = now.toISOString();
  const shown = confirmedParishFields(row.verifiedFields).has("website");
  const wasHidden = SUPPRESSING.has(row.healthVerdict ?? "");
  const prior = row.healthValue;
  const suspicion =
    row.healthVerdict === "suspect" ? standingSuspicion(prior, row.website, at) : null;
  // Hidden on one reading before 1.5, and still hidden: caught up (ONE_READING_CATCH_UP_MS).
  const oneReading = shown ? null : hiddenOnOneReading(row.healthVerdict, prior, row.website, at);
  const value: Record<string, unknown> = {
    url: row.website,
    finalUrl: health.finalUrl,
    detail: health.detail,
    confirmedBy: "official directory",
    // A hidden website keeps when it was hidden, and when it was first found bad.
    ...(wasHidden
      ? {
          suppressedAt: prior?.suppressedAt ?? null,
          ...(prior?.firstFoundAt != null ? { firstFoundAt: prior.firstFoundAt } : {}),
        }
      : {}),
  };
  const sourceUrl = health.finalUrl ?? row.website ?? "";
  const plan = (
    action: HealthPlan["action"],
    verdict: string,
    extra: Record<string, unknown> = {},
    suspected = false,
  ): HealthPlan => ({ action, verdict, value: { ...value, ...extra }, sourceUrl, suspected });

  if (SUPPRESSING.has(health.status)) {
    const strike = strikeOf(true, shown, suspicion, at);
    if (strike === "second") {
      return plan("hide", health.status, { suppressedAt: iso, firstFoundAt: suspicion!.at });
    }
    if (strike === "first") {
      const suspect: Suspicion = { verdict: health.status, at: iso, detail: health.detail };
      return plan("record", "suspect", { suspect }, true);
    }
    if (strike === "early") return plan("record", "suspect", { suspect: suspicion }, true);
    // Hidden on one reading before 1.5 and found bad again a day or more later: the second
    // strike. It stays hidden, now as the rule says, and its catch-up ends.
    const settled = settledHiding(oneReading, true, at);
    if (settled) return plan("record", health.status, { firstFoundAt: settled });
    return plan("record", health.status); // not shown: nothing to hide, the finding is kept
  }
  if (health.status === "healthy") {
    if (wasHidden && !shown) return plan("show", "healthy", { restoredAt: iso });
    return plan("record", "healthy"); // a suspicion, if any, is cleared
  }
  // Not readable now: never hides, never clears. A hidden website stays hidden until healthy.
  if (suspicion) return plan("record", "suspect", { suspect: suspicion });
  return plan("record", wasHidden ? row.healthVerdict! : "unknown");
}

export type RecordResult =
  | "confirmed"
  | "kept"
  | "stale"
  | "unconfirmed"
  | "suspected"
  | "changed"
  | "official";

/** One check's verdict and stored value, decided before anything is written. */
export interface PlannedCheck {
  row: CandidateRow;
  check: WebsiteCheck;
  verdict: "confirmed" | "stale" | "unconfirmable";
  value: CheckValue;
  /** True when the listing itself must change ("website" joins verifiedFields). */
  confirmsListing: boolean;
  /** True when a confirmation stopped holding (a review item is logged). */
  becameStale: boolean;
  /**
   * True when the website must be hidden now: taken over, parked or moved away, found so a
   * second time at least STRIKE_GAP_MS after the first.
   */
  suppress: boolean;
  /** The suspicion the first bad reading left (suppress then holds its date). */
  suspicion: Suspicion | null;
  /**
   * A website hidden on one reading before 1.5 (hiddenOnOneReading) that this check found bad
   * again a day or more later: the first reading's time, which its health record now keeps as
   * `firstFoundAt` (settleOneReadingHiding). It stays hidden. Null otherwise.
   */
  settles: string | null;
  result: RecordResult;
}

/** Decide how one check is stored. Pure. */
export function planCheck(row: CandidateRow, check: WebsiteCheck, now: Date): PlannedCheck | null {
  const prior = priorOf(row);
  if (prior && prior.method !== WEBSITE_MATCH_METHOD) return null; // official
  if (check.outcome === "budget") return null; // not read: nothing to store
  if (prior?.verdict === "withheld" && prior.value?.url === row.website) return null;
  const wasConfirmed = prior?.verdict === "confirmed" || prior?.verdict === "stale";
  const confirmed = check.outcome === "confirmed";
  const sameSite = (prior?.value?.url ?? null) === row.website;
  const shown = confirmedParishFields(row.verifiedFields);
  // Taken over, parked or moved away: hidden only when found so twice, a day or more apart.
  const suspicion = sameSite ? standingSuspicion(prior?.value, row.website, now.getTime()) : null;
  const strike = strikeOf(
    !confirmed && SUPPRESSING.has(check.outcome),
    shown.has("website"),
    suspicion,
    now.getTime(),
  );
  const held = strike === "first" || strike === "early";
  // Hidden on one reading before 1.5, still hidden, and found bad again a day or more later.
  const settles = settledHiding(
    shown.has("website")
      ? null
      : hiddenOnOneReading(row.healthVerdict, row.healthValue, row.website, now.getTime()),
    !confirmed && SUPPRESSING.has(check.outcome),
    now.getTime(),
  );

  let verdict: PlannedCheck["verdict"];
  let failures: number;
  if (confirmed) {
    verdict = "confirmed";
    failures = 0;
  } else if (held && wasConfirmed && sameSite) {
    // One bad reading of a shown website hides nothing: the check stays as it was (its
    // evidence kept) and the site is read again, in full, a day later. (A website changed
    // by hand is stale at once, as below: the old site's confirmation is not carried over.)
    verdict = prior!.verdict as "confirmed" | "stale";
    failures = prior!.value?.failures ?? 0;
  } else if (wasConfirmed) {
    failures = sameSite ? (prior!.value?.failures ?? 0) + 1 : 1;
    // A site that is down keeps its confirmation for a second try; an address gone from it
    // (or a site down twice) makes the check stale. A website someone changed by hand on a
    // confirmed listing that does not confirm is stale at once. The website stays shown
    // either way: the owner decides (the Diagnostics page lists stale checks).
    verdict =
      sameSite &&
      PASSING.has(check.outcome) &&
      failures < 2 &&
      prior!.verdict === "confirmed" &&
      !SUPPRESSING.has(check.outcome)
        ? "confirmed"
        : "stale";
  } else {
    verdict = "unconfirmable";
    failures = PASSING.has(check.outcome) ? (sameSite ? (prior?.value?.failures ?? 0) + 1 : 1) : 0;
  }
  const iso = now.toISOString();
  // A 304 or a site down once keeps the last confirmation's evidence.
  const keepEvidence = check.unchanged || (!confirmed && verdict === "confirmed");
  const pv = prior?.value;
  const value: CheckValue = {
    url: row.website ?? "",
    address: row.address,
    outcome: check.outcome,
    finalUrl: check.finalUrl,
    page: check.page ?? (keepEvidence ? (pv?.page ?? null) : null),
    locality: check.locality ?? (keepEvidence ? (pv?.locality ?? null) : null),
    exactNumber: check.exactNumber ?? (keepEvidence ? (pv?.exactNumber ?? null) : null),
    nameFound: check.nameFound || (keepEvidence && Boolean(pv?.nameFound)),
    signals: keepEvidence && !check.signals.address ? (pv?.signals ?? null) : check.signals,
    supporting: keepEvidence && !check.signals.address ? (pv?.supporting ?? 0) : check.supporting,
    negatives: check.negatives,
    validators: check.validators ?? (keepEvidence ? (pv?.validators ?? null) : null),
    failures,
    firstConfirmedAt: confirmed ? (pv?.firstConfirmedAt ?? iso) : (pv?.firstConfirmedAt ?? null),
    lastConfirmedAt: confirmed ? iso : (pv?.lastConfirmedAt ?? null),
    detail: check.detail.slice(0, 300),
  };
  // The suspicion waits for the second reading: a new one on a first strike; the standing one
  // on a strike too early to count, and on a reading that is neither good nor bad (the site
  // did not answer). A confirmation clears it, and the second strike settles it.
  const suspect: Suspicion | null =
    strike === "first"
      ? { verdict: check.outcome, at: iso, detail: check.detail.slice(0, 300) }
      : strike === "early" || (strike === "none" && !confirmed && !SUPPRESSING.has(check.outcome))
        ? suspicion
        : null;
  if (suspect) value.suspect = suspect;
  return {
    row,
    check,
    verdict,
    value,
    confirmsListing: confirmed && !shown.has("website"),
    becameStale: verdict === "stale" && prior?.verdict === "confirmed",
    suppress: strike === "second",
    suspicion: strike === "second" ? suspicion : null,
    settles,
    result: confirmed
      ? "confirmed"
      : held
        ? "suspected"
        : verdict === "stale"
          ? "stale"
          : verdict === "confirmed"
            ? "kept"
            : "unconfirmed",
  };
}

/** A parameter written as UTC wall time (the columns are timestamp without zone). */
const UTC = (n: number) => `($${n}::timestamptz AT TIME ZONE 'UTC')`;

/**
 * A confirmation that changes the listing: snapshot, "website" into verifiedFields,
 * version and updatedAt moved, and the evidence row, in one bounded transaction. A row
 * another writer holds is skipped (checked again next time), never waited on. Every time
 * stamp is the worker's clock stored as UTC, as Prisma stores them (the database's
 * CURRENT_TIMESTAMP would be in its session's zone).
 */
async function writeConfirmation(
  prisma: PrismaClient,
  plan: PlannedCheck,
  now: Date,
): Promise<RecordResult> {
  const { row, check } = plan;
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      const [live] = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          slug: string;
          title: string;
          subtitle: string | null;
          isPublished: boolean;
          payload: Record<string, unknown> | null;
          version: number;
          contentChecksum: string | null;
        }>
      >(
        `SELECT "id", "slug", "title", "subtitle", "isPublished", "payload", "version", "contentChecksum"
           FROM "PublishedContent" WHERE "id" = $1 FOR UPDATE`,
        row.id,
      );
      const payload = live?.payload && typeof live.payload === "object" ? live.payload : null;
      // The listing as it is now: the same website AND the same address the page matched
      // (the official loader may have moved it since the batch was read).
      if (
        !live ||
        !live.isPublished ||
        !payload ||
        payload.website !== row.website ||
        (payload.address ?? null) !== (row.address ?? null) ||
        (payload.city ?? null) !== (row.city ?? null) ||
        (payload.postalCode ?? null) !== (row.postalCode ?? null)
      ) {
        return "changed" as const;
      }
      const [existing] = await tx.$queryRawUnsafe<Array<{ method: string }>>(
        `SELECT "method" FROM "ParishFieldVerification" WHERE "contentId" = $1 AND "field" = 'website' FOR UPDATE`,
        row.id,
      );
      if (existing && existing.method !== WEBSITE_MATCH_METHOD) return "official" as const;
      const shown = confirmedParishFields(payload);
      if (!shown.has("website")) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "PublishedContentVersion"
             ("id", "publishedContentId", "contentType", "slug", "version", "title", "subtitle",
              "payload", "contentChecksum", "changeSummary", "reason", "changeKind", "qualityScore",
              "evidenceCount", "createdAt")
           VALUES ($1, $2, 'PARISH', $3, $4, $5, $6, $7::jsonb, $8, $9, 'parish-website-match',
                   'replace', 1, $11, ${UTC(10)})`,
          `pcv_${randomUUID()}`,
          live.id,
          live.slug,
          live.version,
          live.title,
          live.subtitle,
          JSON.stringify(payload),
          live.contentChecksum,
          `verify: website by its address and ${check.supporting} more signal(s) on ${hostKey(check.page)}`,
          now.toISOString(),
          1 + check.supporting,
        );
        await tx.$executeRawUnsafe(
          `UPDATE "PublishedContent"
              SET "payload" = jsonb_set("payload", '{verifiedFields}', $2::jsonb, true),
                  "contentChecksum" = NULL,
                  "version" = "version" + 1,
                  "updatedAt" = ${UTC(3)}
            WHERE "id" = $1`,
          live.id,
          JSON.stringify([...shown, "website"]),
          now.toISOString(),
        );
      }
      await upsertChecks(tx as unknown as PrismaClient, [plan], now);
      // Confirmed again after a takeover had hidden it: the health record says so.
      await tx.$executeRawUnsafe(
        `UPDATE "ParishFieldVerification"
            SET "verdict" = 'healthy', "checkedAt" = ${UTC(2)}, "updatedAt" = ${UTC(2)}
          WHERE "contentId" = $1 AND "field" = '${HEALTH_KEY_FIELD}'
            AND "verdict" IN ('hijacked', 'parked', 'moved-away')`,
        live.id,
        now.toISOString(),
      );
      return "confirmed" as const;
    },
    { maxWait: 5000, timeout: STATEMENT_TIMEOUT_MS + 5000 },
  );
}

/**
 * Many checks in one statement (jsonb_to_recordset). Only this module's own rows are ever
 * updated (method address-match); an official check is left as it is.
 */
async function upsertChecks(
  prisma: PrismaClient,
  plans: readonly PlannedCheck[],
  now: Date,
): Promise<void> {
  if (plans.length === 0) return;
  const rows = plans.map((p) => ({
    id: `pfv_${randomUUID()}`,
    contentId: p.row.id,
    value: p.value,
    verdict: p.verdict,
    sourceUrl: (p.check.page ?? p.check.finalUrl ?? p.row.website ?? "").slice(0, 2000),
    excerpt: p.check.excerpt ? p.check.excerpt.slice(0, 400) : null,
  }));
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ParishFieldVerification"
       ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId",
        "checkedAt", "evidenceExcerpt", "method", "createdAt", "updatedAt")
     SELECT x."id", x."contentId", 'website', x."value", x."verdict", 'parish_site', x."sourceUrl",
            NULL, ${UTC(2)}, x."excerpt", $3, ${UTC(2)}, ${UTC(2)}
       FROM jsonb_to_recordset($1::jsonb)
         AS x("id" text, "contentId" text, "value" jsonb, "verdict" text, "sourceUrl" text, "excerpt" text)
     ON CONFLICT ("contentId", "field") DO UPDATE
       SET "value" = EXCLUDED."value", "verdict" = EXCLUDED."verdict",
           "sourceUrl" = EXCLUDED."sourceUrl", "checkedAt" = EXCLUDED."checkedAt",
           "evidenceExcerpt" = coalesce(EXCLUDED."evidenceExcerpt", "ParishFieldVerification"."evidenceExcerpt"),
           "updatedAt" = EXCLUDED."updatedAt"
     WHERE "ParishFieldVerification"."method" = $3`,
    JSON.stringify(rows),
    now.toISOString(),
    WEBSITE_MATCH_METHOD,
  );
}

/** The health finding kept for the owner (field "websiteHealth", method "health-check"). */
async function writeHealth(
  db: PrismaClient,
  contentId: string,
  verdict: string,
  value: Record<string, unknown>,
  sourceUrl: string,
  now: Date,
): Promise<void> {
  await db.$executeRawUnsafe(
    `INSERT INTO "ParishFieldVerification"
       ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId",
        "checkedAt", "evidenceExcerpt", "method", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4::jsonb, $5, 'parish_site', $6, NULL, ${UTC(7)}, NULL, 'health-check',
             ${UTC(7)}, ${UTC(7)})
     ON CONFLICT ("contentId", "field") DO UPDATE
       SET "value" = EXCLUDED."value", "verdict" = EXCLUDED."verdict",
           "sourceUrl" = EXCLUDED."sourceUrl", "checkedAt" = EXCLUDED."checkedAt",
           "updatedAt" = EXCLUDED."updatedAt"`,
    `pfv_${randomUUID()}`,
    contentId,
    HEALTH_KEY_FIELD,
    JSON.stringify(value),
    verdict,
    sourceUrl.slice(0, 2000),
    now.toISOString(),
  );
}

/**
 * Show or hide a listing's website ("website" into or out of verifiedFields) after a
 * snapshot, only while the listing still holds the website the check read. Nothing else
 * in the listing changes; the website value itself always stays.
 */
async function setWebsiteShown(
  prisma: PrismaClient,
  row: { id: string; website: string | null },
  show: boolean,
  why: string,
  now: Date,
  health: { verdict: string; value: Record<string, unknown>; sourceUrl: string },
): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
      await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      const [live] = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          slug: string;
          title: string;
          subtitle: string | null;
          isPublished: boolean;
          payload: Record<string, unknown> | null;
          version: number;
          contentChecksum: string | null;
        }>
      >(
        `SELECT "id", "slug", "title", "subtitle", "isPublished", "payload", "version", "contentChecksum"
           FROM "PublishedContent" WHERE "id" = $1 FOR UPDATE`,
        row.id,
      );
      const payload = live?.payload && typeof live.payload === "object" ? live.payload : null;
      if (!live || !payload || payload.website !== row.website) return false;
      const shown = confirmedParishFields(payload);
      if (shown.has("website") !== show) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "PublishedContentVersion"
             ("id", "publishedContentId", "contentType", "slug", "version", "title", "subtitle",
              "payload", "contentChecksum", "changeSummary", "reason", "changeKind", "qualityScore",
              "evidenceCount", "createdAt")
           VALUES ($1, $2, 'PARISH', $3, $4, $5, $6, $7::jsonb, $8, $9, $10, 'replace', 1, 1, ${UTC(11)})`,
          `pcv_${randomUUID()}`,
          live.id,
          live.slug,
          live.version,
          live.title,
          live.subtitle,
          JSON.stringify(payload),
          live.contentChecksum,
          `${show ? "show" : "hide"} website: ${why}`.slice(0, 500),
          show ? "parish-website-restored" : "parish-website-suppressed",
          now.toISOString(),
        );
        const next = show ? [...shown, "website"] : [...shown].filter((f) => f !== "website");
        await tx.$executeRawUnsafe(
          `UPDATE "PublishedContent"
              SET "payload" = jsonb_set("payload", '{verifiedFields}', $2::jsonb, true),
                  "contentChecksum" = NULL,
                  "version" = "version" + 1,
                  "updatedAt" = ${UTC(3)}
            WHERE "id" = $1`,
          live.id,
          JSON.stringify(next),
          now.toISOString(),
        );
      }
      await writeHealth(
        tx as unknown as PrismaClient,
        live.id,
        health.verdict,
        health.value,
        health.sourceUrl,
        now,
      );
      return true;
    },
    { maxWait: 5000, timeout: STATEMENT_TIMEOUT_MS + 5000 },
  );
}

/**
 * An address-match confirmation whose re-checks found the site taken over twice, a day or
 * more apart: hidden.
 */
async function suppressFromCheck(
  prisma: PrismaClient,
  plan: PlannedCheck,
  now: Date,
  passId?: string,
): Promise<void> {
  const { row, check } = plan;
  const hidden = await setWebsiteShown(prisma, row, false, check.detail, now, {
    verdict: check.outcome,
    value: {
      url: row.website,
      finalUrl: check.finalUrl,
      detail: check.detail,
      suppressedAt: now.toISOString(),
      ...(plan.suspicion ? { firstFoundAt: plan.suspicion.at } : {}),
      confirmedBy: "address-match",
    },
    sourceUrl: check.finalUrl ?? row.website ?? "",
  });
  if (hidden)
    await recordSuppression(prisma, row, check.outcome, check.detail, "its own address", passId);
}

/**
 * A website hidden on one reading before 1.5, found bad a second time a day or more later
 * (PlannedCheck.settles): its health record keeps when the first reading was, and the latest
 * finding. It stays hidden; its catch-up ends.
 */
async function settleOneReadingHiding(
  prisma: PrismaClient,
  plan: PlannedCheck,
  now: Date,
): Promise<void> {
  if (!plan.settles) return;
  const { row, check } = plan;
  await prisma.$executeRawUnsafe(
    `UPDATE "ParishFieldVerification"
        SET "verdict" = $3,
            "value" = "value" || jsonb_build_object('firstFoundAt', $4::text, 'detail', $5::text,
                                                    'finalUrl', $6::text),
            "checkedAt" = ${UTC(2)}, "updatedAt" = ${UTC(2)}
      WHERE "contentId" = $1 AND "field" = '${HEALTH_KEY_FIELD}'
        AND "verdict" IN ('hijacked', 'parked', 'moved-away')
        AND "value"->>'firstFoundAt' IS NULL AND "value"->>'url' = $7`,
    row.id,
    now.toISOString(),
    check.outcome,
    plan.settles,
    check.detail.slice(0, 300),
    check.finalUrl,
    row.website,
  );
}

/** A website hidden for a hijack, parking or a move: recorded for the owner. */
async function recordSuppression(
  prisma: PrismaClient,
  row: { id: string; slug: string; title: string; website: string | null },
  verdict: string,
  detail: string,
  confirmedBy: string,
  passId?: string,
): Promise<void> {
  const existing = await prisma.humanReviewQueue
    .findFirst({
      where: {
        status: "PENDING",
        proposedAction: "PARISH_WEBSITE_SUPPRESSED",
        contentTitle: row.slug,
      },
      select: { id: true },
    })
    .catch(() => null);
  if (!existing) {
    await prisma.humanReviewQueue
      .create({
        data: {
          contentType: "PARISH",
          contentTitle: row.slug,
          proposedAction: "PARISH_WEBSITE_SUPPRESSED",
          reason: `"${row.title}": its website (${row.website}, confirmed by ${confirmedBy}) is hidden: ${detail}, found by two checks at least a day apart. The website value is kept; it is shown again when a later check finds the site healthy.`,
          confidence: 0.9,
          sourceEvidence: { website: row.website, verdict, detail, confirmedBy } as never,
          blockingGate: "parish-website-health",
          neededAction:
            "Nothing, unless the parish has a new website: the owner may set it, or keep this one hidden.",
          nextAutomatedAction: "The site is checked again in 30 days and shown again if healthy.",
          status: "PENDING",
        },
      })
      .catch(() => undefined);
  }
  await writeAdminWorkerLog(prisma, {
    passId: passId ?? null,
    category: "VALIDATION",
    severity: "WARN",
    eventName: "parish_website_suppressed",
    message: `PARISH/${row.slug}: website hidden (${verdict}): ${detail}`,
    contentType: "PARISH",
    relatedEntityId: row.id,
    safeMetadata: { website: row.website, verdict, confirmedBy },
  }).catch(() => undefined);
}

/** Store one check now (the batched path is in runParishWebsiteMatch). */
export async function recordWebsiteCheck(
  prisma: PrismaClient,
  row: CandidateRow,
  check: WebsiteCheck,
  now: Date,
  opts: { passId?: string } = {},
): Promise<RecordResult> {
  const plan = planCheck(row, check, now);
  if (!plan) return "official";
  if (plan.confirmsListing) return writeConfirmation(prisma, plan, now);
  await upsertChecks(prisma, [plan], now);
  if (plan.suppress) await suppressFromCheck(prisma, plan, now, opts.passId);
  else if (plan.becameStale) await afterStale(prisma, plan, opts.passId);
  await settleOneReadingHiding(prisma, plan, now);
  return plan.result;
}

/** A confirmation that no longer holds: the owner decides (the website stays shown). */
async function afterStale(prisma: PrismaClient, plan: PlannedCheck, passId?: string) {
  const { row, check } = plan;
  await openStaleReview(prisma, row, check).catch(() => undefined);
  await writeAdminWorkerLog(prisma, {
    passId: passId ?? null,
    category: "VALIDATION",
    severity: "WARN",
    eventName: "parish_website_match_stale",
    message: `PARISH/${row.slug}: its confirmed website no longer confirms (${check.outcome})`,
    contentType: "PARISH",
    relatedEntityId: row.id,
    safeMetadata: { website: row.website, outcome: check.outcome },
  }).catch(() => undefined);
}

async function openStaleReview(prisma: PrismaClient, row: CandidateRow, check: WebsiteCheck) {
  const existing = await prisma.humanReviewQueue.findFirst({
    where: {
      status: "PENDING",
      proposedAction: "PARISH_WEBSITE_NO_LONGER_CONFIRMED",
      contentTitle: row.slug,
    },
    select: { id: true },
  });
  if (existing) return;
  await prisma.humanReviewQueue.create({
    data: {
      contentType: "PARISH",
      contentTitle: row.slug,
      proposedAction: "PARISH_WEBSITE_NO_LONGER_CONFIRMED",
      reason: `"${row.title}": its website (${row.website}) was confirmed because it showed the parish's address; the latest check did not (${check.detail}). The website is still shown.`,
      confidence: 0.5,
      sourceEvidence: {
        website: row.website,
        outcome: check.outcome,
        finalUrl: check.finalUrl,
      } as never,
      blockingGate: "parish-website-match",
      neededAction:
        "Look at the parish's website. Keep it shown, or say to hide it. Nothing is hidden without your yes.",
      nextAutomatedAction: "The site is checked again in 30 days; nothing is closed automatically.",
      status: "PENDING",
    },
  });
}

export interface ParishWebsiteMatchResult {
  ran: boolean;
  scanned: number;
  checked: number;
  confirmed: number;
  unchanged: number;
  stale: number;
  unconfirmed: number;
  skipped: number;
  errors: number;
  requests: number;
  /** Officially confirmed websites checked for health, hidden and shown again. */
  healthChecked: number;
  /**
   * Shown websites found taken over, parked or moved away once (or again too soon), and
   * left shown until a second check at least a day later (either kind of confirmation).
   */
  suspected: number;
  suppressed: number;
  restored: number;
  outcomes: Partial<Record<WebsiteOutcome, number>>;
  wrapped: boolean;
  /** Why the run stopped early, if it did (time, the run's or the day's request budget). */
  stoppedBy: string | null;
  detail: string;
}

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Check up to `limit` due parishes, `concurrency` sites at a time (never two parishes on
 * one host at once), within `budgetMs`, `maxRequests` and the day's request budget. Only
 * one run at a time (a lease). Self-cursoring; a cut run repeats no finished work. Writes
 * the day's request tally with every batch, and the run's summary (with its CPU time and
 * peak memory) for the admin console, even when it fails.
 */
export async function runParishWebsiteMatch(
  prisma: PrismaClient,
  opts: {
    limit?: number;
    concurrency?: number;
    budgetMs?: number;
    maxRequests?: number;
    dailyRequests?: number;
    passId?: string;
    now?: () => number;
    fetcher?: HtmlFetcher & {
      requests?: number;
      deadline?: number;
      maxRequests?: number;
      close?: () => Promise<void>;
    };
    /** Read and judge only: write nothing (a measuring run; no lease is taken). */
    dryRun?: boolean;
    /** A dry run only: start after this id instead of the stored cursor. */
    startAfter?: string;
    /** Called with every check (a measuring run's report). */
    onCheck?: (row: CandidateRow, check: WebsiteCheck) => void;
  } = {},
): Promise<ParishWebsiteMatchResult> {
  const out: ParishWebsiteMatchResult = {
    ran: false,
    scanned: 0,
    checked: 0,
    confirmed: 0,
    unchanged: 0,
    stale: 0,
    unconfirmed: 0,
    skipped: 0,
    errors: 0,
    requests: 0,
    healthChecked: 0,
    suspected: 0,
    suppressed: 0,
    restored: 0,
    outcomes: {},
    wrapped: false,
    stoppedBy: null,
    detail: "",
  };
  const nowFn = opts.now ?? Date.now;
  if (!websiteMatchEnabled()) {
    out.detail = "parish website check paused (PARISH_WEBSITE_CHECK=off)";
    // Say so on the admin console (the switch lives on the cron service, not the web).
    const previous = await readMemory(prisma, SUMMARY_KEY);
    await writeMemory(prisma, SUMMARY_KEY, {
      ...(previous ?? {}),
      paused: true,
      pausedSeenAt: new Date(nowFn()).toISOString(),
    });
    return out;
  }
  const started = nowFn();
  const cpuStart = process.cpuUsage();
  const limit = opts.limit ?? envNumber("PARISH_WEBSITE_CHECK_LIMIT", 300);
  const concurrency = Math.min(
    8,
    opts.concurrency ?? envNumber("PARISH_WEBSITE_CHECK_CONCURRENCY", 4),
  );
  const budgetMs = opts.budgetMs ?? envNumber("PARISH_WEBSITE_CHECK_BUDGET_MS", 600_000);
  const deadline = started + budgetMs;
  const runRequests = opts.maxRequests ?? envNumber("PARISH_WEBSITE_CHECK_RUN_REQUESTS", 1200);
  const dailyRequests =
    opts.dailyRequests ?? envNumber("PARISH_WEBSITE_CHECK_DAILY_REQUESTS", 30_000);
  const dry = Boolean(opts.dryRun);
  const today = utcDay(started);
  const holder = `run_${randomUUID()}`;

  // One run at a time: a manual run, a local run or a redeploy never doubles the requests.
  if (!dry) {
    let leased: boolean;
    try {
      leased = await takeLease(prisma, holder, new Date(deadline + 5 * 60 * 1000));
    } catch (err) {
      out.errors += 1;
      out.detail = `parish website check failed to take its lease: ${err instanceof Error ? err.message.slice(0, 200) : String(err)}`;
      return out;
    }
    if (!leased) {
      out.stoppedBy = "another run is active";
      out.detail = "parish website check: another run is active";
      return out;
    }
  }

  let usedToday = 0;
  let counted = 0;
  const fetcher = opts.fetcher ?? new SafeFetcher();
  let lastError: string | null = null;
  let next: string | null = null;
  let cursorRead = false;
  const tally = async () => {
    if (dry) return;
    const n = (fetcher.requests ?? 0) - counted;
    if (n <= 0) return;
    await addRequestsToday(prisma, today, n);
    counted += n;
  };
  try {
    // A failed read must never count as "nothing spent today" or "start from the beginning".
    const dayRecord = dry ? null : await readMemoryStrict(prisma, DAY_KEY);
    usedToday = dayRecord?.day === today ? Number(dayRecord.requests ?? 0) : 0;
    if (usedToday >= dailyRequests) {
      out.stoppedBy = "daily request budget";
      out.detail = `parish website check: today's ${dailyRequests} requests are spent`;
      return out;
    }
    const requestCap = Math.min(runRequests, dailyRequests - usedToday);
    // The fetcher itself refuses to start a request past the budget or (with a minute's
    // grace for a parish already started) past the deadline.
    if ("maxRequests" in fetcher) fetcher.maxRequests = requestCap;
    if ("deadline" in fetcher) fetcher.deadline = deadline + 60_000;

    const cursorId =
      dry && opts.startAfter
        ? opts.startAfter
        : ((await readMemoryStrict(prisma, CURSOR_KEY))?.cursorId as string | undefined) || null;
    cursorRead = true;
    const window = Math.max(limit * 3, 200);
    const batch = await loadBatch(prisma, cursorId, window);
    out.ran = true;
    out.scanned = batch.length;

    const allDue = batch.filter((row) =>
      websiteMatchDue({
        website: row.website,
        address: row.address,
        verifiedFields: confirmedParishFields(row.verifiedFields),
        prior: priorOf(row),
        now: started,
        health: { verdict: row.healthVerdict ?? null, value: row.healthValue ?? null },
      }),
    );
    const due = allDue.slice(0, limit);
    const dueIds = new Set(allDue.map((r) => r.id));
    const done = new Set<string>();
    // Counted only when something is due (and then at most every 6 hours).
    const shared = due.length > 0 ? await sharedHosts(prisma, started, !dry) : null;

    // Officially confirmed websites due for their health check (not walked by the cursor;
    // a measuring run from a chosen start skips them).
    const healthLimit = envNumber("PARISH_WEBSITE_CHECK_HEALTH_LIMIT", 40);
    const healthRows = opts.startAfter ? [] : await loadHealthBatch(prisma, started, healthLimit);

    // One queue per host, so two parishes on one site are never read at once.
    type Task = { kind: "match"; row: CandidateRow } | { kind: "health"; row: HealthRow };
    const byHost = new Map<string, Task[]>();
    const enqueue = (task: Task) => {
      const host = hostKey(task.row.website);
      byHost.set(host, [...(byHost.get(host) ?? []), task]);
    };
    for (const row of healthRows) enqueue({ kind: "health", row });
    for (const row of due) enqueue({ kind: "match", row });
    const queues = [...byHost.values()];
    const pending: PlannedCheck[] = [];
    const flush = async () => {
      const plans = pending.splice(0, pending.length);
      if (dry) return;
      await tally().catch(() => undefined);
      if (plans.length === 0) return;
      try {
        await upsertChecks(prisma, plans, new Date(nowFn()));
      } catch (err) {
        out.errors += plans.length;
        lastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
        for (const p of plans) done.delete(p.row.id); // not stored: due again next run
        return;
      }
      for (const p of plans) {
        if (p.becameStale) await afterStale(prisma, p, opts.passId);
        if (p.settles) {
          await settleOneReadingHiding(prisma, p, new Date(nowFn())).catch((err) => {
            out.errors += 1;
            lastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
          });
        }
      }
    };
    const stop = (): string | null => {
      if (nowFn() > deadline) return "time budget";
      if ((fetcher.requests ?? 0) >= requestCap) {
        return requestCap < runRequests ? "daily request budget" : "run request budget";
      }
      return null;
    };
    // One officially confirmed website's health: hidden after two bad readings a day or more
    // apart, shown again when a site hidden for that is healthy again (planHealth).
    const checkHealth = async (row: HealthRow): Promise<string> => {
      const health = await checkWebsiteHealth(
        { name: row.title, website: row.website ?? "" },
        fetcher,
      );
      if (health.status === "budget") return "budget";
      out.healthChecked += 1;
      if (dry) return health.status;
      const at = new Date(nowFn());
      const plan = planHealth(row, health, at);
      if (!plan) return health.status;
      const record = { verdict: plan.verdict, value: plan.value, sourceUrl: plan.sourceUrl };
      if (plan.action === "hide") {
        if (await setWebsiteShown(prisma, row, false, health.detail, at, record)) {
          out.suppressed += 1;
          await recordSuppression(
            prisma,
            row,
            health.status,
            health.detail,
            "an official directory",
            opts.passId,
          );
        }
      } else if (plan.action === "show") {
        const back = await setWebsiteShown(
          prisma,
          row,
          true,
          "the site is healthy again",
          at,
          record,
        );
        if (back) out.restored += 1;
      } else {
        await writeHealth(prisma, row.id, plan.verdict, plan.value, plan.sourceUrl, at);
        if (plan.suspected) out.suspected += 1;
      }
      return health.status;
    };
    const worker = async () => {
      for (let q = queues.shift(); q; q = queues.shift()) {
        // A site that answered with a bot check is not asked again this run: its other
        // parishes are recorded as not read (tried again in two weeks), costing no request.
        let refused: string | null = null;
        for (const task of q) {
          const why = stop();
          if (why) {
            out.stoppedBy ??= why;
            return;
          }
          if (task.kind === "health") {
            try {
              if ((await checkHealth(task.row)) === "budget") {
                out.stoppedBy ??= "run budget";
                return;
              }
            } catch (err) {
              out.errors += 1;
              lastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
            }
            continue;
          }
          const row = task.row;
          try {
            const check = refused
              ? notReadCheck("bot-challenge", refused)
              : await checkParishWebsite(
                  {
                    name: row.title,
                    website: row.website ?? "",
                    address: row.address,
                    city: row.city,
                    postalCode: row.postalCode,
                    phone: row.phone,
                    diocese: row.diocese,
                    latitude: row.latitude,
                    longitude: row.longitude,
                  },
                  fetcher,
                  {
                    sharedHost: shared?.hosts.has(hostKey(row.website)) ?? false,
                    previous: previousOf(row),
                  },
                );
            if (check.outcome === "budget") {
              // Not read: the run's budget ran out mid-parish. Left for the next run.
              out.stoppedBy ??= "run budget";
              return;
            }
            if (check.outcome === "bot-challenge" && !refused) {
              refused = "not read: the site answered an earlier page with a bot check this run";
            }
            out.checked += 1;
            out.outcomes[check.outcome] = (out.outcomes[check.outcome] ?? 0) + 1;
            opts.onCheck?.(row, check);
            if (check.unchanged) out.unchanged += 1;
            const plan = planCheck(row, check, new Date(nowFn()));
            if (!plan) out.skipped += 1;
            else if (plan.confirmsListing) {
              const result = dry
                ? "confirmed"
                : await writeConfirmation(prisma, plan, new Date(nowFn()));
              if (result === "confirmed") out.confirmed += 1;
              else out.skipped += 1;
            } else {
              if (plan.result === "confirmed") out.confirmed += 1;
              else if (plan.result === "stale") out.stale += 1;
              else if (plan.result === "suspected") out.suspected += 1;
              else out.unconfirmed += 1;
              if (plan.suppress) {
                // Taken over, parked or moved away, a second time: hidden now, not with the batch.
                out.suppressed += 1;
                if (!dry) {
                  await upsertChecks(prisma, [plan], new Date(nowFn()));
                  await suppressFromCheck(prisma, plan, new Date(nowFn()), opts.passId);
                }
              } else {
                pending.push(plan);
                if (pending.length >= WRITE_BATCH) await flush();
              }
            }
          } catch (err) {
            out.errors += 1; // fail-open per parish (a held lock, a dropped connection)
            lastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
          }
          done.add(row.id);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
    await flush();

    // The cursor moves past every row up to the first due one not yet checked.
    next = cursorId;
    let cut = false;
    for (const row of batch) {
      if (dueIds.has(row.id) && !done.has(row.id)) {
        cut = true;
        break;
      }
      next = row.id;
    }
    out.wrapped = !cut && batch.length < window;
    if (!dry) await writeMemory(prisma, CURSOR_KEY, { cursorId: out.wrapped ? null : next });
    out.detail =
      `parish websites: ${out.checked} checked, ${out.confirmed} confirmed` +
      ` (${out.unchanged} unchanged), ${out.stale} stale, ${out.unconfirmed} not confirmed,` +
      ` ${out.errors} errors; ${out.healthChecked} official websites checked;` +
      ` ${out.suspected} found bad once (read again in a day), ${out.suppressed} hidden,` +
      ` ${out.restored} shown again (${fetcher.requests ?? 0} requests)` +
      (out.stoppedBy ? `; stopped by the ${out.stoppedBy}` : "") +
      (out.wrapped ? " — catalog sweep complete" : "");
  } catch (err) {
    out.errors += 1;
    lastError = err instanceof Error ? err.message.slice(0, 200) : String(err);
    out.detail = `parish website check failed: ${lastError}`;
  } finally {
    out.requests = fetcher.requests ?? 0;
    if (!opts.fetcher) await fetcher.close?.();
    if (!dry) {
      await tally().catch(() => undefined);
      const cpu = process.cpuUsage(cpuStart);
      const previous = await readMemory(prisma, SUMMARY_KEY);
      await writeMemory(prisma, SUMMARY_KEY, {
        paused: false,
        at: new Date(nowFn()).toISOString(),
        durationMs: nowFn() - started,
        cpuMs: Math.round((cpu.user + cpu.system) / 1000),
        peakRssMb: Math.round(process.resourceUsage().maxRSS / 1024),
        checked: out.checked,
        confirmed: out.confirmed,
        unchanged: out.unchanged,
        stale: out.stale,
        unconfirmed: out.unconfirmed,
        errors: out.errors,
        healthChecked: out.healthChecked,
        suspected: out.suspected,
        suppressed: out.suppressed,
        restored: out.restored,
        lastError,
        stoppedBy: out.stoppedBy,
        requests: out.requests,
        requestsToday: usedToday + out.requests,
        outcomes: out.outcomes,
        withWebsite: sharedHostsCache?.withWebsite ?? previous?.withWebsite ?? null,
        sweeps: Number(previous?.sweeps ?? 0) + (out.wrapped ? 1 : 0),
        cursorId: cursorRead ? (out.wrapped ? null : next) : (previous?.cursorId ?? null),
      });
      await releaseLease(prisma, holder);
    }
  }
  return out;
}
