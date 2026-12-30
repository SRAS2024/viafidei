/**
 * The retention sweep: deletes what the Via Fidei Agreement's Privacy Policy (section 37)
 * says is kept only for a while. Run every day by the web server itself
 * (./retention-timer) and by POST /api/internal/cleanup when a cron calls it. Every rule
 * is a plain delete of expired rows, so running it twice, or on two servers at once,
 * does no harm.
 */
import { prisma } from "../db/client";
import { sweepSupport } from "../support/retention";
import { pruneExpiredAppSessions } from "../auth/app-session";
import { clearNotesOfDeletedAccounts } from "../accounts/member-actions";
import { pruneOldSignIns } from "../accounts/sign-ins";
import { KNOWN_DEVICE_TTL_MS } from "../auth/login-guard";
import { purgeExpiredAgreementRecords } from "../legal/acceptance";
import { purgeExpiredOptOuts } from "../legal/opt-out";
import { MEMBER_PHOTOS_ONLY } from "../media/member-photo";
import { pruneEndedPrayerStreaks } from "./prayer-days";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Error logs: 90 days (section 37). */
export const ERROR_LOG_RETENTION_DAYS = 90;
/** Security records: 1 year (section 37). Device blocks keep their own row (SetNull). */
export const SECURITY_EVENT_RETENTION_DAYS = 365;
/**
 * A gift attempt that never succeeded (failed, cancelled, abandoned): 30 days, with its
 * keyed fingerprints, like the card-testing guard's own records (section 37). The
 * reconciler stops looking at open attempts after 7 days, so by then none can still
 * turn into a gift.
 */
export const UNFINISHED_GIFT_RETENTION_DAYS = 30;
/** Gift records, with their refunds: 7 years after the gift (section 37). */
export const GIFT_RECORD_RETENTION_DAYS = 7 * 365 + 2;

/** Attempts that never became a gift, older than 30 days. */
export async function pruneUnfinishedGifts(now: Date = new Date()): Promise<number> {
  const result = await prisma.donation.deleteMany({
    where: {
      status: { not: "succeeded" },
      createdAt: { lt: new Date(now.getTime() - UNFINISHED_GIFT_RETENTION_DAYS * DAY_MS) },
      // A refund row keeps its gift (onDelete: Restrict); such a row waits for the 7 years.
      refunds: { none: {} },
    },
  });
  return result.count;
}

/**
 * Gifts (and their refunds) made more than 7 years ago, and the finance audit log's rows of
 * that age: a day later than the gifts, so the database, which refuses to delete a younger
 * row (migration 0204), never disagrees about the day.
 */
export async function pruneOldGiftRecords(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - GIFT_RECORD_RETENTION_DAYS * DAY_MS);
  const old = {
    OR: [{ succeededAt: { lt: cutoff } }, { succeededAt: null, createdAt: { lt: cutoff } }],
  };
  const [, gifts] = await prisma.$transaction([
    prisma.donationRefund.deleteMany({ where: { donation: old } }),
    prisma.donation.deleteMany({ where: old }),
    prisma.financeAuditEvent.deleteMany({
      where: { createdAt: { lt: new Date(cutoff.getTime() - DAY_MS) } },
    }),
  ]);
  return gifts.count;
}

/**
 * Members' profile photos that no profile shows and no page links: photos replaced or
 * removed before that began deleting them at once (src/lib/data/profile.ts), which
 * then survived even the account's deletion. The Agreement keeps a profile photo only
 * until the member deletes it or the account (section 37). A day's grace keeps the
 * sweep clear of an upload still being saved. A photo is a member's only with both marks
 * (the attribution and a data URL: MEMBER_PHOTOS_ONLY), so a library image an admin
 * happened to attribute "User upload" is never swept.
 */
export async function pruneUnusedMemberPhotos(now: Date = new Date()): Promise<number> {
  const result = await prisma.mediaAsset.deleteMany({
    where: {
      ...MEMBER_PHOTOS_ONLY,
      profiles: { none: {} },
      entityLinks: { none: {} },
      createdAt: { lt: new Date(now.getTime() - DAY_MS) },
    },
  });
  return result.count;
}

/**
 * The audit log's rows about accounts that no longer exist keep that something happened,
 * never who (section 38): the values recorded with them are cleared (an admin's deletion
 * wrote the member's name and email there until 2026-12-04), and so are the member's own
 * address and connection details on the rows of what they did. An administrator's
 * identity on an admin action ("admin.…") is kept.
 * eraseAccountRecords clears them at deletion since 2026-12-05; this reaches older rows,
 * and accounts deleted some other way (a script, a database console).
 */
export async function scrubAuditRowsOfDeletedAccounts(): Promise<number> {
  return prisma.$executeRaw`
    UPDATE "AdminAuditLog" a SET
      "previousValue" = NULL,
      "newValue" = NULL,
      "actorUsername" = CASE WHEN a."action" LIKE 'admin.%' THEN a."actorUsername" END,
      "ipAddress" = CASE WHEN a."action" LIKE 'admin.%' THEN a."ipAddress" END,
      "userAgent" = CASE WHEN a."action" LIKE 'admin.%' THEN a."userAgent" END
    WHERE a."entityType" IN ('User', 'Profile')
      AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = a."entityId")
      AND (
        a."previousValue" IS NOT NULL
        OR a."newValue" IS NOT NULL
        OR (
          a."action" NOT LIKE 'admin.%'
          AND (a."actorUsername" IS NOT NULL OR a."ipAddress" IS NOT NULL OR a."userAgent" IS NOT NULL)
        )
      )`;
}

