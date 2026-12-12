import { useCallback, useEffect, useRef, useState } from "react";

import { useLocale } from "@/i18n";
import { ApiError, problemIn, type Problem } from "./errors";
import { getApiClient } from "./index";
import type { GetOptions, Query } from "./client";

export type ResourceState<T> = {
  /**
   * The answer for exactly this request (path, options, language), never an earlier
   * request's. A reload of the same request keeps it on screen until the new one arrives.
   */
  data: T | null;
  /** loading: nothing to show yet; ready: data shown (maybe stale); error: nothing to show. */
  status: "loading" | "ready" | "error";
  error: ApiError | null;
  /** Why `data` is this phone's copy; null when it is the website's answer. */
  copy: Problem | null;
  /**
   * Asks again. What the page shows stays until the answer is here, and so does the failure:
   * the button that was pressed keeps its place.
   */
  reload: Reload;
};

/**
 * Resolves with how asking again ended: null when the answer came, undefined when something else
 * is asked for by then (another day, another filter), so that nobody is told of what is gone.
 */
export type Reload = () => Promise<ApiError | null | undefined>;

type Snapshot<T> = {
  /** The request (resource + reload count) this snapshot answers. */
  key: string | null;
  /** What was asked for: an earlier answer is never moved onto another resource. */
  resource: string | null;
  data: T | null;
  error: ApiError | null;
  copy: Problem | null;
  /** The network answered (or failed) for `key`. */
  settled: boolean;
};

const EMPTY = { key: null, resource: null, data: null, error: null, copy: null, settled: false };

/**
 * Cache first, then the network: the saved copy draws at once, the fresh one replaces it
 * when it arrives. `path` null waits (e.g. no query yet). Pulling to refresh keeps the
 * shown answer until the new one arrives; a different request (another day, Church,
 * filter or search) never shows the previous one's answer: it is loading until its own
 * saved copy or answer arrives, and an error (offline, nothing saved) if neither does.
 */
export function useApiResource<T>(
  path: string | null,
  opts: Omit<GetOptions, "signal"> = {},
): ResourceState<T> {
  const locale = useLocale();
  const [nonce, setNonce] = useState(0);
  const optsKey = JSON.stringify(opts);
  const resource = path ? `${path}|${optsKey}|${locale}` : null;
  const key = resource ? `${resource}|${nonce}` : null;
  const [snap, setSnap] = useState<Snapshot<T>>(EMPTY);
  /** Those who asked again (for what), and wait for how it ends. */
  const waiting = useRef<{ resource: string; tell: (how?: ApiError | null) => void }[]>([]);

  useEffect(() => {
    const answered = (how: ApiError | null) => {
      for (const asked of waiting.current.splice(0)) {
        asked.tell(asked.resource === resource ? how : undefined);
      }
    };
    if (!path || !key || !resource) {
      answered(null);
      return undefined;
    }
    const options = JSON.parse(optsKey) as Omit<GetOptions, "signal">;
    const controller = new AbortController();
    let live = true;
    const api = getApiClient();
    api
      .cached<T>(path, options)
      .then((hit) => {
        if (!live || !hit) return;
        setSnap((s) => {
          if (s.key === key && s.settled) {
            // The network already answered: only a failure with nothing shown takes the saved copy.
            const copy = s.data || !s.error ? null : problemIn(s.error);
            return copy ? { key, resource, data: hit, error: null, copy, settled: true } : s;
          }
          // Asked again: what is shown stays until the answer, its failure too.
          if (s.resource === resource && (s.data || s.error)) return s;
          return { key, resource, data: hit, error: null, copy: null, settled: false };
        });
      })
      .catch(() => undefined);
    api
      .get<T>(path, { ...options, signal: controller.signal })
      .then((res) => {
        if (!live) return;
        const { data, source, failure = new ApiError("offline", 0) } = res;
        const saved = source === "cache";
        const copy = saved ? (problemIn(failure) ?? "server") : null;
        setSnap({ key, resource, data, error: null, copy, settled: true });
        answered(saved ? failure : null);
      })
      .catch((e: unknown) => {
        if (!live) return;
        const error = e instanceof ApiError ? e : new ApiError("offline", 0);
        const problem = problemIn(error);
        setSnap((s) =>
          s.data && s.resource === resource && problem
            ? { ...s, key, copy: problem, settled: true }
            : { key, resource, data: null, error, copy: null, settled: true },
        );
        answered(error);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [path, key, resource, optsKey]);

  const reload: Reload = useCallback(() => {
    if (!resource) return Promise.resolve(undefined);
    return new Promise((tell) => {
      waiting.current.push({ resource, tell });
      setNonce((n) => n + 1);
    });
  }, [resource]);
  const mine = resource !== null && snap.resource === resource;
  return {
    data: mine ? snap.data : null,
    status: mine && snap.data !== null ? "ready" : mine && snap.error ? "error" : "loading",
    error: mine ? snap.error : null,
    copy: mine ? snap.copy : null,
    reload,
  };
}

/**
 * While `when`, what this phone has of that answer stays on it for good (the readings of a day the
 * member saved open offline however long ago that was). `when` waits for the answer itself.
 */
export function useKeptCopy(path: string, query: Query, when: boolean): void {
  const asked = JSON.stringify(query);
  useEffect(() => {
    if (when) void getApiClient().keep(path, { query: JSON.parse(asked) as Query });
  }, [path, asked, when]);
}
