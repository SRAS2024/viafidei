import type { JournalFailure } from "@/api/journal";
import type { MessageKey } from "@/i18n";
import { JOURNAL_BODY_MAX, JOURNAL_TITLE_MAX } from "./model";

/**
 * Pure and tested: the words for a journal call that did not work, in the website's own
 * sentences where it has them (each says the writing is still here), with the values they name.
 */
export function failureMessage(failure: JournalFailure): {
  key: MessageKey;
  vars?: Record<string, number>;
} {
  switch (failure) {
    case "offline":
      return { key: "site:profile.journal.saveFailed" };
    case "rate_limited":
      return { key: "site:profile.journal.rateLimited" };
    case "invalid":
      return {
        key: "site:profile.journal.notSaved",
        vars: { titleMax: JOURNAL_TITLE_MAX, bodyMax: JOURNAL_BODY_MAX },
      };
    case "unavailable":
      return { key: "journals.unavailable" };
    case "missing":
      return { key: "journals.gone" };
    case "agreement":
      return { key: "agreement.notSaved" };
    default:
      return { key: "site:profile.journal.serverFailed" };
  }
}

/** Pure and tested: why a journal was not deleted (nothing was being saved). */
export function deleteFailure(failure: JournalFailure): MessageKey {
  if (failure === "offline") return "account.offline";
  return failure === "rate_limited" ? "goals.failed.rateLimited" : "error.generic";
}
