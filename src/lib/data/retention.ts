/**
 * The retention sweep: deletes what the Via Fidei Agreement's Privacy Policy (section 37)
 * says is kept only for a while. Run every day by the web server itself
 * (./retention-timer) and by POST /api/internal/cleanup when a cron calls it. Every rule
 * is a plain delete of expired rows, so running it twice, or on two servers at once,
 * does no harm.
 */
import { prisma } from "../db/client";
import { pruneExpiredAppSessions } from "../auth/app-session";
import { KNOWN_DEVICE_TTL_MS } from "../auth/login-guard";
import { purgeExpiredAgreementRecords } from "../legal/acceptance";
import { purgeExpiredOptOuts } from "../legal/opt-out";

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

/** Gifts (and their refunds) made more than 7 years ago. */
export async function pruneOldGiftRecords(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - GIFT_RECORD_RETENTION_DAYS * DAY_MS);
  const old = {
    OR: [{ succeededAt: { lt: cutoff } }, { succeededAt: null, createdAt: { lt: cutoff } }],
  };
  const [, gifts] = await prisma.$transaction([
    prisma.donationRefund.deleteMany({ where: { donation: old } }),
    prisma.donation.deleteMany({ where: old }),
  ]);
  return gifts.count;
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
  const buildJobCutoff = new Date(now.getTime() - 30 * DAY_MS);
  const [
    expiredPasswordResetTokens,
    expiredEmailVerificationTokens,
    expiredSessions,
    expiredAppSessions,
    forgottenSignInDevices,
    expiredRateLimitBuckets,
    staleBuildJobs,
    oldErrorLogs,
    oldSecurityEvents,
    expiredAgreementRecords,
    expiredOptOuts,
    unfinishedGifts,
    oldGiftRecords,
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
  ]);

  return {
    orphanedAgreementRecordsMarked: orphaned.agreementRecords,
    orphanedOptOutsMarked: orphaned.optOuts,
    expiredPasswordResetTokens: expiredPasswordResetTokens.count,
    expiredEmailVerificationTokens: expiredEmailVerificationTokens.count,
    expiredSessions: expiredSessions.count,
    expiredAppSessions,
    forgottenSignInDevices: forgottenSignInDevices.count,
    expiredRateLimitBuckets: expiredRateLimitBuckets.count,
    staleBuildJobs: staleBuildJobs.count,
    oldErrorLogs: oldErrorLogs.count,
    oldSecurityEvents: oldSecurityEvents.count,
    expiredAgreementRecords,
    expiredOptOuts,
    unfinishedGifts,
    oldGiftRecords,
  };
}
