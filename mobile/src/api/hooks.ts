import { useCallback, useEffect, useState } from "react";

import { useLocale } from "@/i18n";
import { ApiError } from "./errors";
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
  /** Shown from this phone's copy because the network failed. */
  offline: boolean;
  reload: () => void;
};

type Snapshot<T> = {
  /** The request (resource + reload count) this snapshot answers. */
  key: string | null;
  /** The resource `data` belongs to; earlier data is never moved onto another resource. */
  dataKey: string | null;
  data: T | null;
  error: ApiError | null;
  offline: boolean;
  /** The network answered (or failed) for `key`. */
  settled: boolean;
};

const EMPTY = { key: null, dataKey: null, data: null, error: null, offline: false, settled: false };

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
            // The network already answered: only an offline failure with nothing shown
            // takes the saved copy.
            if (s.data || s.error?.code !== "offline") return s;
            return { key, dataKey: resource, data: hit, error: null, offline: true, settled: true };
          }
          if (s.key === key && s.dataKey === resource && s.data) return s;
          return { key, dataKey: resource, data: hit, error: null, offline: false, settled: false };
        });
      })
      .catch(() => undefined);
    api
      .get<T>(path, { ...options, signal: controller.signal })
      .then((res) => {
        if (live) {
          setSnap({
            key,
            dataKey: resource,
            data: res.data,
            error: null,
            offline: res.source === "cache",
            settled: true,
          });
        }
      })
      .catch((e: unknown) => {
        if (!live) return;
        const err = e instanceof ApiError ? e : new ApiError("offline", 0);
        setSnap((s) =>
          s.data && s.dataKey === resource && err.code === "offline"
            ? { ...s, key, offline: true, settled: true }
            : {
                key,
                dataKey: null,
                data: null,
                error: err,
                offline: err.code === "offline",
                settled: true,
              },
        );
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [path, key, resource, optsKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const mine = resource !== null && snap.dataKey === resource && snap.data !== null;
  const current = snap.key === key;
  const status: ResourceState<T>["status"] = mine
    ? "ready"
    : current && snap.settled && snap.error
      ? "error"
      : "loading";
  return {
    data: mine ? snap.data : null,
    status,
    error: current ? snap.error : null,
    offline: current && snap.offline,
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
