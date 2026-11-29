import { useCallback, useEffect, useState } from "react";

import { useLocale } from "@/i18n";
import { ApiError } from "./errors";
import { getApiClient } from "./index";
import type { GetOptions } from "./client";

export type ResourceState<T> = {
  data: T | null;
  /** loading: nothing to show yet; ready: data shown (maybe stale); error: nothing to show. */
  status: "loading" | "ready" | "error";
  error: ApiError | null;
  /** Shown from this phone's copy because the network failed. */
  offline: boolean;
  reload: () => void;
};

type Snapshot<T> = { key: string | null; data: T | null; error: ApiError | null; offline: boolean };

/**
 * Cache first, then the network: the saved copy draws at once, the fresh one replaces it
 * when it arrives. `path` null waits (e.g. no query yet). While a new request runs, the
 * previous answer stays on screen (no flash of empty content).
 */
export function useApiResource<T>(
  path: string | null,
  opts: Omit<GetOptions, "signal"> = {},
): ResourceState<T> {
  const locale = useLocale();
  const [nonce, setNonce] = useState(0);
  const optsKey = JSON.stringify(opts);
  const key = path ? `${path}|${optsKey}|${locale}|${nonce}` : null;
  const [snap, setSnap] = useState<Snapshot<T>>({
    key: null,
    data: null,
    error: null,
    offline: false,
  });

  useEffect(() => {
    if (!path || !key) return;
    const options = JSON.parse(optsKey) as Omit<GetOptions, "signal">;
    const controller = new AbortController();
    let live = true;
    const api = getApiClient();
    api
      .cached<T>(path, options)
      .then((hit) => {
        if (live && hit) {
          setSnap((s) =>
            s.key === key && s.data ? s : { key, data: hit, error: null, offline: false },
          );
        }
      })
      .catch(() => undefined);
    api
      .get<T>(path, { ...options, signal: controller.signal })
      .then((res) => {
        if (live) setSnap({ key, data: res.data, error: null, offline: res.source === "cache" });
      })
      .catch((e: unknown) => {
        if (!live) return;
        const err = e instanceof ApiError ? e : new ApiError("offline", 0);
        setSnap((s) =>
          s.data && err.code === "offline"
            ? { ...s, key, offline: true }
            : { key, data: null, error: err, offline: err.code === "offline" },
        );
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [path, key, optsKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const current = snap.key === key;
  const status: ResourceState<T>["status"] = snap.data
    ? "ready"
    : current && snap.error
      ? "error"
      : "loading";
  return {
    data: path ? snap.data : null,
    status,
    error: current ? snap.error : null,
    offline: current && snap.offline,
    reload,
  };
}
