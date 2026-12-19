import type { MessageKey, Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { newGoalOf } from "@/store/goals";
import { asNetworkIs, commonReason } from "@/waiting/words";
import type { NotThere } from "@/waiting/useWaits";
import type { JournalFailure } from "./actions";
import type { JournalHere } from "./model";

/**
 * Pure and tested: why what was written in a journal is not in the account. Each of them says
 * that the writing is still here. `offline`: the phone is offline now (asNetworkIs).
 */
export function saveFailure(why: NotThere, offline = offlineNow()): MessageKey {
  switch (why) {
    case "invalid":
      return "waits.invalid";
    case "unavailable":
      return "journals.unavailable";
    case "missing":
      return "waits.missing.journal";
    case "changed":
      return "waits.changed.journal";
    case "unsure":
      return "waits.unsure.journal";
    default:
      return commonReason(why, offline);
  }
}

/** Pure and tested: why a journal was not deleted (nothing was being saved). */
export function deleteFailure(why: JournalFailure, offline = offlineNow()): MessageKey {
  if (why === "offline") return asNetworkIs("waits.needsInternet", offline);
  return why === "rate_limited" ? "error.tooManyChanges" : "error.generic";
}

/** Whether a new entry has to follow its goal, which is not in the account yet itself. */
export const followsGoal = ({ waits, goalId }: Pick<JournalHere, "waits" | "goalId">): boolean =>
  waits?.is === "new" && Boolean(goalId && newGoalOf(goalId));

/**
 * What is said once a journal is saved: in the account, or on this phone so far. `goalId`: the
 * goal it was written for, which may have been deleted meanwhile.
 */
export function savedWords(
  t: Translate,
  saved: JournalHere,
  goalId: string | null,
  offline = offlineNow(),
): string {
  if (saved.waits) {
    return t(followsGoal(saved) ? "waits.savedAfterGoal" : asNetworkIs("waits.saved", offline));
  }
  return t(goalId && !saved.goalId ? "journals.savedWithoutGoal" : "journals.saved");
}