/**
 * Agreement records and arbitration opt-outs of an account deleted some other way (a
 * script, a database console) never got accountDeletedAt, so the 5-year purge would never
 * reach them. Mark those whose account no longer exists. Setting accountDeletedAt is the
 * one change the tables' guards allow (migrations 0187, 0188).
 */
export async function markOrphanedLegalRecords(
  now: Date = new Date(),
): Promise<{ agreementRecords: number; optOuts: number }> {
  const agreementRecords = await prisma.$executeRaw`
    UPDATE "AgreementAcceptance" a SET "accountDeletedAt" = ${now}
    WHERE a."accountDeletedAt" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = a."userId")`;
  const optOuts = await prisma.$executeRaw`
    UPDATE "LegalOptOut" o SET "accountDeletedAt" = ${now}
    WHERE o."accountDeletedAt" IS NULL AND o."userId" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = o."userId")`;
  return { agreementRecords, optOuts };
}

export async function runRetentionSweep(now: Date = new Date()) {
  const orphaned = await markOrphanedLegalRecords(now);
  const scrubbedAuditRows = await scrubAuditRowsOfDeletedAccounts();
  const clearedAdminNotes = await clearNotesOfDeletedAccounts();
  const buildJobCutoff = new Date(now.getTime() - 30 * DAY_MS);
  const [
    expiredPasswordResetTokens,
    expiredEmailVerificationTokens,
    expiredSessions,
    expiredAppSessions,
    forgottenSignInDevices,
    oldMemberSignIns,
    expiredRateLimitBuckets,
    staleBuildJobs,
    oldErrorLogs,
    oldSecurityEvents,
    expiredAgreementRecords,
    expiredOptOuts,
    unfinishedGifts,
    oldGiftRecords,
    unusedMemberPhotos,
    endedPrayerStreakDays,
    support,
  ] = await Promise.all([
    prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    // App sign-ins whose refresh token has run out (src/lib/auth/app-session.ts).
    pruneExpiredAppSessions(now),
    // Devices that have not signed in for over a year stop counting as known.
    prisma.knownSignInDevice.deleteMany({
      where: { lastSignInAt: { lt: new Date(now.getTime() - KNOWN_DEVICE_TTL_MS) } },
    }),
    // The console's log of sign-ins, for as long as the devices they were made on; of a member
    // who has not accepted the version that names it, only while each login lasts.
    pruneOldSignIns(now),
    prisma.rateLimitBucket.deleteMany({ where: { resetAt: { lt: now } } }),
    prisma.workerBuildJob.deleteMany({
      where: {
        finishedAt: { lt: buildJobCutoff },
        status: { in: ["succeeded", "failed", "cancelled"] },
      },
    }),
    prisma.errorLog.deleteMany({
      where: { occurredAt: { lt: new Date(now.getTime() - ERROR_LOG_RETENTION_DAYS * DAY_MS) } },
    }),
    prisma.securityEvent.deleteMany({
      where: {
        createdAt: { lt: new Date(now.getTime() - SECURITY_EVENT_RETENTION_DAYS * DAY_MS) },
      },
    }),
    // Agreement records 5 years after the account was deleted.
    purgeExpiredAgreementRecords(now),
    // Arbitration opt-outs on the same clock.
    purgeExpiredOptOuts(now),
    pruneUnfinishedGifts(now),
    pruneOldGiftRecords(now),
    // Profile photos nothing shows any more (replaced, removed, or their account gone).
    pruneUnusedMemberPhotos(now),
    // The days of prayer streaks whose last day is more than 60 days ago.
    pruneEndedPrayerStreaks(now),
    // Support tickets three years after the last thing that happened on them.
    sweepSupport(now),
  ]);

  return {
    orphanedAgreementRecordsMarked: orphaned.agreementRecords,
    orphanedOptOutsMarked: orphaned.optOuts,
    scrubbedAuditRows,
    clearedAdminNotes,
    expiredPasswordResetTokens: expiredPasswordResetTokens.count,
    expiredEmailVerificationTokens: expiredEmailVerificationTokens.count,
    expiredSessions: expiredSessions.count,
    expiredAppSessions,
    forgottenSignInDevices: forgottenSignInDevices.count,
    oldMemberSignIns,
    expiredRateLimitBuckets: expiredRateLimitBuckets.count,
    staleBuildJobs: staleBuildJobs.count,
    oldErrorLogs: oldErrorLogs.count,
    oldSecurityEvents: oldSecurityEvents.count,
    expiredAgreementRecords,
    expiredOptOuts,
    unfinishedGifts,
    oldGiftRecords,
    unusedMemberPhotos,
    endedPrayerStreakDays,
    ...support,
  };
}
