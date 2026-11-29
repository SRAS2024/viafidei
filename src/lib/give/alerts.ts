import { prisma } from "@/lib/db";
import { sendGiveProtectionAlert } from "@/lib/email/admin-send";
import { logger } from "@/lib/observability";
import {
  DECLINE_SPIKE_PER_HOUR,
  SITE_HOURLY_CEILING,
  claimOnce,
  siteFailuresLastHour,
  type RiskDb,
} from "./risk";

/**
 * The owner hears of card testing by email to ADMIN_EMAIL, once a day per kind: when the
 * site-wide hourly ceiling pauses giving, and when 10 or more gifts fail in an hour. The
 * day is claimed in GiftRiskEvent before the email goes, so many servers or many refused
 * gifts still send one email. Never throws.
 */

function dayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export async function alertCeilingOnce(now: Date = new Date(), db: RiskDb = prisma): Promise<void> {
  try {
    const hour = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000).toISOString();
    await claimOnce(db, `ceiling:${hour}`, "ceiling", now);
    if (!(await claimOnce(db, `alert:ceiling:${dayKey(now)}`, "alert", now))) return;
    await sendGiveProtectionAlert({
      kind: "ceiling",
      count: SITE_HOURLY_CEILING,
      windowLabel: "one hour",
    });
    logger.warn("give.alert.ceiling", {});
  } catch (error) {
    logger.warn("give.alert.failed", {
      kind: "ceiling",
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}

export async function alertDeclineSpikeOnce(
  now: Date = new Date(),
  db: RiskDb = prisma,
): Promise<boolean> {
  try {
    const failures = await siteFailuresLastHour(db, now);
    if (failures < DECLINE_SPIKE_PER_HOUR) return false;
    if (!(await claimOnce(db, `alert:declines:${dayKey(now)}`, "alert", now))) return false;
    await sendGiveProtectionAlert({
      kind: "declines",
      count: failures,
      windowLabel: "the last hour",
    });
    logger.warn("give.alert.declines", { failures });
    return true;
  } catch (error) {
    logger.warn("give.alert.failed", {
      kind: "declines",
      error: error instanceof Error ? error.name : "unknown",
    });
    return false;
  }
}
