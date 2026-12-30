/**
 * Pages for Escalated, Closed and History: twenty tickets a page, and page
 * buttons in windows of five — `< 1 2 3 4 5 >`, then `< 6 7 8 9 10 >`.
 *
 * `<` is disabled in the first window and otherwise goes to the first page
 * of the window before; `>` is disabled while no page lies beyond the
 * current window and otherwise goes to the first page of the next. The page
 * asked for is clamped to the pages there are, so a stale link to page 9 of
 * a list that now has 3 shows page 3.
 *
 * No imports: the console's page buttons and the server use the same
 * arithmetic.
 */

export const PAGE_SIZE = 20;
export const PAGE_WINDOW = 5;

export interface PageWindow {
  /** The page shown, 1-based, after clamping. */
  page: number;
  /** How many pages there are; at least 1, so an empty list is page 1 of 1. */
  pageCount: number;
  /** How many tickets the list holds in all. */
  total: number;
  perPage: number;
  /** The page buttons of this window, in order (`[6, 7, 8, 9, 10]`). */
  pages: number[];
  /** Where `<` goes, or null when it is disabled (the first window). */
  previousWindowPage: number | null;
  /** Where `>` goes, or null when it is disabled (no page beyond this window). */
  nextWindowPage: number | null;
  /** The rows to skip for this page. */
  offset: number;
}

/** A page number from a query string: a positive integer, else 1. */
export function pageParam(value: string | string[] | null | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !/^\d{1,6}$/.test(raw)) return 1;
  const page = Number(raw);
  return page >= 1 ? page : 1;
}

export function pageWindow(
  requested: number,
  total: number,
  perPage: number = PAGE_SIZE,
  windowSize: number = PAGE_WINDOW,
): PageWindow {
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / perPage));
  const page = Math.min(
    Math.max(1, Math.floor(Number.isFinite(requested) ? requested : 1)),
    pageCount,
  );
  const windowStart = Math.floor((page - 1) / windowSize) * windowSize + 1;
  const windowEnd = Math.min(windowStart + windowSize - 1, pageCount);
  const pages: number[] = [];
  for (let n = windowStart; n <= windowEnd; n += 1) pages.push(n);
  return {
    page,
    pageCount,
    total: Math.max(0, total),
    perPage,
    pages,
    previousWindowPage: windowStart > 1 ? windowStart - windowSize : null,
    nextWindowPage: windowEnd < pageCount ? windowEnd + 1 : null,
    offset: (page - 1) * perPage,
  };
}
