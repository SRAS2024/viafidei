/**
 * 1.5 round 7, lane engine (the final iPhone checks of b835728c, F2): with the app's own source
 * (src/audio/index.ts, src/offline/downloads.ts, the real client and its cache), the Latin site's
 * reader prays the Rosary guide in Latin from its download, chooses Greek, then Latin again while
 * the website makes its Latin. The website's answer to Latin comes as the device had it: a 304 to
 * the client's If-None-Match, so the client gives the "being made" answer it kept at the press.
 * Choosing Greek downloaded the guide again with Greek, which forgot its Latin playlist (its clips
 * stay on the phone: on the Latin site they are the reader's own download's), and choosing Latin
 * downloads it again with Latin only a moment later. The device said "Latin is being prepared"
 * and went on in Latin some 17 s later; the Latin download is on the phone all along.
 */
import { act, waitFor } from "@testing-library/react-native";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";

import { internet } from "./support/network";

const CLIP = "https://etviafidei.com/api/pray-along/clip";
type Item = { type: "clip"; url: string; ready: boolean; part: number };
const lines = (lang: string, v: string | null, ready = true): Item[] =>
  [1, 2, 3, 4].map((n) => ({
    type: "clip",
    url: `${CLIP}/${lang}-${n}${v ? `?v=${v}` : ""}`,
    ready,
    part: n,
  }));
const playlist = (lang: string, items: Item[]) => ({
  title: "How to Pray the Holy Rosary",
  album: null,
  lang,
  voice: "female",
  rate: 1,
  total: items.length,
  ready: items.filter((i) => i.ready).length,
  missing: 0,
  items,
});
/** On the Latin site the guide answers the reader in Latin, with or without `chosen`. */
const LATIN = playlist("la", lines("la", "1"));
const GREEK = playlist("el", lines("el", "1"));
/** The website's answer while it makes the Latin anew (the proxy's preparing act). */
const BEING_MADE = playlist("la", lines("la", null, false));
const TARGET = { kind: "guide" as const, slug: "how-to-pray-the-rosary", set: "joyful" };
const ROSARY = {
  type: "guide",
  slug: "how-to-pray-the-rosary",
  title: "How to Pray the Holy Rosary",
};
const audioOf = (p: typeof LATIN) => ({
  audio: [{ target: TARGET, playlist: p }],
  clips: p.items.map((i) => ({ url: i.url, ready: i.ready })),
});

