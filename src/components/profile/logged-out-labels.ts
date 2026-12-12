import type { Translator } from "@/lib/i18n/translator";

/**
 * What a member's control says once their login in this browser has ended. The page looks the
 * words up; logged-out.tsx, in the browser, says them.
 */
export const loggedOutLabels = (t: Translator) => ({
  signedOut: t("profile.change.signedOut"),
  /** Says too that it opens in a new tab. */
  logInNewTab: t("profile.journal.logInNewTab"),
});

export type LoggedOutLabels = ReturnType<typeof loggedOutLabels>;

/** The same for a choice that this browser keeps by itself, whoever is logged in. */
export const keptInBrowserLabels = (t: Translator): LoggedOutLabels => ({
  ...loggedOutLabels(t),
  signedOut: t("profile.change.keptInBrowser"),
});
