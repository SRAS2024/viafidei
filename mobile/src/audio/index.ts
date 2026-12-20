/**
 * The app's one pray-along player, its state for the screens, and where its playlists
 * come from (the API, saved copies, downloaded clips).
 */
import * as Network from "expo-network";
import { create } from "zustand";

import { setPrayerSounding } from "@/a11y/prayerQuiet";
import { getApiClient } from "@/api";
import { PAGE_WAITS_MS } from "@/api/again";
import { asDownloaded, audioReady } from "@/offline/asDownloaded";
import { localClipFor } from "@/offline/clips";
import { offlineNow } from "@/offline/network";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { watchPrayAlong } from "@/streak/record";
import { prayerChosen, withChosen } from "./chosen";
import {
  PrayAlongEngine,
  audioBeingMade,
  playlistProblem,
  type Playlist,
  type PlayerState,
  type PrayAlongTarget,
  type Snapshot,
} from "./engine";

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

/** Pure and tested: every clip of the website's playlist is made (none missing, none being made). */
export function allReady(p: Playlist): boolean {
  const clips = p.items.filter((i) => i.type === "clip");
  return clips.length > 0 && p.missing === 0 && clips.every((c) => c.ready && !c.missing);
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
  otherVoice: false,
  busy: false,
  chosen: null,
  note: null,
}));

let engine: PrayAlongEngine | null = null;

// Round 8, lane quiet: whether a prayer is said aloud now (preparing, praying, waiting within it;
// not paused), for what the app would say by itself meanwhile (src/a11y/prayerQuiet.ts).
const SOUNDING: ReadonlySet<PlayerState> = new Set(["preparing", "playing", "waiting"]);
usePlayer.subscribe((s) => setPrayerSounding(SOUNDING.has(s.state)));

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
        const client = getApiClient();
        const query = prayAlongQuery(target, useSettings.getState().voice);
        const { data, why } = await client.get<Playlist>("/pray-along", {
          query,
          keep: true,
          patienceMs: PAGE_WAITS_MS,
          signal,
        });
        // The website's own answer with every clip made: a download of this prayer whose audio
        // was being made finishes by itself now, quietly (src/offline/downloads.ts, 1.5 round 7).
        // A side job: whatever befalls it, the prayer goes on.
        if (!why && allReady(data)) {
          try {
            audioReady(client.cacheKey("/pray-along", { query }));
          } catch {
            // The download finishes another time (completeDownloads).
          }
        }
        return { playlist: data, why };
      },
      localClip: localClipFor,
      // Also as the app has followed the network since launch (src/offline/network.ts): this
      // player's own watch starts with its first press and hears the phone only after it, so the
      // first press of a run with the phone offline was asked online (1.5 round 7 repair).
      isOffline: () => offline || offlineNow(),
      // Downloaded, and its audio not on the phone in any copy it could be prayed from (this voice
      // or the other, as asked or in the reader's own language): it was being made when the prayer
      // was downloaded, and comes by itself once it is ready (1.5 round 7, iPhone F3). A line that
      // cannot be said is not being made, and comes by no waiting (audioBeingMade).
      audioToFollow: (target) => {
        const client = getApiClient();
        const voice = useSettings.getState().voice;
        const copies = [target, ...(target.chosen ? [withChosen(target, undefined)] : [])]
          .flatMap((t) => [voice, otherVoiceOf(voice)].map((v) => prayAlongQuery(t, v)))
          .map((query) => asDownloaded(client.cacheKey("/pray-along", { query })))
          .filter((p): p is Playlist => p !== null);
        return (
          copies.length > 0 &&
          copies.every((p) => playlistProblem(p, localClipFor, true) !== null) &&
          copies.some((p) => audioBeingMade(p, localClipFor))
        );
      },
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
