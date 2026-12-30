import { logger } from "../observability/logger";
import { emailLookupHash } from "../security/hash";
import { rateLimit, RATE_POLICIES } from "../security/rate-limit";
import { sendGuessingAlarm } from "./emails";

/**
 * Wrong passwords at one admin, counted over every connection together. The per-connection
 * limit and the failure streak each see one connection, so a guessing run shared out over
 * many would pass both unseen. The try that reaches the limit emails the Super Admin; the
 * ones after it in that hour do not. Nothing is refused here, so nobody can lock an admin
 * out by guessing. Never throws.
 */
export async function reportRepeatedAdminGuessing(input: {
  account: string;
  ipAddress: string | null;
}): Promise<void> {
  try {
    const policy = RATE_POLICIES.adminLoginAlarm;
    const taken = await rateLimit(`admin-login-alarm:${emailLookupHash(input.account)}`, policy);
    if (!taken.ok || taken.remaining !== 0) return;
    await sendGuessingAlarm({ ...input, attempts: policy.max, at: new Date() });
  } catch (error) {
    logger.warn("admin.sign_in_alarm.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
