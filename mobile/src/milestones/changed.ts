/**
 * Called when the member's milestones have changed somewhere else than on their own page: a
 * finished goal becomes a milestone on the server (design D5), so the Goals pages call this once
 * a goal is finished, and the Milestones page then shows it without a manual refresh.
 *
 * The skeleton's does nothing; the milestones lane has it mark the kept list as out of date and
 * bring it again. It never throws and never waits: the caller goes on at once.
 */
export function milestonesChanged(): void {}
