/**
 * What the account screens say when the server refuses (its own messages are for logs only),
 * with the numbers some of them carry: the ages of the sign-up's age question, and how long
 * a network is held after many wrong passwords.
 */
import { accountErrorKey } from "@/api/account";
import { ApiError } from "@/api/errors";
import { pluralCategory, type MessageKey, type Translate } from "@/i18n";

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
      : t(`account.networkHeld.minutes.${pluralCategory(t.locale, minutes)}` as MessageKey, {
          count: minutes,
        });
  return t("account.error.networkHeld", { duration });
}

/** The words for a refused account call, numbers filled in. */
export function accountErrorText(t: Translate, e: unknown): string {
  if (e instanceof ApiError && e.reason === "network_held") {
    return networkHeldText(t, e.retryAfter);
  }
  return t(accountErrorKey(e) as MessageKey, { min: AGE_MIN, adult: AGE_ADULT });
}
