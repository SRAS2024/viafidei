import { useCallback, useEffect, useRef, useState } from "react";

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

export type PagedState<T, R> = {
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
 */
export function usePagedList<T, R extends Paged<T> = Paged<T>>(
  path: string | null,
  query: Query,
): PagedState<T, R> {
  const first = useApiResource<R>(path, { query });
  const key = `${path}|${JSON.stringify(query)}`;
  const [more, setMore] = useState<{ key: string; items: T[]; page: PageInfo | null }>({
    key,
    items: [],
    page: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<ApiError | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const extra = more.key === key ? more : { key, items: [] as T[], page: null };
  const page = extra.page ?? first.data?.page ?? null;
  const items = eachOnce([...(first.data?.items ?? []), ...extra.items]);
  const hasMore = Boolean(page && page.number < page.count && items.length < page.total);

  const loadMore = useCallback(() => {
    if (!path || !page || loadingMore || page.number >= page.count) return;
    setLoadingMore(true);
    setMoreError(null);
    getApiClient()
      .get<R>(path, { query: { ...query, page: page.number + 1 }, patienceMs: PAGE_WAITS_MS })
      .then((res) => {
        if (!live.current) return;
        setMore((m) => {
          const base = m.key === key ? m.items : [];
          return { key, items: [...base, ...res.data.items], page: res.data.page };
        });
      })
      .catch((e: unknown) => {
        if (live.current) setMoreError(e instanceof ApiError ? e : new ApiError("offline", 0));
      })
      .finally(() => {
        if (live.current) setLoadingMore(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, page, loadingMore]);

  const { reload: reloadFirst } = first;
  const reload = useCallback(() => {
    setMore({ key, items: [], page: null });
    return reloadFirst();
  }, [key, reloadFirst]);

  return {
    first: first.data,
    items,
    page,
    status: first.status,
    error: first.error,
    copy: first.copy,
    hasMore,
    loadingMore,
    moreError,
    loadMore,
    reload,
  };
}
