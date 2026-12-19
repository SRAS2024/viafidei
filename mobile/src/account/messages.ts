/**
 * What the account screens say when the server refuses (its own messages are for logs only),
 * with the numbers some of them carry: the ages of the sign-up's age question, and how long
 * a network is held after many wrong passwords. And when it did not answer at all.
 */
import { accountErrorKey } from "@/api/account";
import { ApiError } from "@/api/errors";
import { counted, type MessageKey, type Translate } from "@/i18n";

/** The shared age contract (the website's src/lib/auth/age-gate.ts): accounts from 13, a parent's agreement under 18. */
export const AGE_MIN = 13;
export const AGE_ADULT = 18;

/** Pure and tested: whole minutes from a Retry-After in seconds (at least 1), or null when unknown. */
export function minutesFrom(retryAfterSeconds: number | undefined): number | null {
  if (retryAfterSeconds == null || !Number.isFinite(retryAfterSeconds)) return null;
  if (retryAfterSeconds <= 0) return null;
  return Math.max(1, Math.ceil(retryAfterSeconds / 60));
}

/**
 * Pure and tested: the sign-in's words when a network is held (429 `network_held`): how
 * long, that the account itself is not locked, and what lets the member in now (a password
 * reset, or another network such as mobile data).
 */
export function networkHeldText(t: Translate, retryAfterSeconds: number | undefined): string {
  const minutes = minutesFrom(retryAfterSeconds);
  const duration =
    minutes === null
      ? t("account.networkHeld.minutes.unknown")
      : counted(t, "account.networkHeld.minutes", minutes);
  return t("account.error.networkHeld", { duration });
}

/**
 * Pure and tested: why "Log out of every device" did not (src/account/index.ts
 * signOutEverywhere). Only what never went out certainly changed nothing.
 */
export function everywhereErrorText(t: Translate, e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "offline") {
      return t(e.notSent ? "account.everywhere.offline" : "account.everywhere.noAnswer");
    }
    if (e.status === 429) return t("site:account.rateLimited");
  }
  return t("account.everywhere.failed");
}

/** The words for a refused account call, numbers filled in. */
export function accountErrorText(t: Translate, e: unknown): string {
  if (e instanceof ApiError && e.reason === "network_held") {
    return networkHeldText(t, e.retryAfter);
  }
  return t(accountErrorKey(e) as MessageKey, { min: AGE_MIN, adult: AGE_ADULT });
}

/**
 * The words for a refused account change (a name, a password, the account deleted): as
 * accountErrorText, but a change that never went out because the phone is offline says that
 * nothing was changed (1.5). One that went out without an answer may have been made: not that.
 */
export function accountChangeErrorText(t: Translate, e: unknown): string {
  if (e instanceof ApiError && e.code === "offline" && e.notSent) {
    return t("offline.changesNeedInternet");
  }
  return accountErrorText(t, e);
}
