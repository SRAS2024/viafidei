import { useCallback, useEffect, useRef, useState } from "react";

import { useLocale } from "@/i18n";
import { againInMs, askedByItself, cameAfter, PAGE_WAITS_MS } from "./again";
import type { GetOptions } from "./client";
import { ApiError, problemIn, type Problem } from "./errors";
import { getApiClient } from "./index";

export type ResourceState<T> = {
  /**
   * The answer for exactly this request (path, options, language), never an earlier
   * request's. A reload of the same request keeps it on screen until the new one arrives.
   */
  data: T | null;
  /** loading: nothing to show yet; ready: data shown (maybe stale); error: nothing to show. */
  status: "loading" | "ready" | "error";
  error: ApiError | null;
  /** Why `data` is this phone's copy; null when it is the website's answer, or soon will be. */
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
  /** Why the website's answer is not here: `data` then is this phone's copy, or nothing. */
  failure: ApiError | null;
  /** The network answered (or failed) for `key`. */
  settled: boolean;
};

const EMPTY = { key: null, resource: null, data: null, failure: null, settled: false };

/**
 * Cache first, then the network: the saved copy draws at once, the fresh one replaces it
 * when it arrives. `path` null waits (e.g. no query yet). Pulling to refresh keeps the
 * shown answer until the new one arrives; a different request (another day, Church,
 * filter or search) never shows the previous one's answer: it is loading until its own
 * saved copy or answer arrives, and an error (offline, nothing saved) if neither does.
 *
 * Refused because too many ask at once, it asks again by itself as soon as it may (again.ts).
 *
 * `spare` names a copy kept apart from the answers (ApiClient.store), which is shown while this
 * phone has none of the answer itself (src/mycontent/savedDays.ts).
 */
export function useApiResource<T>(
  path: string | null,
  opts: Omit<GetOptions, "signal"> & { spare?: string } = {},
): ResourceState<T> {
  const locale = useLocale();
  const [nonce, setNonce] = useState(0);
  const optsKey = JSON.stringify(opts);
  const resource = path ? `${path}|${optsKey}|${locale}` : null;
  const key = resource ? `${resource}|${nonce}` : null;
  const [snap, setSnap] = useState<Snapshot<T>>(EMPTY);
  /** Those who asked again (for what), and wait for how it ends. */
  const waiting = useRef<{ resource: string; tell: (how?: ApiError | null) => void }[]>([]);
  /** Why the answer to this request was not here until now. */
  const missing = useRef<{ resource: string; failure: ApiError } | null>(null);

  useEffect(() => {
    const answered = (failure: ApiError | null) => {
      const before = missing.current;
      if (!failure && before?.resource === resource) cameAfter(before.failure);
      missing.current = failure && resource ? { resource, failure } : null;
      for (const asked of waiting.current.splice(0)) {
        asked.tell(asked.resource === resource ? failure : undefined);
      }
    };
    if (!path || !key || !resource) {
      answered(null);
      return undefined;
    }
    const { spare, ...options } = JSON.parse(optsKey) as typeof opts;
    const controller = new AbortController();
    let live = true;
    const api = getApiClient();
    api
      .cached<T>(path, options)
      .then((hit) => hit ?? (spare ? api.cached<T>(spare) : null))
      .then((hit) => {
        if (!live || !hit) return;
        setSnap((s) => {
          if (s.key === key && s.settled) {
            // The network already answered: only a failure with nothing shown takes the copy.
            return s.data || !s.failure || !problemIn(s.failure) ? s : { ...s, data: hit };
          }
          // Asked again: what is shown stays until the answer, its failure too.
          if (s.resource === resource && (s.data || s.failure)) return s;
          return { key, resource, data: hit, failure: null, settled: false };
        });
      })
      .catch(() => undefined);
    api
      .get<T>(path, { patienceMs: PAGE_WAITS_MS, ...options, signal: controller.signal })
      .then(({ data, source, why }) => {
        if (!live) return;
        const failure = source === "cache" ? (why ?? new ApiError("offline", 0)) : null;
        answered(failure);
        setSnap({ key, resource, data, failure, settled: true });
      })
      .catch((e: unknown) => {
        if (!live) return;
        const failure = e instanceof ApiError ? e : new ApiError("offline", 0);
        answered(failure);
        setSnap((s) =>
          s.data && s.resource === resource && problemIn(failure)
            ? { ...s, key, failure, settled: true }
            : { key, resource, data: null, failure, settled: true },
        );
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
  const { data, failure } = mine ? snap : EMPTY;
  // While it is asked again by somebody's press, that is enough.
  const refused = snap.key === key && snap.settled ? failure : null;
  useEffect(() => {
    const ms = againInMs(refused);
    if (!refused || ms === null) return undefined;
    const id = setTimeout(() => {
      askedByItself(refused);
      setNonce((n) => n + 1);
    }, ms);
    return () => clearTimeout(id);
  }, [refused]);

  const why = data !== null && failure ? (problemIn(failure) ?? "server") : null;
  return {
    data,
    status: data !== null ? "ready" : failure ? "error" : "loading",
    error: data === null ? failure : null,
    // A refusal that is soon over is nothing to tell somebody who has the page before them.
    copy: why === "soon" ? null : why,
    reload,
  };
}
