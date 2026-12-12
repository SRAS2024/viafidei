import { loggedOutLabels } from "@/components/profile/logged-out-labels";
import type { Translator } from "@/lib/i18n/translator";
import { changeLabels, newerVersionLabels } from "../change-labels";

/** What each goal's journal panel says, and what saving in it says, as on the journal page. */
export const goalJournalLabels = (t: Translator, locale: string) => ({
  journal: t("profile.tab.journal"),
  intro: t("profile.goals.journal.intro"),
  entryTitle: t("profile.goals.journal.entryTitle"),
  entryBody: t("profile.goals.journal.entryBody"),
  saveEntry: t("profile.goals.journal.saveEntry"),
  noEntries: t("profile.goals.journal.none"),
  loadFailed: t("profile.goals.journal.loadFailed"),
  /** Said when the entries cannot be read because the reader is logged in here no more. */
  loggedOut: loggedOutLabels(t),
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
  locale,
});

export type GoalJournalLabels = ReturnType<typeof goalJournalLabels>;

/** The words of the goals page, which its parts in the browser cannot look up themselves. */
export const goalLabels = (t: Translator, locale: string) => ({
  newGoal: t("profile.goals.new"),
  viewCompleted: t("profile.goals.viewCompleted"),
  empty: t("profile.goals.empty"),
  emptyRevisit: t("profile.goals.emptyRevisit"),
  emptyRevisitLink: t("profile.goals.emptyRevisitLink"),
  archivedCount: t("profile.goals.archivedCount"),
  title: t("profile.goals.title"),
  description: t("profile.goals.description"),
  dueDate: t("profile.goals.dueDate"),
  removeDueDate: t("profile.goals.removeDueDate"),
  startGoal: t("profile.goals.startGoal"),
  alreadyCompleted: t("profile.goals.alreadyCompleted"),
  save: t("common.save"),
  cancel: t("common.cancel"),
  edit: t("profile.goals.edit"),
  complete: t("profile.goals.complete"),
  archive: t("profile.goals.archive"),
  restore: t("profile.goals.restore"),
  delete: t("profile.goals.delete"),
  deleteTitle: t("profile.goals.deleteTitle"),
  deleteBody: t("profile.goals.deleteBody"),
  openJournal: t("profile.goals.openJournal"),
  hideJournal: t("profile.goals.hideJournal"),
  active: t("profile.goals.status.active"),
  overdue: t("profile.goals.status.overdue"),
  archived: t("profile.goals.status.archived"),
  due: t("profile.goals.due"),
  checklist: t("profile.goals.checklist"),
  addStep: t("profile.goals.addChecklist"),
  remove: t("common.remove"),
  stepAdded: t("profile.goals.stepAdded"),
  stepRemoved: t("profile.goals.stepRemoved"),
  stepGone: t("profile.goals.stepGone"),
  created: t("profile.goals.created"),
  saved: t("profile.goals.saved"),
  finished: t("profile.goals.finished"),
  putAway: t("profile.goals.putAway"),
  restored: t("profile.goals.restored"),
  deleted: t("profile.goals.deleted"),
  alreadyDone: t("profile.goals.alreadyDone"),
  changedElsewhere: t("profile.goals.changedElsewhere"),
  keepMine: t("profile.goals.keepMine"),
  newer: newerVersionLabels(t),
  unsavedEntry: t("profile.goals.unsavedEntry"),
  createFailed: t("profile.goals.createFailed"),
  saveFailed: t("profile.goals.saveFailed"),
  updateFailed: t("profile.goals.updateFailed"),
  deleteFailed: t("profile.goals.deleteFailed"),
  stepSaveFailed: t("profile.goals.stepSaveFailed"),
  stepAddFailed: t("profile.goals.stepAddFailed"),
  stepRemoveFailed: t("profile.goals.stepRemoveFailed"),
  change: changeLabels(t, locale),
  journal: goalJournalLabels(t, locale),
  locale,
});

export type GoalLabels = ReturnType<typeof goalLabels>;

/** The words of the completed goals' page. */
export const completedGoalLabels = (t: Translator, locale: string) => ({
  completedOn: t("profile.goals.completedOn"),
  checklist: t("profile.goals.checklist"),
  empty: t("profile.goals.completedEmpty"),
  goals: t("profile.tab.goals"),
  showMore: t("common.showMore"),
  journalLoadFailed: t("profile.goals.journal.loadFailed"),
  cancel: t("common.cancel"),
  delete: t("profile.goals.delete"),
  deleteTitle: t("profile.goals.deleteTitle"),
  deleteBody: t("profile.goals.deleteCompletedBody"),
  deleteFailed: t("profile.goals.deleteFailed"),
  deleted: t("profile.goals.deleted"),
  change: changeLabels(t, locale),
  locale,
});

export type CompletedGoalLabels = ReturnType<typeof completedGoalLabels>;
