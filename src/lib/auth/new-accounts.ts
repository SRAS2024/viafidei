import { logger } from "@/lib/observability";
import { rateLimit, rateLimitFull, RATE_POLICIES } from "@/lib/security/rate-limit";
import { reportSuspiciousActivity } from "@/lib/security/security-events";

/** The day's count of new accounts, the website's and the apps' together. */
const DAY_KEY = "new-accounts-day";

/**
 * The administrator's one email on a day with many new accounts.
 *
 * The apps' sign-up is wide on purpose (./app-registration.ts), so a person has to hear of
 * a day that is out of the ordinary: it may be a good one, or a bot, and only a look at the
 * accounts tells which. The warning names no member and no address. Its allowance belongs
 * to that day's count alone, so no day sends two, and an email sent late yesterday does not
 * swallow today's. An email that fails gives its allowance back (security-events.ts), and
 * the next hour asks again.
 */
async function warnOfManyNewAccounts(dayEndsAt: number): Promise<void> {
  const { max, windowMs } = RATE_POLICIES.newAccountsAlarm;
  const hours = Math.round(windowMs / 3_600_000);
  logger.warn("auth.new_accounts.many", { accounts: max, hours });
  await reportSuspiciousActivity({
    kind: "many_new_accounts_in_a_day",
    summary: `At least ${max} new accounts were made within ${hours} hours, on the website and in the apps together. It may be a good day (the app was announced somewhere), or it may be a bot.`,
    attemptedAction: "create_account",
    recommendedAction:
      "Nobody was blocked, and people can go on signing up. Look at the newest accounts in All accounts on the admin page (/admin/accounts): the same name again and again, or names and addresses of random letters, point to a bot. Then look in the request logs at how they came: a bot makes one account after another at an even pace, day and night, often from a few connections; people come in a wave, after a Mass, an announcement or a post. This warning is emailed at most once a day.",
    emailAllowance: { key: emailKey(dayEndsAt), policy: "newAccountsAlarmEmails" },
  });
}

function emailKey(dayEndsAt: number): string {
  return `security-alerts:new-accounts:${dayEndsAt}`;
}

/**
 * Counts an account that has just been made, on the website or in an app, and warns the
 * administrator when it brings the day to RATE_POLICIES.newAccountsAlarm. It refuses nobody,
 * waits for no email, and never throws: the count can cost no one their account.
 */
export async function countNewAccount(): Promise<void> {
  try {
    const day = await rateLimit(DAY_KEY, RATE_POLICIES.newAccountsAlarm);
    // The one account that brings the count to the limit warns; those after it do not.
    if (day.ok && day.remaining === 0) {
      void warnOfManyNewAccounts(day.resetAt).catch(() => undefined);
    }
  } catch {
    // The new member goes on regardless.
  }
}

/**
 * Warns again when today's count is at the limit and its email has not gone out. The server
 * asks every hour (./new-accounts-timer.ts): the hundredth account of a day can be the
 * hundredth email too, where an email service's own daily limit refuses the next one, and
 * after a wave of sign-ups no later account need come to try again. Never throws.
 */
export async function warnIfNotYetTold(): Promise<void> {
  try {
    const day = await rateLimitFull(DAY_KEY, RATE_POLICIES.newAccountsAlarm);
    if (!day.full) return;
    const email = await rateLimitFull(emailKey(day.resetAt), RATE_POLICIES.newAccountsAlarmEmails);
    if (!email.full) await warnOfManyNewAccounts(day.resetAt);
  } catch {
    // The next hour asks again.
  }
}
