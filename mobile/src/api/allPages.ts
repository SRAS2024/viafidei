import type { ApiClient } from "./client";
import { ApiError } from "./errors";

/** The most rows the server gives at once. */
const PAGE_SIZE = 100;

/**
 * One of the member's lists, whole, however long it is, in the server's order (docs/api-v1.md:
 * pages of 100, and how many there are in `page.count`). Nothing is left out: what is not in the
 * list is taken as removed on the website. A row added while the pages are read moves the rest
 * along: one with an id is kept once. An answer that holds no list is a failure, so that the
 * phone's copy is never emptied by it.
 */
export async function allPages(client: Pick<ApiClient, "send">, path: string): Promise<unknown[]> {
  const all: unknown[] = [];
  const seen = new Set<unknown>();
  let before = "";
  for (let page = 1; ; page++) {
    const res = await client.send<{ items?: unknown; page?: { count?: number } } | null>(
      "GET",
      `${path}${path.includes("?") ? "&" : "?"}page=${page}&pageSize=${PAGE_SIZE}`,
      undefined,
      { auth: true },
    );
    if (!Array.isArray(res?.items)) throw new ApiError("server_error", 500);
    const items = res.items as ({ id?: unknown } | null)[];
    // The page before once more, or an empty one: there are no others, whatever is counted.
    const says = JSON.stringify(items);
    if (!items.length || says === before) return all;
    before = says;
    for (const row of items) {
      const id = row?.id;
      if (id !== undefined && seen.has(id)) continue;
      seen.add(id);
      all.push(row);
    }
    const last = res.page?.count ?? (items.length < PAGE_SIZE ? page : Infinity);
    if (page >= last) return all;
  }
}
