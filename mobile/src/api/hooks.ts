import { useCallback, useEffect, useState } from "react";

import { useLocale } from "@/i18n";
import { againInMs, asksAgain, cameByItself, PAGE_WAITS_MS } from "./again";
import type { GetOptions, Query } from "./client";
import { ApiError } from "./errors";
import { getApiClient } from "./index";
import type { ApiErrorCode } from "./types";

export type ResourceState<T> = {
  /**
   * The answer for exactly this request (path, options, language), never an earlier
   * request's. A reload of the same request keeps it on screen until the new one arrives.
   */
  data: T | null;
  /** loading: nothing to show yet; ready: data shown (maybe stale); error: nothing to show. */
  status: "loading" | "ready" | "error";
  error: ApiError | null;
  /** The network failed: what is shown, if anything, is this phone's copy. */
  offline: boolean;
  /** This phone's copy is shown, because the website could not answer. */
  outdated: boolean;
  reload: () => void;
};

type Snapshot<T> = {
  /** The request (resource + reload count) this snapshot answers. */
  key: string | null;
  /** The resource `data` belongs to; earlier data is never moved onto another resource. */
  dataKey: string | null;
  data: T | null;
  /** Why the website's answer is not here: `data` then is this phone's copy, or nothing. */
  failure: ApiError | null;
  /** The network answered (or failed) for `key`. */
  settled: boolean;
};

const EMPTY = { key: null, dataKey: null, data: null, failure: null, settled: false };

/** A failure that says nothing about what is shown already: that stays. */
const PASSING: ReadonlySet<ApiErrorCode> = new Set([
  "offline",
  "rate_limited",
  "server_error",
  "unavailable",
]);

/**
 * Cache first, then the network: the saved copy draws at once, the fresh one replaces it
 * when it arrives. `path` null waits (e.g. no query yet). Pulling to refresh keeps the
 * shown answer until the new one arrives; a different request (another day, Church,
 * filter or search) never shows the previous one's answer: it is loading until its own
 * saved copy or answer arrives, and an error (offline, nothing saved) if neither does.
 *
 * Refused because too many ask at once, it asks again by itself as soon as it may (again.ts);
 * what is shown meanwhile, the copy or why there is nothing, stays until the answer is here.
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
  /** The refusal after which it is asked again by itself. */
  const [after, setAfter] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!path || !key || !resource) return;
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
            // The network already answered: only a failure with nothing shown takes the copy.
            if (s.data || !s.failure || !PASSING.has(s.failure.code)) return s;
            return { ...s, dataKey: resource, data: hit };
          }
          if (s.key === key && s.dataKey === resource && s.data) return s;
          return { key, dataKey: resource, data: hit, failure: null, settled: false };
        });
      })
      .catch(() => undefined);
    api
      .get<T>(path, { patienceMs: PAGE_WAITS_MS, ...options, signal: controller.signal })
      .then((res) => {
        if (!live) return;
        if (after) cameByItself(after);
        const failure = res.why ?? (res.source === "cache" ? new ApiError("offline", 0) : null);
        setSnap({ key, dataKey: resource, data: res.data, failure, settled: true });
      })
      .catch((e: unknown) => {
        if (!live) return;
        const failure = e instanceof ApiError ? e : new ApiError("offline", 0);
        setSnap((s) =>
          s.data && s.dataKey === resource && PASSING.has(failure.code)
            ? { ...s, key, failure, settled: true }
            : { key, dataKey: null, data: null, failure, settled: true },
        );
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [path, key, resource, optsKey, after]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const mine = resource !== null && snap.dataKey === resource && snap.data !== null;
  const failure = snap.key === key ? snap.failure : null;

  useEffect(() => {
    const ms = againInMs(failure);
    if (ms === null) return;
    const id = setTimeout(() => setAfter(failure), ms);
    return () => clearTimeout(id);
  }, [failure]);

  return {
    data: mine ? snap.data : null,
    status: mine ? "ready" : failure ? "error" : "loading",
    error: mine ? null : failure,
    offline: failure?.code === "offline",
    // A refusal that is soon over is nothing to tell somebody who has the page before them.
    outdated: mine && failure !== null && failure.code !== "offline" && !asksAgain(failure),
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
