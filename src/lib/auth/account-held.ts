import type { Translator } from "../i18n/translator";
import { SUPPORT_ADDRESS } from "../support/fields";

/**
 * What a member reads whose account an admin has put on hold (src/lib/accounts/holds.ts): one
 * sentence with support's address, on the log-in page and in the apps' refusal. Only somebody
 * who has just given the right password, or used the account's own reset link, is told.
 */
export const ACCOUNT_HELD_ERROR = "account_held";
export const ACCOUNT_HELD_PATH = `/login?error=${ACCOUNT_HELD_ERROR}`;

export function accountHeldMessage(t: Translator): string {
  return t("auth.error.accountHeld", { address: SUPPORT_ADDRESS });
}
