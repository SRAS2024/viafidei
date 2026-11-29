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

const DAY_MS = 24 * 60 * 60 * 1000;

/** Error logs: 90 days (section 37). */
export const ERROR_LOG_RETENTION_DAYS = 90;
/** Security records: 1 year (section 37). Device blocks keep their own row (SetNull). */
export const SECURITY_EVENT_RETENTION_DAYS = 365;

export async function runRetentionSweep(now: Date = new Date()) {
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
  ]);

  return {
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
  };
}
