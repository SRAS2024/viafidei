/**
 * The app's one pray-along player, its state for the screens, and where its playlists
 * come from (the API, saved copies, downloaded clips).
 */
import * as Network from "expo-network";
import { create } from "zustand";

import { getApiClient } from "@/api";
import { PAGE_WAITS_MS } from "@/api/again";
import { asDownloaded } from "@/offline/asDownloaded";
import { localClipFor } from "@/offline/clips";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { watchPrayAlong } from "@/streak/record";
import { prayerChosen } from "./chosen";
import { PrayAlongEngine, type Playlist, type PrayAlongTarget, type Snapshot } from "./engine";

export * from "./chosen";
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

export const otherVoiceOf = (v: "female" | "male"): "female" | "male" =>
  v === "female" ? "male" : "female";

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
  otherVoice: false,
  busy: false,
  chosen: null,
  note: null,
}));

let engine: PrayAlongEngine | null = null;

// Signed out (Log out, Delete account, the server ending the session): Pray along stops. The
// landing has no Now praying control, so nothing may go on praying over it.
useAccount.subscribe((s, prev) => {
  if (prev.user && !s.user) engine?.stop();
});

// The reader's prayer language changed (the Latin and Greek chips on any prayer, Profile settings,
// the account from another device): the prayer under way goes on in it (engine.follow), as the
// website's does, wherever the reader is by then; the next one is asked in it (usePrayAlong).
useSettings.subscribe((s, prev) => {
  if (s.prayerLanguage !== prev.prayerLanguage) {
    engine?.follow(prayerChosen(s.prayerLanguage) ?? null);
  }
});

export function getPlayer(): PrayAlongEngine {
  if (!engine) {
    watchNetwork();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createExpoBackend } = require("./expoBackend") as typeof import("./expoBackend");
    engine = new PrayAlongEngine(createExpoBackend(), {
      async load(target, signal) {
        const { data, why } = await getApiClient().get<Playlist>("/pray-along", {
          query: prayAlongQuery(target, useSettings.getState().voice),
          keep: true,
          patienceMs: PAGE_WAITS_MS,
          signal,
        });
        return { playlist: data, why };
      },
      localClip: localClipFor,
      isOffline: () => offline,
      // Downloaded before the voice was changed: the saved copy in the other voice, as it was
      // downloaded first, as `saved` reads it (a website's answer kept since under the same key
      // would hide it: round 5, probe PD1n).
      otherVoice: (target) => {
        const client = getApiClient();
        const opts = { query: prayAlongQuery(target, otherVoiceOf(useSettings.getState().voice)) };
        const downloaded = asDownloaded(client.cacheKey("/pray-along", opts));
        return downloaded
          ? Promise.resolve(downloaded)
          : client.cached<Playlist>("/pray-along", opts);
      },
      // The saved copy in this voice: the prayer as it was downloaded (prayed when the website does
      // not answer, or answers that its clips are being made, engine.ts; a change of its language
      // too), and in the reader's own language, downloaded before Latin or Greek was chosen. As it
      // was downloaded first: the website's answers are kept in the cache under the same key, and
      // one that says its clips are being made would hide it there (asDownloaded.ts).
      saved: (target) => {
        const client = getApiClient();
        const opts = { query: prayAlongQuery(target, useSettings.getState().voice) };
        const downloaded = asDownloaded(client.cacheKey("/pray-along", opts));
        return downloaded
          ? Promise.resolve(downloaded)
          : client.cached<Playlist>("/pray-along", opts);
      },
    });
    engine.subscribe((s) => usePlayer.setState(s));
    // 1.4: a prayer prayed to its end counts for the prayer streak, also with the phone locked.
    engine.subscribe(watchPrayAlong());
  }
  return engine;
}
