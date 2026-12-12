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

/**
 * Newest date first, then newest created first, then by id: two entries made in the same
 * moment always come in the same order, so that no page repeats one and leaves out another.
 */
export function compareJournalByDate(
  a: JournalDated & { id: string },
  b: JournalDated & { id: string },
): number {
  return (
    journalDateOf(b).localeCompare(journalDateOf(a)) ||
    b.createdAt.getTime() - a.createdAt.getTime() ||
    (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
  );
}
