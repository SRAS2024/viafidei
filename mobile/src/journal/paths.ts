/**
 * Where a journal's pages are: the member's journals in Saved, or the ones written for one goal
 * in Profile (1.4), so a page opened from a goal stays in that tab. `base` holds `/new`,
 * `/{entry}` and `/{entry}/edit`; `home` is the page its list is on.
 */
export type JournalPlace = { base: string; home: string; goalId: string | null };

export const SAVED_JOURNALS: JournalPlace = {
  base: "/saved/journals",
  home: "/saved/journals",
  goalId: null,
};

export const goalJournal = (goalId: string): JournalPlace => ({
  base: `/profile/goals/${goalId}/journal`,
  home: `/profile/goals/${goalId}`,
  goalId,
});
