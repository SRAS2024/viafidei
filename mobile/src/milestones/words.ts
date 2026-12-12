import type { MilestoneFailure } from "@/api/milestones";
import { counted, type MessageKey, type Translate } from "@/i18n";
import type { NotThere } from "@/waiting/useWaits";
import { commonReason } from "@/waiting/words";
import { milestoneName, type MilestoneTier } from "./model";
import type { MilestoneHere } from "./unsent";

/**
 * Pure and tested: why a milestone is not in the account: one of the website's presets, or what
 * the member wrote of a personal one.
 */
export function whyNotThere(tier: MilestoneTier, why: NotThere): MessageKey {
  if (why === "unavailable") return "milestones.unavailable";
  if (tier !== "personal") {
    if (why === "agreement") return "milestones.held";
    if (why === "invalid") return "milestones.recordFailed";
  }
  return why === "invalid" ? "waits.invalid" : commonReason(why);
}

/** Pure and tested: what is said once one is saved, in the account or (`waits`) here. */
export function savedWords(t: Translate, milestone: MilestoneHere): string {
  const name = milestoneName(milestone, t);
  return milestone.waits ? `${name}. ${t("waits.saved")}` : t("milestones.said.recorded", { name });
}

/** Pure and tested: why one was not removed (nothing was being saved). */
export function removeFailure(failure: MilestoneFailure): MessageKey {
  switch (failure) {
    case "offline":
      return "waits.needsInternet";
    case "rate_limited":
      return "error.tooManyChanges";
    case "unavailable":
      return "milestones.unavailable";
    default:
      return "site:profile.milestones.removeFailed";
  }
}

/** Pure and tested: how many are recorded, in the reader's plural ("None recorded yet."). */
export function countWords(t: Translate, count: number): string {
  return count === 0 ? t("milestones.none") : counted(t, "milestones.count", count);
}
