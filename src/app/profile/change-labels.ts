import { loggedOutLabels } from "@/components/profile/logged-out-labels";
import type { Translator } from "@/lib/i18n/translator";

/**
 * Why the member's goals or milestones could not be read, or a change to them was not made,
 * in the reader's language. The page looks these up; member-change.tsx, in the browser, says
 * them.
 */
export const changeLabels = (t: Translator, locale: string) => ({
  ...loggedOutLabels(t),
  // After a single press there is nothing written to save again; after a form there is.
  agreementNeeded: t("profile.change.agreementNeeded"),
  typedAgreementNeeded: t("agreement.interstitialLead"),
  acceptNewTab: t("agreement.acceptNewTab"),
  tooLong: t("profile.change.tooLong"),
  rateLimited: t("profile.change.rateLimited"),
  noAnswer: t("profile.change.noAnswer"),
  loadFailed: t("profile.change.loadFailed"),
  locale,
});

export type ChangeLabels = ReturnType<typeof changeLabels>;

/** The newer version of an entry or a goal, beside the one that is in its form (NewerVersion.tsx). */
export const newerVersionLabels = (t: Translator) => ({
  look: t("profile.change.newer.look"),
  heading: t("profile.change.newer.heading"),
  /** Said with the newer version: what Save does from then on. */
  saveReplaces: t("profile.change.newer.saveReplaces"),
});

export type NewerVersionLabels = ReturnType<typeof newerVersionLabels>;
