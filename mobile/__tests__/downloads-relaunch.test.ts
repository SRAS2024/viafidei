/**
 * 1.5, round 5 (the round-4 verifier on 9c617940, probes PD1n, PD2 and PD3): Pray along with the
 * app's own source (src/audio/index.ts, src/offline/downloads.ts, the client) finds the prayer as
 * it was downloaded after a relaunch, in the other voice, and after a refresh that was not
 * complete. The file mock here also writes and reads a download's bundle, so a relaunch
 * (restoreDownloads) reads back what the download wrote.
 */
import { waitFor } from "@testing-library/react-native";
import { File } from "expo-file-system";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";

import { internet } from "./support/network";

const CLIP = "https://etviafidei.com/api/pray-along/clip/m?v=1";
const NEWER = "https://etviafidei.com/api/pray-along/clip/m?v=2";
const net = {
  offline: false,
  /** The website's answer to Pray along's question (/pray-along), when it gives one. */
  prayAlong: null as unknown,
};
const memorare = (url: string, ready = true) => ({
  title: "Memorare",
  album: null,
  lang: "en",
  voice: "female",
  rate: 1,
  total: 1,
  ready: ready ? 1 : 0,
  missing: 0,
  items: [{ type: "clip", url, ready }],
});
const bundle = {
  item: { id: "p1", type: "prayer", slug: "memorare", title: "Memorare", url: "", body: {} },
  prayers: [],
  audio: [{ target: { kind: "prayer", slug: "memorare" }, playlist: memorare(CLIP) }],
  clips: [{ url: CLIP, ready: true }],
};
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "en",
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (net.offline) throw new Error("offline");
    if (url.includes("/offline")) return new Response(JSON.stringify(bundle), { status: 200 });
    if (url.includes("/pray-along?") && net.prayAlong) {
      return new Response(JSON.stringify(net.prayAlong), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
// Round 4: the prayer is said to be offline only while the phone is (src/audio/index.ts reads the
// system's word on it); no answer while it is online is no answer, not offline.
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("expo-file-system", () => {
  const g = global as { __vfFiles?: Set<string>; __vfContents?: Map<string, string> };
  const contents = (g.__vfContents ??= new Map<string, string>());
  class Entry {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = parts
        .map((p) => (typeof p === "string" ? p : (p as { uri: string }).uri))
        .join("/");
    }
    get exists() {
      return g.__vfFiles?.has(this.uri) ?? false;
    }
    create() {}
    delete() {
      g.__vfFiles?.delete(this.uri);
      contents.delete(this.uri);
    }
    move(to: { uri: string }) {
      g.__vfFiles?.delete(this.uri);
      g.__vfFiles?.add(to.uri);
    }
    get size() {
      return 1000;
    }
  }
  class File extends Entry {
    static async downloadFileAsync(_url: string, to: { uri: string }) {
      (g.__vfFiles ??= new Set()).add(to.uri);
      return to;
    }
    write(text: string) {
      (g.__vfFiles ??= new Set()).add(this.uri);
      contents.set(this.uri, text);
    }
    async text() {
      return contents.get(this.uri) ?? "";
    }
  }
  return { File, Directory: Entry, Paths: { document: { uri: "file:///doc" } } };
});

// eslint-disable-next-line import/first
import { downloadItem, removeDownload, restoreDownloads, useDownloads } from "@/offline/downloads";
// eslint-disable-next-line import/first
import { getPlayer, prayAlongQuery } from "@/audio";
// eslint-disable-next-line import/first
import { asDownloaded, forgetDownloaded } from "@/offline/asDownloaded";
// eslint-disable-next-line import/first
import { useSettings } from "@/store/settings";

type Downloader = (url: string, to: { uri: string }, o?: unknown) => Promise<unknown>;
const fs = File as unknown as { downloadFileAsync: Downloader };

const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
const TARGET = { kind: "prayer" as const, slug: "memorare" };
const OWN = { query: prayAlongQuery(TARGET, "female") };
/** The website's answer while it makes the clips of a newer text: none ready, none on the phone. */
const BEING_MADE = memorare(NEWER, false);

/** The phone goes offline: no request is answered, and the system says so. */
async function goOffline() {
  net.offline = true;
  await internet(false);
}

/** Presses Pray along and waits until it plays or fails. */
async function press() {
  const player = getPlayer();
  void player.start(TARGET, "Memorare", 1);
  await new Promise((r) => setTimeout(r, 20));
  await waitFor(() => expect(["playing", "error"]).toContain(player.state.state));
  return player.state;
}

describe("Pray along finds the prayer as it was downloaded, round 5 (1.5)", () => {
  afterEach(async () => {
    getPlayer().stop();
    net.offline = false;
    await internet(true);
    net.prayAlong = null;
    useSettings.getState().setVoice("female");
    for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
  });

  it("PD1n: offline in the other voice, after the website said a newer text was being made in the voice it was downloaded in: prayed in that voice", async () => {
    await downloadItem(MEMORARE);
    net.prayAlong = BEING_MADE;
    expect(await press()).toMatchObject({ state: "playing", otherVoice: false });
    getPlayer().stop();
    // That answer is kept in the cache under the download's key (the female voice's).
    expect(await mockClient.cached("/pray-along", OWN)).toEqual(BEING_MADE);
    useSettings.getState().setVoice("male");
    await goOffline();
    expect(await press()).toMatchObject({ state: "playing", otherVoice: true, error: null });
  });

  it("PD2: after a relaunch the download is known again (the index is filled at launch): the website saying a newer text is being made, then offline, it is prayed both times", async () => {
    await downloadItem(MEMORARE);
    const own = mockClient.cacheKey("/pray-along", OWN);
    // A new run: nothing is in the index until the downloads are restored.
    forgetDownloaded("prayer:memorare");
    expect(asDownloaded(own)).toBeNull();
    await restoreDownloads();
    expect(asDownloaded(own)).toEqual(memorare(CLIP));
    net.prayAlong = BEING_MADE;
    expect(await press()).toMatchObject({ state: "playing", count: 1, error: null });
    getPlayer().stop();
    await goOffline();
    expect(await press()).toMatchObject({ state: "playing", count: 1, error: null });
  });

  it("PD3: downloaded again when the website has a newer text, the newer clip lost on the way: the prayer as it was stays known and is prayed offline", async () => {
    await downloadItem(MEMORARE);
    const was = { audio: bundle.audio, clips: bundle.clips };
    bundle.audio = [{ ...was.audio[0]!, playlist: memorare(NEWER) }];
    bundle.clips = [{ url: NEWER, ready: true }];
    const real = fs.downloadFileAsync;
    fs.downloadFileAsync = async (u, to, o) => {
      if (u === NEWER) throw new Error("network lost");
      return real(u, to, o);
    };
    try {
      // Every clip of the newer text is made on the website, but not on the phone: not whole.
      expect(await downloadItem(MEMORARE)).toMatchObject({ complete: false });
    } finally {
      fs.downloadFileAsync = real;
      bundle.audio = was.audio;
      bundle.clips = was.clips;
    }
    const own = mockClient.cacheKey("/pray-along", OWN);
    expect(asDownloaded(own)).toEqual(memorare(CLIP));
    await goOffline();
    expect(await press()).toMatchObject({ state: "playing", error: null });
  });
});
