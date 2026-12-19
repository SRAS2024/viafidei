import type { MessageKey, Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { needsMember, type Waits } from "./model";
import type { NotThere } from "./useWaits";

/**
 * Round 4, round 2: the words of what waits that point to the connection ("…when you are online
 * again", "Check your connection…"), in place of which these are said while the phone is online.
 * No answer came then because Via Fidei did not answer: what waits is sent again by itself
 * (src/waiting/rounds.ts) and goes once it answers; what had to be asked first changed nothing.
 */
const ONLINE: Partial<Record<MessageKey, MessageKey>> = {
  "waits.saved": "noAnswer.waits.saved",
  "waits.new.page": "noAnswer.waits.newPage",
  "waits.change.page": "noAnswer.waits.changePage",
  "waits.notKept": "noAnswer.waits.notKept",
  "waits.needsInternet": "noAnswer.nothingChanged",
};

/**
 * Pure and tested: `key` as the phone's network is (`offline`: offline now, src/offline/network.ts
 * offlineNow). Never the connection's words while the phone is online.
 */
export function asNetworkIs(key: MessageKey, offline: boolean): MessageKey {
  return offline ? key : (ONLINE[key] ?? key);
}

/**
 * Pure and tested: whether the words of a reason change with the network alone (asNetworkIs), so
 * that a notice which says itself says them once, and only draws the change (Notice's sayKey).
 */
export const networkReason = (why: NotThere | null): why is "notKept" | "offline" =>
  why === "notKept" || why === "offline";

/**
 * Pure and tested: what a row of a list says of a thing that is not, or not all, in the account
 * yet; null for one that is. The screen reader hears it with the row.
 */
export function waitsLine(t: Translate, waits: Waits | null | undefined): string | null {
  if (!waits) return null;
  const why = needsMember(waits.why);
  if (waits.is === "new") return t(why ? "waits.new.why" : "waits.new");
  return t(why ? "waits.change.why" : "waits.change");
}

/**
 * Pure and tested: what the page of one says while nothing but the internet is in the way, or the
 * goal that it was written for (`afterGoal`). `offline`: as asNetworkIs.
 */
export function waitsText(waits: Waits, afterGoal = false, offline = offlineNow()): MessageKey {
  if (afterGoal) return "waits.afterGoal";
  return asNetworkIs(waits.is === "new" ? "waits.new.page" : "waits.change.page", offline);
}

/**
 * Pure and tested: the reason that is said of what waits, null while nothing but the internet is
 * in the way. While the phone does not keep it either (`unkept`), that is said in the place of
 * any words that promise it.
 */
export const toldReason = <W extends NotThere | null>(why: W, unkept: boolean): W | "notKept" =>
  unkept && (!why || why === "server" || why === "rate_limited") ? "notKept" : why;

/**
 * Pure and tested: what is said of a press that left what waits as it was (leftAsItWas): what had
 * to be asked first got no answer, or was refused for too many at once or a fault of the server.
 * Nothing in them says that it goes by itself: it does not, until it is pressed again. The words
 * of the pages' other presses that changed nothing (deleteFailure, actionFailure). `offline`: as
 * asNetworkIs.
 */
export function pressReason(why: NotThere, offline = offlineNow()): MessageKey {
  switch (why) {
    case "offline":
      return asNetworkIs("waits.needsInternet", offline);
    case "rate_limited":
      return "error.tooManyChanges";
    default:
      return "error.generic";
  }
}

/**
 * Pure and tested: the reasons that are said alike of everything that is written. `offline`: as
 * asNetworkIs.
 */
export function commonReason(why: NotThere, offline = offlineNow()): MessageKey {
  switch (why) {
    case "agreement":
      return "agreement.notSaved";
    case "rate_limited":
      return "waits.tooMany";
    case "notKept":
      return asNetworkIs("waits.notKept", offline);
    case "offline":
      return asNetworkIs("waits.needsInternet", offline);
    default:
      return "waits.server";
  }
}
