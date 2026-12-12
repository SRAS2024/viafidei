import { logger } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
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
 * swallow today's.
 */
function warnOfManyNewAccounts(dayEndsAt: number): void {
  const { max, windowMs } = RATE_POLICIES.newAccountsAlarm;
  const hours = Math.round(windowMs / 3_600_000);
  logger.warn("auth.new_accounts.many", { accounts: max, hours });
  void reportSuspiciousActivity({
    kind: "many_new_accounts_in_a_day",
    summary: `${max} new accounts were made within ${hours} hours, on the website and in the apps together. It may be a good day (the app was announced somewhere), or it may be a bot.`,
    attemptedAction: "create_account",
    recommendedAction:
      "Nobody was blocked, and people can go on signing up. Look at the newest accounts in User Accounts on the admin page (/admin/users): the same name again and again, or names and addresses of random letters, point to a bot. Then look in the request logs at how they came: a bot makes one account after another at an even pace, day and night, often from a few connections; people come in a wave, after a Mass, an announcement or a post. This warning is emailed at most once a day.",
    emailAllowance: {
      key: `security-alerts:new-accounts:${dayEndsAt}`,
      policy: "newAccountsAlarmEmails",
    },
  }).catch(() => undefined);
}

/**
 * Counts an account that has just been made, on the website or in an app, and warns the
 * administrator when it brings the day to RATE_POLICIES.newAccountsAlarm. It refuses nobody,
 * and never throws: the count can cost no one their account.
 */
export async function countNewAccount(): Promise<void> {
  try {
    const day = await rateLimit(DAY_KEY, RATE_POLICIES.newAccountsAlarm);
    // The one account that brings the count to the limit warns; those after it do not.
    if (day.ok && day.remaining === 0) warnOfManyNewAccounts(day.resetAt);
  } catch {
    // The new member goes on regardless.
  }
}
