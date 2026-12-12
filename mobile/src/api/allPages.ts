import type { ApiClient } from "./client";
import { ApiError } from "./errors";

/** The most rows the server gives at once. */
const PAGE_SIZE = 100;
/** Reading ends here (10,000 rows), should the server never say which page is the last. */
const MOST_PAGES = 100;

/**
 * One of the member's lists, whole, in the server's order (docs/api-v1.md: pages of 100, and how
 * many there are in `page.count`). A row added while the pages are read moves the rest along: one
 * with an id is kept once. An answer that holds no list is a failure, so that the phone's copy is
 * never emptied by it.
 */
export async function allPages(client: Pick<ApiClient, "send">, path: string): Promise<unknown[]> {
  const all: unknown[] = [];
  const seen = new Set<unknown>();
  for (let page = 1; page <= MOST_PAGES; page++) {
    const res = await client.send<{ items?: unknown; page?: { count?: number } } | null>(
      "GET",
      `${path}${path.includes("?") ? "&" : "?"}page=${page}&pageSize=${PAGE_SIZE}`,
      undefined,
      { auth: true },
    );
    if (!Array.isArray(res?.items)) throw new ApiError("server_error", 500);
    const items = res.items as ({ id?: unknown } | null)[];
    for (const row of items) {
      const id = row?.id;
      if (id !== undefined && seen.has(id)) continue;
      seen.add(id);
      all.push(row);
    }
    const last = res.page?.count ?? (items.length < PAGE_SIZE ? page : MOST_PAGES);
    if (page >= last || !items.length) break;
  }
  return all;
}
