/**
 * Lane goals (1.4): the Goals pages and a goal's journal. Spread after the base dictionary, the
 * earlier parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must
 * be listed in ./overrides.ts. Every language file of this part has exactly these keys (a
 * missing or extra one is a type error).
 */
export const v14ben = {
  // The two lists.
  "goals.toggle": "Goals to show",
  "goals.new.hint": "Opens a form for a new goal.",
  "goals.open.hint": "Opens this goal.",
  "goals.stepsDone.one": "{done} of {count} step done",
  "goals.stepsDone.few": "{done} of {count} steps done",
  "goals.stepsDone.many": "{done} of {count} steps done",
  "goals.stepsDone.other": "{done} of {count} steps done",
  "goals.overdue": "Overdue, due {date}",
  "goals.completedOn": "Completed {date}",
  "goals.archived": "Archived ({count})",
  "goals.archivedStatus": "Archived",
  "goals.emptyCurrent": "No goals in progress yet.",
  "goals.emptyCompleted": "No completed goals yet.",
  "goals.countCurrent.one": "{count} goal in progress",
  "goals.countCurrent.few": "{count} goals in progress",
  "goals.countCurrent.many": "{count} goals in progress",
  "goals.countCurrent.other": "{count} goals in progress",
  "goals.countCompleted.one": "{count} completed goal",
  "goals.countCompleted.few": "{count} completed goals",
  "goals.countCompleted.many": "{count} completed goals",
  "goals.countCompleted.other": "{count} completed goals",
  "goals.unavailable": "Goals aren't available yet.",
  "goals.gone": "This goal is no longer here.",
  // The checklist.
  "goals.newStep": "New step",
  "goals.step.added": "Step added: {label}",
  "goals.step.removed": "Step removed: {label}",
  "goals.step.required": "Write the step first.",
  "goals.step.gone": "That step is no longer in this goal.",
  "goals.ticksWaiting": "What you checked is kept on this device until it can be sent.",
  // The form.
  "goals.editTitle": "Edit goal",
  "goals.noDueDate": "No due date",
  "goals.removeDue": "Remove due date",
  "goals.dueRemoved": "Due date removed.",
  "goals.titleRequired": "Add a title to save this goal.",
  "goals.tooLong":
    "This is {count} characters long and the limit is {max}. Shorten it, then try again.",
  // What is asked first, and what is said once it is done.
  "goals.restore": "Restore",
  "goals.completeTitle": "Mark “{title}” complete?",
  "goals.completeBody": "It moves to Completed and becomes a milestone. This cannot be undone.",
  "goals.deleteKeepsJournals": "Its entries stay in your journals.",
  "goals.deleteKeepsMilestone": "Its milestone stays in your milestones.",
  "goals.started": "Goal started.",
  "goals.saved": "Goal saved.",
  "goals.finished": "“{title}” is finished. It is under Completed and in your milestones.",
  "goals.archivedSaid": "Goal archived. It is under Archived on the Goals page.",
  "goals.restored": "Goal restored. It is in progress again.",
  "goals.deleted": "Goal deleted.",
  // What did not work, and what to do about it.
  "goals.failed.rateLimited":
    "That was too many changes in a short time. Wait a minute, then try again.",
  "goals.failed.completed": "This goal is already completed, so it can no longer be changed.",
  "goals.failed.agreement": "To change your goals, accept the current Terms & Conditions first.",
  // A goal's or a journal's words that wait for the Terms & Conditions (the Agreement).
  "agreement.notSaved":
    "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.",
  // A journal written for a goal that was deleted meanwhile.
  "journals.savedWithoutGoal": "Journal saved. Its goal is no longer here.",
} as const;
export type V14BKey = keyof typeof v14ben;
export type V14BDict = Record<V14BKey, string>;
