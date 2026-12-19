/**
 * What the admin console shows about the parish website check (parish-website-match.ts,
 * run by the Railway cron service parish-website-check): indexed reads of what it stored,
 * and nothing else, so the web server never loads its fetcher.
 */
import type { PrismaClient } from "@prisma/client";

/** ParishFieldVerification.method of the lane's checks. */
export const WEBSITE_MATCH_METHOD = "address-match";
/** AdminWorkerMemory key of the lane's last run. */
export const SUMMARY_KEY = "parish-website-match:last-run";

/** AdminWorkerMemory key of the requests spent today (the daily budget). */
export const DAY_KEY = "parish-website-match:day";

/** How long a first bad reading waits for a second (parish-website-match.ts SUSPECT_LAPSE_MS). */
export const SUSPICION_STANDS_MS = 7 * 24 * 60 * 60 * 1000;

/** False when the check is paused (PARISH_WEBSITE_CHECK=off on the cron service). */
export function websiteMatchEnabled(): boolean {
  const v = (process.env.PARISH_WEBSITE_CHECK ?? "").trim().toLowerCase();
  return !["off", "0", "false", "no", "stop", "stopped", "paused"].includes(v);
}

export async function readMemoryValue(
  prisma: PrismaClient,
  key: string,
): Promise<Record<string, unknown> | null> {
  const row = await prisma.adminWorkerMemory
    .findUnique({
      where: { memoryType_memoryKey: { memoryType: "GENERIC", memoryKey: key } },
      select: { memoryValue: true },
    })
    .catch(() => null);
  const v = row?.memoryValue;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export interface ParishWebsiteMatchSummary {
  /** Published parishes holding a website (as of the last run). */
  withWebsite: number | null;
  /** Websites confirmed by an official directory (other methods). */
  officialConfirmed: number;
  /** This lane's checks, by verdict ("confirmed", "stale", "unconfirmable"). */
  byVerdict: Record<string, number>;
  /** Not-yet-confirmed checks by outcome. */
  byOutcome: Record<string, number>;
  checkedLast24h: number;
  confirmedLast7d: number;
  lastRun: Record<string, unknown> | null;
  stale: Array<{ slug: string; title: string; website: string; checkedAt: Date; outcome: string }>;
  recent: Array<{ slug: string; title: string; website: string; checkedAt: Date; page: string }>;
  /**
   * Shown websites one check found taken over, parked or moved away, waiting for a second
   * check at least a day later before anything is hidden (either kind of confirmation).
   */
  suspect: Array<{
    slug: string;
    title: string;
    website: string;
    checkedAt: Date;
    /** What the first check found (hijacked, parked, moved-away), and when. */
    verdict: string;
    since: string;
    detail: string;
  }>;
  /** Websites hidden because the site was taken over, parked or moved away (any confirmation). */
  hidden: Array<{
    slug: string;
    title: string;
    website: string;
    checkedAt: Date;
    verdict: string;
    detail: string;
  }>;
}

/** What the admin console shows: indexed reads of what the lane stored. */
export async function readParishWebsiteMatchSummary(
  prisma: PrismaClient,
): Promise<ParishWebsiteMatchSummary> {
  const [verdicts, outcomes, recentCounts, official, stale, recent, lastRun, hidden, suspect] =
    await Promise.all([
      prisma.$queryRawUnsafe<Array<{ verdict: string; n: number }>>(
        `SELECT "verdict", count(*)::int AS n FROM "ParishFieldVerification"
        WHERE "field" = 'website' AND "method" = $1 GROUP BY 1`,
        WEBSITE_MATCH_METHOD,
      ),
      prisma.$queryRawUnsafe<Array<{ outcome: string | null; n: number }>>(
        `SELECT "value"->>'outcome' AS outcome, count(*)::int AS n FROM "ParishFieldVerification"
        WHERE "field" = 'website' AND "method" = $1 AND "verdict" = 'unconfirmable' GROUP BY 1`,
        WEBSITE_MATCH_METHOD,
      ),
      prisma.$queryRawUnsafe<Array<{ day: number; week: number }>>(
        `SELECT count(*) FILTER (WHERE "checkedAt" > (now() AT TIME ZONE 'UTC') - interval '1 day')::int AS day,
              count(*) FILTER (WHERE "verdict" = 'confirmed'
                AND ("value"->>'firstConfirmedAt')::timestamptz > now() - interval '7 days')::int AS week
         FROM "ParishFieldVerification" WHERE "field" = 'website' AND "method" = $1`,
        WEBSITE_MATCH_METHOD,
      ),
      prisma.$queryRawUnsafe<Array<{ n: number }>>(
        `SELECT count(*)::int AS n FROM "ParishFieldVerification"
        WHERE "field" = 'website' AND "method" <> $1 AND "verdict" = 'confirmed'`,
        WEBSITE_MATCH_METHOD,
      ),
      prisma.$queryRawUnsafe<ParishWebsiteMatchSummary["stale"]>(
        `SELECT c."slug", c."title", coalesce(c."payload"->>'website', '') AS website, v."checkedAt" AS "checkedAt",
              coalesce(v."value"->>'outcome', '') AS outcome
         FROM "ParishFieldVerification" v JOIN "PublishedContent" c ON c."id" = v."contentId"
        WHERE v."field" = 'website' AND v."method" = $1 AND v."verdict" = 'stale'
        ORDER BY v."checkedAt" DESC LIMIT 15`,
        WEBSITE_MATCH_METHOD,
      ),
      prisma.$queryRawUnsafe<ParishWebsiteMatchSummary["recent"]>(
        `SELECT c."slug", c."title", coalesce(c."payload"->>'website', '') AS website, v."checkedAt" AS "checkedAt",
              coalesce(v."value"->>'page', v."sourceUrl") AS page
         FROM "ParishFieldVerification" v JOIN "PublishedContent" c ON c."id" = v."contentId"
        WHERE v."field" = 'website' AND v."method" = $1 AND v."verdict" = 'confirmed'
        ORDER BY v."checkedAt" DESC LIMIT 10`,
        WEBSITE_MATCH_METHOD,
      ),
      readMemoryValue(prisma, SUMMARY_KEY),
      prisma.$queryRawUnsafe<ParishWebsiteMatchSummary["hidden"]>(
        `SELECT c."slug", c."title", coalesce(c."payload"->>'website', '') AS website,
              h."checkedAt" AS "checkedAt", h."verdict" AS verdict,
              coalesce(h."value"->>'detail', '') AS detail
         FROM "ParishFieldVerification" h JOIN "PublishedContent" c ON c."id" = h."contentId"
        WHERE h."field" = 'websiteHealth' AND h."verdict" IN ('hijacked', 'parked', 'moved-away')
        ORDER BY h."checkedAt" DESC LIMIT 25`,
      ),
      prisma.$queryRawUnsafe<ParishWebsiteMatchSummary["suspect"]>(
        `SELECT c."slug", c."title", coalesce(c."payload"->>'website', '') AS website,
              v."checkedAt" AS "checkedAt",
              coalesce(v."value"->'suspect'->>'verdict', '') AS verdict,
              coalesce(v."value"->'suspect'->>'at', '') AS since,
              coalesce(v."value"->'suspect'->>'detail', '') AS detail
         FROM "ParishFieldVerification" v JOIN "PublishedContent" c ON c."id" = v."contentId"
        WHERE c."isPublished"
          AND ((v."field" = 'websiteHealth' AND v."verdict" = 'suspect')
            OR (v."field" = 'website' AND v."method" = $1
                AND jsonb_typeof(v."value"->'suspect') = 'object'))
          -- A suspicion stands for a week (both are ISO strings, so they compare as text).
          AND coalesce(v."value"->'suspect'->>'at', '') > $2
        ORDER BY v."checkedAt" DESC LIMIT 25`,
        WEBSITE_MATCH_METHOD,
        new Date(Date.now() - SUSPICION_STANDS_MS).toISOString(),
      ),
    ]);
  return {
    withWebsite: typeof lastRun?.withWebsite === "number" ? lastRun.withWebsite : null,
    officialConfirmed: official[0]?.n ?? 0,
    byVerdict: Object.fromEntries(verdicts.map((v) => [v.verdict, v.n])),
    byOutcome: Object.fromEntries(outcomes.map((o) => [o.outcome ?? "unknown", o.n])),
    checkedLast24h: recentCounts[0]?.day ?? 0,
    confirmedLast7d: recentCounts[0]?.week ?? 0,
    lastRun,
    stale,
    recent,
    suspect,
    hidden,
  };
}