const net = {
  offline: false,
  /** The Latin bundle (/offline with chosen=la) is answered only once this opens. */
  latinGate: null as Promise<void> | null,
  /** Pray along's questions about the Latin, as the website answered them. */
  latinAsked: [] as { ifNoneMatch: string | null; status: number }[],
};
const ETAG = '"being-made-la"';
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "la",
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url, init) => {
    if (net.offline) throw new Error("offline");
    const u = new URL(url);
    const chosen = u.searchParams.get("chosen");
    if (u.pathname.endsWith("/offline")) {
      if (chosen === "la") await net.latinGate;
      const item = { id: "g1", type: "guide", slug: ROSARY.slug, title: ROSARY.title, body: {} };
      const own = { item, prayers: [], ...audioOf(LATIN), voice: "female" };
      const also = chosen === "el" ? audioOf(GREEK) : chosen === "la" ? audioOf(LATIN) : {};
      return new Response(JSON.stringify({ ...own, ...also }), { status: 200 });
    }
    if (u.pathname.endsWith("/pray-along")) {
      if (chosen === "el") return new Response(JSON.stringify(GREEK), { status: 200 });
      if (chosen === "la") {
        const ifNoneMatch = new Headers(init?.headers).get("If-None-Match");
        const status = ifNoneMatch === ETAG ? 304 : 200;
        net.latinAsked.push({ ifNoneMatch, status });
        if (status === 304) return new Response(null, { status: 304, headers: { ETag: ETAG } });
        return new Response(JSON.stringify(BEING_MADE), { status: 200, headers: { ETag: ETAG } });
      }
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

/** The native player: what it is given to play, and its updates (a clip's end). */
const audio = {
  uris: [] as string[],
  update: null as ((s: Record<string, unknown>) => void) | null,
};
jest.mock("expo-audio", () => ({
  createAudioPlayer: () => {
    const player = {
      isLoaded: true,
      currentStatus: { isLoaded: true, isBuffering: false, playing: true },
      loop: false,
      addListener: (_: string, run: (s: Record<string, unknown>) => void) => {
        audio.update = run;
        return { remove: () => undefined };
      },
      replace: (source: { uri?: string } | number) => {
        if (typeof source === "object" && source.uri) audio.uris.push(source.uri);
      },
      play: () => undefined,
      pause: () => undefined,
      seekTo: async () => undefined,
      setPlaybackRate: () => undefined,
      setActiveForLockScreen: () => undefined,
      updateLockScreenMetadata: () => undefined,
      clearLockScreenControls: () => undefined,
      remove: () => undefined,
    };
    return player;
  },
  setAudioModeAsync: async () => undefined,
}));

// eslint-disable-next-line import/first
import {
  downloadItem,
  followPrayerLanguage,
  removeDownload,
  useDownloads,
} from "@/offline/downloads";
// eslint-disable-next-line import/first
import { getPlayer } from "@/audio";
// eslint-disable-next-line import/first
import { localClipFor } from "@/offline/clips";
// eslint-disable-next-line import/first
import { useSettings } from "@/store/settings";

/** The clip being played ends (the player's update). */
const clipEnds = () =>
  act(async () => {
    audio.update?.({ isLoaded: true, didJustFinish: true, playing: false, currentTime: 1 });
    await new Promise((r) => setTimeout(r, 0));
  });
/** What the player plays for a line: its file on the phone, else its address. */
const played = (url: string) => localClipFor(url) ?? url;
/** The phone goes offline: nothing is answered, and the system says so. */
async function goOffline() {
  net.offline = true;
  await internet(false);
}
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe("round 7, F2: Greek, then Latin again while the website makes it", () => {
  let open: () => void = () => undefined;
  beforeEach(() => {
    net.latinAsked = [];
    net.latinGate = null;
    net.offline = false;
    audio.uris = [];
  });
  afterEach(async () => {
    open();
    getPlayer().stop();
    net.offline = false;
    await internet(true);
    useSettings.setState({ prayerLanguage: null });
    await flush();
    for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
  });

  it("the Latin site's reader: Latin from the next line, with no note, on the client's 304", async () => {
    followPrayerLanguage();
    useSettings.setState({ prayerLanguage: "la" });
    await downloadItem(ROSARY);
    const player = getPlayer();
    // The press while the website makes the Latin: the download, at once (round 4's B, V1).
    void player.start({ ...TARGET, chosen: "la" }, ROSARY.title, 1);
    await waitFor(() => expect(player.state).toMatchObject({ state: "playing", note: null }));
    expect(net.latinAsked).toEqual([{ ifNoneMatch: null, status: 200 }]);
    expect(audio.uris.at(-1)).toBe(played(LATIN.items[0]!.url));
    // Greek: the website has it; the guide is downloaded again with Greek (its Latin forgotten).
    useSettings.setState({ prayerLanguage: "el" });
    await waitFor(() => expect(useDownloads.getState().items[0]).toMatchObject({ chosen: "el" }));
    await flush();
    await clipEnds();
    expect(audio.uris.at(-1)).toBe(played(GREEK.items[1]!.url));
    // Latin again, its download held back a moment as on the device.
    net.latinGate = new Promise((r) => (open = r));
    useSettings.setState({ prayerLanguage: "la" });
    await waitFor(() => expect(net.latinAsked).toHaveLength(2));
    await flush();
    // The question went out as the device's did, and came back 304: the kept "being made" answer.
    expect(net.latinAsked[1]).toEqual({ ifNoneMatch: ETAG, status: 304 });
    // Nothing is said: no "Latin is being prepared"; the Latin is on the phone.
    expect(player.state.note).toBeNull();
    await clipEnds();
    expect(audio.uris.at(-1)).toBe(played(LATIN.items[2]!.url));
    expect(player.state).toMatchObject({ state: "playing", chosen: "la", note: null });
    expect(net.latinAsked).toHaveLength(2);
  });

  it("offline, Latin chosen again before its download came back: the Latin at once, with no note", async () => {
    followPrayerLanguage();
    useSettings.setState({ prayerLanguage: "la" });
    await downloadItem(ROSARY);
    const player = getPlayer();
    // Prayed once while the website made the Latin: the client keeps that answer for the Latin.
    void player.start({ ...TARGET, chosen: "la" }, ROSARY.title, 1);
    await waitFor(() => expect(player.state).toMatchObject({ state: "playing", note: null }));
    player.stop();
    useSettings.setState({ prayerLanguage: "el" });
    await waitFor(() => expect(useDownloads.getState().items[0]).toMatchObject({ chosen: "el" }));
    net.latinGate = new Promise((r) => (open = r));
    useSettings.setState({ prayerLanguage: "la" });
    await flush();
    await goOffline();
    void player.start({ ...TARGET, chosen: "la" }, ROSARY.title, 1);
    await waitFor(() => expect(player.state.state).toBe("playing"));
    // Not "You're offline, and this prayer's Latin audio is not downloaded": it is the Latin.
    expect(player.state).toMatchObject({ chosen: "la", note: null, otherVoice: false });
    expect(audio.uris.at(-1)).toBe(played(LATIN.items[0]!.url));
  });

  // Guard (passes on b835728c too): the 304 itself was never the fault. With the Latin download
  // still known (Greek chosen for this prayer only: nothing is downloaded again), the kept "being
  // made" answer of a 304 already went on in the Latin download from the next line.
  it("guard: the 304 with the Latin download still known goes on in it, with no note", async () => {
    useSettings.setState({ prayerLanguage: "la" });
    await downloadItem(ROSARY);
    useSettings.setState({ prayerLanguage: null });
    await flush();
    const player = getPlayer();
    void player.start({ ...TARGET, chosen: "la" }, ROSARY.title, 1);
    await waitFor(() => expect(player.state).toMatchObject({ state: "playing", note: null }));
    player.follow("el");
    await flush();
    await clipEnds();
    expect(audio.uris.at(-1)).toBe(played(GREEK.items[1]!.url));
    player.follow("la");
    await waitFor(() => expect(net.latinAsked).toHaveLength(2));
    await flush();
    expect(net.latinAsked[1]).toEqual({ ifNoneMatch: ETAG, status: 304 });
    expect(player.state.note).toBeNull();
    await clipEnds();
    expect(audio.uris.at(-1)).toBe(played(LATIN.items[2]!.url));
  });
});
