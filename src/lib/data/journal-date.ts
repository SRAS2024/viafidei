/**
 * The date a journal entry is shown and sorted by, on the website and in the apps: the
 * date the member gave it (`entryDate`, a calendar date with no time), else the UTC date
 * the entry was created. One rule, so both places list the same entries in the same order.
 */
export interface JournalDated {
  entryDate: Date | null;
  createdAt: Date;
}

/** "YYYY-MM-DD" */
export function journalDateOf(entry: JournalDated): string {
  return (entry.entryDate ?? entry.createdAt).toISOString().slice(0, 10);
}

/** Newest date first, then newest created first (a stable, total order). */
export function compareJournalByDate(a: JournalDated, b: JournalDated): number {
  const byDate = journalDateOf(b).localeCompare(journalDateOf(a));
  return byDate !== 0 ? byDate : b.createdAt.getTime() - a.createdAt.getTime();
}
