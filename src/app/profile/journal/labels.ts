import type { Translator } from "@/lib/i18n/translator";
import { changeLabels } from "../change-labels";

/** The journal's words, which its parts in the browser cannot look up. */
export const journalLabels = (t: Translator, locale: string, favoritesOnly: boolean) => ({
  title: t("profile.journal.title"),
  body: t("profile.journal.body"),
  placeholder: t("profile.journal.placeholder"),
  format: {
    group: t("profile.journal.format.group"),
    bold: t("profile.journal.format.bold"),
    italic: t("profile.journal.format.italic"),
    heading: t("profile.journal.format.heading"),
    quote: t("profile.journal.format.quote"),
    bullets: t("profile.journal.format.bullets"),
    numbers: t("profile.journal.format.numbers"),
  },
  save: t("profile.journal.save"),
  cancel: t("profile.journal.cancel"),
  newEntry: t("profile.journal.newEntry"),
  edit: t("profile.journal.edit"),
  saved: t("profile.journal.saved"),
  titleTooLong: t("profile.journal.titleTooLong"),
  bodyTooLong: t("profile.journal.bodyTooLong"),
  signedOut: t("profile.journal.signedOut"),
  logInNewTab: t("profile.journal.logInNewTab"),
  agreementNeeded: t("agreement.interstitialLead"),
  acceptNewTab: t("agreement.acceptNewTab"),
  rateLimited: t("profile.journal.rateLimited"),
  saveFailed: t("profile.journal.saveFailed"),
  serverFailed: t("profile.journal.serverFailed"),
  draftBack: t("profile.journal.draftBack"),
  leaveWarning: t("profile.journal.leaveWarning"),
  favorite: t("profile.journal.favorite"),
  favoriteFailed: t("save.failed"),
  pdf: t("profile.journal.pdfLabel"),
  delete: t("profile.journal.delete"),
  deleteTitle: t("profile.journal.deleteTitle"),
  deleteBody: t("profile.journal.deleteBody"),
  deleted: t("profile.journal.deleted"),
  deleteFailed: t("profile.journal.deleteFailed"),
  empty: favoritesOnly ? t("profile.journal.emptyFavorites") : t("profile.journal.empty"),
  change: changeLabels(t, locale),
  locale,
});

export type JournalLabels = ReturnType<typeof journalLabels>;
