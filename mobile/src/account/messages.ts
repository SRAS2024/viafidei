/**
 * What the account screens say when the server refuses (its own messages are for logs only),
 * with the numbers some of them carry: the ages of the sign-up's age question, and how long
 * a network is held after many wrong passwords. And when it did not answer at all.
 */
import { accountErrorKey } from "@/api/account";
import { ApiError, PHONE_OFFLINE } from "@/api/errors";
import { counted, type MessageKey, type Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";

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
 * signOutEverywhere). Only what never went out certainly changed nothing. `offline`: the phone is
 * offline now (src/offline/network.ts); online, what could not go out is Via Fidei's not
 * answering (round 4), never "You're offline"; and what went out without an answer never says to
 * check the connection (round 2).
 */
export function everywhereErrorText(t: Translate, e: unknown, offline = offlineNow()): string {
  if (e instanceof ApiError) {
    if (e.code === "offline") {
      if (!e.notSent) return t(offline ? "account.everywhere.noAnswer" : "noAnswer.everywhere");
      const phone = offline || e.reason === PHONE_OFFLINE;
      return t(phone ? "account.everywhere.offline" : "noAnswer.nothingChanged");
    }
    if (e.status === 429) return t("site:account.rateLimited");
  }
  return t("account.everywhere.failed");
}

/**
 * The words for a refused account call, numbers filled in. No answer came: "You're offline…" only
 * while the phone is (`offline`, src/offline/network.ts); online, Via Fidei is not answering.
 */
export function accountErrorText(t: Translate, e: unknown, offline = offlineNow()): string {
  if (e instanceof ApiError && e.reason === "network_held") {
    return networkHeldText(t, e.retryAfter);
  }
  // Found offline by this phone before it was sent (PHONE_OFFLINE): the offline words, as is true.
  if (e instanceof ApiError && e.code === "offline" && !offline && e.reason !== PHONE_OFFLINE) {
    return t("noAnswer.tryAgain");
  }
  return t(accountErrorKey(e) as MessageKey, { min: AGE_MIN, adult: AGE_ADULT });
}

/**
 * The words for a refused account change (a name, a password, the account deleted): as
 * accountErrorText, but a change that never went out because the phone is offline says that
 * nothing was changed (1.5). One that went out without an answer may have been made: not that.
 */
export function accountChangeErrorText(t: Translate, e: unknown, offline = offlineNow()): string {
  if (e instanceof ApiError && e.code === "offline" && e.notSent) {
    const phone = offline || e.reason === PHONE_OFFLINE;
    return t(phone ? "offline.changesNeedInternet" : "noAnswer.nothingChanged");
  }
  return accountErrorText(t, e, offline);
}
