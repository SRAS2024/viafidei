import type { MilestoneFailure } from "@/api/milestones";
import { counted, type MessageKey, type Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";
import type { NotThere } from "@/waiting/useWaits";
import { asNetworkIs, commonReason } from "@/waiting/words";
import { milestoneName, type MilestoneTier } from "./model";
import type { MilestoneHere } from "./unsent";

/**
 * Pure and tested: why a milestone is not in the account: one of the website's presets, or what
 * the member wrote of a personal one. `offline`: the phone is offline now (asNetworkIs).
 */
export function whyNotThere(
  tier: MilestoneTier,
  why: NotThere,
  offline = offlineNow(),
): MessageKey {
  if (why === "unavailable") return "milestones.unavailable";
  if (tier !== "personal") {
    if (why === "agreement") return "milestones.held";
    if (why === "invalid") return "milestones.recordFailed";
  }
  return why === "invalid" ? "waits.invalid" : commonReason(why, offline);
}

/** Pure and tested: what is said once one is saved, in the account or (`waits`) here. */
export function savedWords(t: Translate, milestone: MilestoneHere, offline = offlineNow()): string {
  const name = milestoneName(milestone, t);
  if (!milestone.waits) return t("milestones.said.recorded", { name });
  return `${name}. ${t(asNetworkIs("waits.saved", offline))}`;
}

/** Pure and tested: why one was not removed (nothing was being saved; `offline` as above). */
export function removeFailure(failure: MilestoneFailure, offline = offlineNow()): MessageKey {
  switch (failure) {
    case "offline":
      return asNetworkIs("waits.needsInternet", offline);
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
