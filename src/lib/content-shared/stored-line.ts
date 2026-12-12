/**
 * The one line kept with an entry ("Priest · Doctor of the Church — Angelic Doctor · Feast
 * January 28") as a page shows it. The stored line has a dash before the part that explains
 * the one before it, and the installed apps find a Doctor's title by that dash, so it is
 * stored and answered so. On a page a colon says the same, and no voice reads a dash aloud.
 */
export function shownLine(stored: string): string {
  return stored.replace(/\s+—\s+/gu, ": ");
}
