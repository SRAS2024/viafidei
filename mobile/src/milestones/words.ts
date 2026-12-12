import type { MilestoneFailure } from "@/api/milestones";
import { counted, type MessageKey, type Translate } from "@/i18n";

/** What was being done: recording a preset, removing a milestone, saving the member's words. */
export type MilestoneWrite = "record" | "remove" | "save";

const FAILURE_WORDS: Record<MilestoneWrite, Record<MilestoneFailure, MessageKey>> = {
  record: {
    offline: "error.noAnswer",
    rate_limited: "error.tooManyChanges",
    agreement: "milestones.held",
    unavailable: "milestones.unavailable",
    invalid: "milestones.recordFailed",
    server: "milestones.recordFailed",
  },
  remove: {
    offline: "error.noAnswer",
    rate_limited: "error.tooManyChanges",
    // Removing never waits for the Agreement.
    agreement: "site:profile.milestones.removeFailed",
    unavailable: "milestones.unavailable",
    invalid: "site:profile.milestones.removeFailed",
    server: "site:profile.milestones.removeFailed",
  },
  // Each of these says that what was written is still there, as a goal's and a journal's do.
  save: {
    offline: "site:profile.journal.saveFailed",
    rate_limited: "site:profile.journal.rateLimited",
    agreement: "agreement.notSaved",
    unavailable: "milestones.unavailable",
    invalid: "site:profile.journal.serverFailed",
    server: "site:profile.journal.serverFailed",
  },
};

/** Pure and tested: the sentence for a write that did not work. */
export function failureKey(write: MilestoneWrite, failure: MilestoneFailure): MessageKey {
  return FAILURE_WORDS[write][failure];
}

/** Pure and tested: how many are recorded, in the reader's plural ("None recorded yet."). */
export function countWords(t: Translate, count: number): string {
  return count === 0 ? t("milestones.none") : counted(t, "milestones.count", count);
}
