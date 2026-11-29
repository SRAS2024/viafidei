/**
 * The app's one pray-along player, its state for the screens, and where its playlists
 * come from (the API, saved copies, downloaded clips).
 */
import * as Network from "expo-network";
import { create } from "zustand";

import { getApiClient } from "@/api";
import { localClipFor } from "@/offline/clips";
import { useSettings } from "@/store/settings";
import { PrayAlongEngine, type Playlist, type PrayAlongTarget, type Snapshot } from "./engine";

export * from "./engine";

/** Pure and tested: the playlist's query (rate leaves it out: it does not change the audio). */
export function prayAlongQuery(t: PrayAlongTarget, voice: "female" | "male") {
  return {
    kind: t.kind,
    slug: t.kind === "rosary" ? undefined : t.slug,
    day: t.day,
    set: t.set,
    chosen: t.chosen,
    voice,
  };
}

let offline = false;
let netWatch = false;
function watchNetwork() {
  if (netWatch) return;
  netWatch = true;
  try {
    Network.addNetworkStateListener((s) => {
      offline = s.isConnected === false || s.isInternetReachable === false;
    });
    void Network.getNetworkStateAsync()
      .then((s) => {
        offline = s.isConnected === false || s.isInternetReachable === false;
      })
      .catch(() => undefined);
  } catch {
    // Unknown: treated as online; a failed load says offline anyway.
  }
}

export const usePlayer = create<Snapshot>(() => ({
  key: null,
  title: "",
  state: "idle",
  error: null,
  index: 0,
  count: 0,
  rate: 1,
}));

let engine: PrayAlongEngine | null = null;

export function getPlayer(): PrayAlongEngine {
  if (!engine) {
    watchNetwork();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createExpoBackend } = require("./expoBackend") as typeof import("./expoBackend");
    engine = new PrayAlongEngine(createExpoBackend(), {
      async load(target) {
        const r = await getApiClient().get<Playlist>("/pray-along", {
          query: prayAlongQuery(target, useSettings.getState().voice),
          keep: true,
        });
        return { playlist: r.data, fromCache: r.source === "cache" };
      },
      localClip: localClipFor,
      isOffline: () => offline,
    });
    engine.subscribe((s) => usePlayer.setState(s));
  }
  return engine;
}
