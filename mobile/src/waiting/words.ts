import type { MessageKey, Translate } from "@/i18n";
import { needsMember, type Waits } from "./model";
import type { NotThere } from "./useWaits";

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
 * goal that it was written for (`afterGoal`).
 */
export function waitsText(waits: Waits, afterGoal = false): MessageKey {
  if (afterGoal) return "waits.afterGoal";
  return waits.is === "new" ? "waits.new.page" : "waits.change.page";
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
 * of the pages' other presses that changed nothing (deleteFailure, actionFailure).
 */
export function pressReason(why: NotThere): MessageKey {
  switch (why) {
    case "offline":
      return "waits.needsInternet";
    case "rate_limited":
      return "error.tooManyChanges";
    default:
      return "error.generic";
  }
}

/** Pure and tested: the reasons that are said alike of everything that is written. */
export function commonReason(why: NotThere): MessageKey {
  switch (why) {
    case "agreement":
      return "agreement.notSaved";
    case "rate_limited":
      return "waits.tooMany";
    case "notKept":
      return "waits.notKept";
    case "offline":
      return "waits.needsInternet";
    default:
      return "waits.server";
  }
}
