import { useCallback, useState } from "react";

import { useLocale } from "@/i18n";
import { PAGE_WAITS_MS } from "./again";
import { ApiError, type Problem } from "./errors";
import { useApiResource, type Reload } from "./hooks";
import { getApiClient } from "./index";
import type { PageInfo } from "./types";

type Query = Record<string, string | number | boolean | null | undefined>;
type Paged<T> = { items: T[]; page: PageInfo };

/** What tells a row from every other: its kind with its id, or its slug where it has none. */
function rowKey(row: unknown): unknown {
  const { type, id, slug } = (row ?? {}) as { type?: string; id?: string; slug?: string };
  const own = id ?? slug;
  return own === undefined ? row : `${type ?? ""}:${own}`;
}

/**
 * Each row once. One that was added on the website while the pages were read moves the others
 * along, so that a page begins with rows of the page before it.
 */
function eachOnce<T>(rows: T[]): T[] {
  const seen = new Set<unknown>();
  return rows.filter((row) => {
    const key = rowKey(row);
    return !seen.has(key) && Boolean(seen.add(key));
  });
}

/** What Show more has brought to one list, and how it ended the last time. */
type More<T> = {
  key: string;
  items: T[];
  page: PageInfo | null;
  loading: boolean;
  error: ApiError | null;
};

export type PagedState<T, R> = {
  /** Tells this list from every other one, and from itself before it was read anew. */
  key: string;
  /** Page 1's whole answer (counts, eras, …). */
  first: R | null;
  items: T[];
  page: PageInfo | null;
  status: "loading" | "ready" | "error";
  error: ApiError | null;
  /** Why page 1 is this phone's copy (ResourceState). */
  copy: Problem | null;
  hasMore: boolean;
  loadingMore: boolean;
  moreError: ApiError | null;
  loadMore: () => void;
  reload: Reload;
};

/**
 * A paged list (§1.7): page 1 cache first (offline copy), then "Show more" appends the
 * next page. The website's pagination, as one growing list a screen reader can walk.
 * `keep` (1.5): every page read stays on this phone for offline reading, however long ago it was
 * read (the Explore lists; not a search).
 */
export function usePagedList<T, R extends Paged<T> = Paged<T>>(
  path: string | null,
  query: Query,
  { keep = false }: { keep?: boolean } = {},
): PagedState<T, R> {
  const first = useApiResource<R>(path, keep ? { query, keep } : { query });
  const locale = useLocale();
  const [round, setRound] = useState(0);
  const key = `${path}|${JSON.stringify(query)}|${locale}|${round}`;
  const none: More<T> = { key, items: [], page: null, loading: false, error: null };
  const [last, setMore] = useState(none);
  const more = last.key === key ? last : none;

  const page = more.page ?? first.data?.page ?? null;
  const items = eachOnce([...(first.data?.items ?? []), ...more.items]);
  const hasMore = Boolean(page && page.number < page.count && items.length < page.total);

  const loadMore = useCallback(() => {
    if (!path || !page || more.loading || page.number >= page.count) return;
    setMore({ ...more, loading: true, error: null });
    // Once another list stands here, or this one is read anew, the answer is not for it.
    const still = (change: (m: More<T>) => Partial<More<T>>) =>
      setMore((m) => (m.key === key ? { ...m, ...change(m), loading: false } : m));
    getApiClient()
      .get<R>(path, {
        query: { ...query, page: page.number + 1 },
        patienceMs: PAGE_WAITS_MS,
        ...(keep ? { keep } : null),
      })
      .then(
        ({ data }) => still((m) => ({ items: [...m.items, ...data.items], page: data.page })),
        (e: unknown) =>
          still(() => ({ error: e instanceof ApiError ? e : new ApiError("offline", 0) })),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, page, last]);

  const { reload: reloadFirst } = first;
  const reload = useCallback(() => {
    setRound((n) => n + 1);
    return reloadFirst();
  }, [reloadFirst]);

  return {
    key,
    first: first.data,
    items,
    page,
    status: first.status,
    error: first.error,
    copy: first.copy,
    hasMore,
    loadingMore: more.loading,
    moreError: more.error,
    loadMore,
    reload,
  };
}
