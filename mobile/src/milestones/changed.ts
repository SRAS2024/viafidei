import { noteChanged } from "./actions";
import type { Milestone } from "./model";

/**
 * Called when the member's milestones have changed somewhere else than on their own page: a
 * finished goal becomes a milestone on the server (design D5), so the Goals pages call this once
 * a goal is finished, and the Milestones page then shows it without a manual refresh.
 *
 * The kept list is brought again at once, so the page has the new milestone when it opens (and
 * asks once more then, as it always does). A caller that has the milestone itself may hand it
 * over: it is in the list before the server is asked. It never throws and never waits: the
 * caller goes on at once.
 */
export function milestonesChanged(milestone?: Milestone): void {
  try {
    noteChanged(milestone);
  } catch {
    // The page asks again whenever it is shown.
  }
}
