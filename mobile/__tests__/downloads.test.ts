import { waitFor } from "@testing-library/react-native";
import { Directory, File } from "expo-file-system";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";
import { translatorFor } from "@/i18n";
import { sizeLabel } from "@/mycontent/cards";

const net = {
  offline: false,
  busy: false,
  atOnce: 0,
  mostAtOnce: 0,
  /** The bundles asked for, as asked. */
  asked: [] as string[],
  /** The website cannot give the prayers in Latin or Greek. */
  chosenFails: false,
  /** Called as each bundle is asked for, while it is under way. */
  onAsk: null as ((url: string) => void) | null,
  /**
   * The website's own address for an item asked for under another (as it answers
   * /items/prayer/Hail-Mary. with hail-mary): asked slug → its slug.
   */
  moved: {} as Record<string, string>,
  /** An item's bundles are answered only once its gate opens (asked slug → gate). */
  gate: {} as Record<string, Promise<void>>,
  /** The website's answer to Pray along's question (/pray-along), when it gives one. */
  prayAlong: null as unknown,
};
const bundle = {
  item: { id: "p1", type: "prayer", slug: "memorare", title: "Memorare", url: "", body: {} },
  prayers: [],
  audio: [
    {
      target: { kind: "prayer", slug: "memorare" },
      playlist: {
        title: "Memorare",
        album: null,
        lang: "en",
        voice: "female",
        rate: 1,
        total: 1,
        ready: 1,
        missing: 0,
        items: [
          { type: "clip", url: "https://etviafidei.com/api/pray-along/clip/m?v=1", ready: true },
        ],
      },
    },
  ],
  clips: [{ url: "https://etviafidei.com/api/pray-along/clip/m?v=1", ready: true }],
};
/** The same prayer in Latin (/offline with chosen=la): its own clips, its target without it. */
const LATIN_CLIP = "https://etviafidei.com/api/pray-along/clip/m-la?v=1";
const inLatin = {
  audio: [
    {
      target: { kind: "prayer", slug: "memorare" },
      playlist: {
        ...bundle.audio[0]!.playlist,
        lang: "la",
        items: [{ type: "clip", url: LATIN_CLIP, ready: true }],
      },
    },
  ],
  clips: [
    { url: LATIN_CLIP, ready: true },
    // A line said alike in both (a name): downloaded once.
    { url: "https://etviafidei.com/api/pray-along/clip/m?v=1", ready: true },
  ],
};
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "en",
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (net.offline) throw new Error("offline");
    if (net.busy) return new Response("{}", { status: 429, headers: { "Retry-After": "600" } });
    if (url.includes("/offline")) {
      net.mostAtOnce = Math.max(net.mostAtOnce, ++net.atOnce);
      net.onAsk?.(url);
      const asked = url.split("/").at(-2)!;
      await new Promise((r) => setTimeout(r, 1));
      await net.gate[asked];
      net.atOnce--;
      net.asked.push(url);
      const slug = net.moved[asked] ?? asked;
      const item = { ...bundle.item, slug, title: slug === "memorare" ? "Memorare" : slug };
      const chosen = new URL(url).searchParams.get("chosen");
      if (chosen) {
        if (net.chosenFails) return new Response("{}", { status: 500 });
        return new Response(JSON.stringify({ ...bundle, item, ...inLatin }), { status: 200 });
      }
      return new Response(JSON.stringify({ ...bundle, item }), { status: 200 });
    }
    if (url.includes("/pray-along?") && net.prayAlong) {
      return new Response(JSON.stringify(net.prayAlong), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));

// eslint-disable-next-line import/first
import {
  downloadFailure,
  downloadItem,
  downloadTitle,
  followPrayerLanguage,
  followVoice,
  removeDownload,
  restoreDownloads,
  useDownloads,
} from "@/offline/downloads";
// eslint-disable-next-line import/first
import { getPlayer, prayAlongQuery } from "@/audio";
// eslint-disable-next-line import/first
import { asDownloaded } from "@/offline/asDownloaded";
// eslint-disable-next-line import/first
import { useSettings } from "@/store/settings";
// eslint-disable-next-line import/first
import { deleteClip, downloadClip, localClipFor } from "@/offline/clips";

/** The files on the phone (the expo-file-system mock's). */
const files = () => ((globalThis as { __vfFiles?: Set<string> }).__vfFiles ??= new Set<string>());
type Downloader = (url: string, to: { uri: string }, o?: unknown) => Promise<unknown>;
const fs = File as unknown as { downloadFileAsync: Downloader };

describe("downloads for offline", () => {
  it("airplane mode opens the page and its playlist, and plays the clip from the phone", async () => {
    const d = await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
    expect(d).toMatchObject({ complete: true, clips: [bundle.clips[0]!.url] });
    expect(useDownloads.getState().items).toHaveLength(1);
    net.offline = true;
    const page = await mockClient.get("/items/prayer/memorare", { keep: true });
    expect(page.source).toBe("cache");
    expect((page.data as { title: string }).title).toBe("Memorare");
    const pl = await mockClient.get("/pray-along", {
      query: {
        kind: "prayer",
        slug: "memorare",
        day: undefined,
        set: undefined,
        chosen: undefined,
        voice: "female",
      },
      keep: true,
    });
    expect(pl.source).toBe("cache");
    expect(localClipFor(bundle.clips[0]!.url)).toMatch(/^file:/);
    removeDownload("prayer", "memorare");
    expect(useDownloads.getState().items).toHaveLength(0);
    expect(localClipFor(bundle.clips[0]!.url)).toBeNull();
  });

  it("a change of voice downloads again in the new voice; old clips go once it is complete", async () => {
    net.offline = false;
    const female = "https://etviafidei.com/api/pray-along/clip/m?v=1";
    const male = "https://etviafidei.com/api/pray-along/clip/m-male?v=1";
    await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
    expect(localClipFor(female)).toMatch(/^file:/);
    bundle.clips = [{ url: male, ready: true }];
    followVoice();
    useSettings.getState().setVoice("male");
    await waitFor(() => expect(useDownloads.getState().items[0]!.voice).toBe("male"));
    const d = useDownloads.getState().items[0]!;
    expect(d).toMatchObject({ voice: "male", clips: [male], complete: true });
    expect(localClipFor(male)).toMatch(/^file:/);
    expect(localClipFor(female)).toBeNull();
    removeDownload("prayer", "memorare");
    useSettings.getState().setVoice("female");
    bundle.clips = [{ url: female, ready: true }];
  });

  it("many are looked at again one after another, and one removed meanwhile stays removed", async () => {
    net.offline = false;
    const slugs = Array.from({ length: 12 }, (_, i) => `prayer-${i}`);
    for (const slug of slugs) await downloadItem({ type: "prayer", slug, title: slug });
    const long = "2026-01-01T00:00:00.000Z";
    useDownloads.setState((s) => ({ items: s.items.map((d) => ({ ...d, savedAt: long })) }));
    net.mostAtOnce = 0;
    const done = restoreDownloads();
    removeDownload("prayer", "prayer-0");
    await done;
    expect(net.mostAtOnce).toBe(1);
    const items = useDownloads.getState().items;
    expect(items.map((d) => d.slug).sort()).toEqual(slugs.slice(1).sort());
    expect(items.every((d) => d.savedAt > long)).toBe(true);
    for (const slug of slugs) removeDownload("prayer", slug);
  });

  it("keeps each download's title in the language it came in; the list says the reader's", async () => {
    net.offline = false;
    const d = await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
    expect(d.titles).toEqual({ en: "Memorare" });
    const both = { title: "Memorare", titles: { en: "Memorare", es: "Acordaos" } };
    expect(downloadTitle(both, "es")).toBe("Acordaos");
    expect(downloadTitle(both, "en")).toBe("Memorare");
    // No title known in that language yet: the one it came with.
    expect(downloadTitle({ title: "Memorare", titles: { es: "Acordaos" } }, "de")).toBe("Memorare");
    expect(downloadTitle({ title: "Memorare" }, "es")).toBe("Memorare");
    removeDownload("prayer", "memorare");
  });

  it.each<[string, "offline" | "busy", boolean, string]>([
    [
      "without internet",
      "offline",
      true,
      "Memorare could not be downloaded. Check your connection and try again.",
    ],
    // Round 4, round 2: no answer while the phone is online: never "Check your connection".
    [
      "without an answer, the phone online",
      "offline",
      false,
      "Memorare could not be downloaded from Via Fidei right now. Please try again in a little while.",
    ],
    [
      "when too many ask at once",
      "busy",
      false,
      "Too many requests. Please wait a moment and try again.",
    ],
  ])("Update %s: it says so, and what was downloaded stays as it is", async (...row) => {
    const [, why, phoneOffline, words] = row;
    net.offline = net.busy = false;
    const was = await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
    net[why] = true;
    const t = translatorFor("en");
    const failed = await downloadItem(was).then(
      () => "up to date",
      (e: unknown) => downloadFailure(t, was.title, e, phoneOffline),
    );
    expect(failed).toBe(words);
    expect(useDownloads.getState()).toMatchObject({ items: [was], busy: [] });
    expect(localClipFor(bundle.clips[0]!.url)).toMatch(/^file:/);
    net.offline = net.busy = false;
    removeDownload("prayer", "memorare");
  });

  describe("in the reader's Latin or Greek (1.5)", () => {
    const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
    const chosenAsked = () => net.asked.filter((u) => u.includes("chosen=")).length;
    beforeEach(() => {
      net.offline = net.busy = net.chosenFails = false;
      net.asked = [];
    });
    afterEach(() => {
      removeDownload("prayer", "memorare");
      useSettings.setState({ prayerLanguage: null });
    });

    it("its prayers come in Latin too, beside the reader's own, and play offline", async () => {
      useSettings.setState({ prayerLanguage: "la" });
      const d = await downloadItem(MEMORARE);
      expect(net.asked.map((u) => new URL(u).searchParams.get("chosen"))).toEqual([null, "la"]);
      expect(net.asked.every((u) => new URL(u).searchParams.get("voice") === "female")).toBe(true);
      // Each clip once, though both languages list the one they share.
      expect(d).toMatchObject({ chosen: "la", complete: true });
      expect([...d.clips].sort()).toEqual([bundle.clips[0]!.url, LATIN_CLIP].sort());
      expect(localClipFor(LATIN_CLIP)).toMatch(/^file:/);
      net.offline = true;
      const target = { kind: "prayer" as const, slug: "memorare" };
      const latin = await mockClient.get<{ lang: string }>("/pray-along", {
        query: prayAlongQuery({ ...target, chosen: "la" }, "female"),
        keep: true,
      });
      expect([latin.source, latin.data.lang]).toEqual(["cache", "la"]);
      const own = await mockClient.get<{ lang: string }>("/pray-along", {
        query: prayAlongQuery(target, "female"),
        keep: true,
      });
      expect([own.source, own.data.lang]).toEqual(["cache", "en"]);
    });

    it("the reader's own language asks nothing more", async () => {
      for (const language of [null, "es"] as const) {
        useSettings.setState({ prayerLanguage: language });
        const d = await downloadItem(MEMORARE);
        expect(d.chosen).toBeUndefined();
        expect(d.complete).toBe(true);
      }
      expect(chosenAsked()).toBe(0);
    });

    it("Latin that could not be had: not complete, and finished at the next launch", async () => {
      useSettings.setState({ prayerLanguage: "la" });
      net.chosenFails = true;
      const d = await downloadItem(MEMORARE);
      expect(d).toMatchObject({ complete: false, clips: [bundle.clips[0]!.url] });
      expect(d.chosen).toBeUndefined();
      net.chosenFails = false;
      await restoreDownloads();
      expect(useDownloads.getState().items[0]).toMatchObject({ chosen: "la", complete: true });
    });

    it("choosing Latin downloads each item again with it; back to the reader's own asks nothing", async () => {
      await downloadItem(MEMORARE);
      followPrayerLanguage();
      useSettings.setState({ prayerLanguage: "la" });
      await waitFor(() => expect(useDownloads.getState().items[0]!.chosen).toBe("la"));
      expect(chosenAsked()).toBe(1);
      // Greek: again, in Greek.
      useSettings.setState({ prayerLanguage: "el" });
      await waitFor(() => expect(useDownloads.getState().items[0]!.chosen).toBe("el"));
      expect(net.asked.at(-1)).toContain("chosen=el");
      const asked = net.asked.length;
      useSettings.setState({ prayerLanguage: null });
      await new Promise((r) => setTimeout(r, 20));
      expect(net.asked).toHaveLength(asked);
    });
  });

  describe("one at a time (1.5 review, PA-2)", () => {
    const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
    const realDownload = fs.downloadFileAsync;
    beforeEach(() => {
      net.offline = net.busy = net.chosenFails = false;
      net.asked = [];
      net.mostAtOnce = 0;
    });
    afterEach(() => {
      net.onAsk = null;
      net.moved = {};
      net.gate = {};
      fs.downloadFileAsync = realDownload;
      useSettings.setState({ prayerLanguage: null });
      // Nothing is left for the next test, also when this one failed before removing its own.
      for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
    });

    it("the prayer language changed again while the downloads are looked at: one look at a time, and all end in the last", async () => {
      const slugs = Array.from({ length: 5 }, (_, i) => `prayer-${i}`);
      for (const slug of slugs) await downloadItem({ type: "prayer", slug, title: slug });
      net.asked = [];
      net.mostAtOnce = 0;
      followPrayerLanguage();
      // Greek chosen while the first item is being asked for in Latin.
      net.onAsk = (url) => {
        if (!url.includes("chosen=la")) return;
        net.onAsk = null;
        useSettings.setState({ prayerLanguage: "el" });
      };
      useSettings.setState({ prayerLanguage: "la" });
      await waitFor(() => {
        expect(useDownloads.getState().items.map((d) => d.chosen)).toEqual(slugs.map(() => "el"));
        expect(useDownloads.getState().busy).toEqual([]);
      });
      await new Promise((r) => setTimeout(r, 30));
      // Never two at once (the server would refuse the rest), and each asked for in Greek once.
      expect(net.mostAtOnce).toBe(1);
      const inGreek = net.asked.filter((u) => u.includes("chosen=el"));
      expect(inGreek.map((u) => new URL(u).pathname.split("/").at(-2)).sort()).toEqual(slugs);
      for (const slug of slugs) removeDownload("prayer", slug);
    });

    it("Update pressed, then Latin chosen while it runs: the item ends with its prayers in Latin too", async () => {
      await downloadItem(MEMORARE);
      net.asked = [];
      followPrayerLanguage();
      // Latin chosen while the press's download is asked for in the reader's own language.
      net.onAsk = (url) => {
        if (url.includes("chosen=")) return;
        net.onAsk = null;
        useSettings.setState({ prayerLanguage: "la" });
      };
      await downloadItem(MEMORARE);
      await waitFor(() =>
        expect(useDownloads.getState().items[0]).toMatchObject({ chosen: "la", complete: true }),
      );
      expect(net.mostAtOnce).toBe(1);
      removeDownload("prayer", "memorare");
    });

    // 1.5 polish: a first download (not saved yet) went on in the language of its press, and was
    // put right only at the next launch: the look at the downloads saw only the saved ones.
    it("a first download, Latin chosen while it runs: downloaded again with its prayers in Latin as soon as it ends", async () => {
      expect(useDownloads.getState().items).toEqual([]);
      followPrayerLanguage();
      net.onAsk = (url) => {
        if (url.includes("chosen=")) return;
        net.onAsk = null;
        useSettings.setState({ prayerLanguage: "la" });
      };
      const first = await downloadItem(MEMORARE);
      // The press's own download, in the language it began in.
      expect(first.chosen).toBeUndefined();
      await waitFor(() =>
        expect(useDownloads.getState().items[0]).toMatchObject({ chosen: "la", complete: true }),
      );
      // One after the other, never two at once; Latin asked for once.
      expect(net.mostAtOnce).toBe(1);
      expect(net.asked.filter((u) => u.includes("chosen=la"))).toHaveLength(1);
      expect(useDownloads.getState().items).toHaveLength(1);
      expect(localClipFor(LATIN_CLIP)).toMatch(/^file:/);
      removeDownload("prayer", "memorare");
    });

    it("a first download, the voice changed while it runs: downloaded again in the new voice as soon as it ends", async () => {
      expect(useDownloads.getState().items).toEqual([]);
      followVoice();
      net.onAsk = () => {
        net.onAsk = null;
        useSettings.getState().setVoice("male");
      };
      const first = await downloadItem(MEMORARE);
      expect(first.voice).toBe("female");
      await waitFor(() =>
        expect(useDownloads.getState().items[0]).toMatchObject({ voice: "male" }),
      );
      expect(net.mostAtOnce).toBe(1);
      expect(net.asked.filter((u) => u.includes("voice=male"))).toHaveLength(1);
      removeDownload("prayer", "memorare");
      useSettings.getState().setVoice("female");
    });

    /** The saved download whose slug is `slug`, if any. */
    const savedAs = (slug: string) => useDownloads.getState().items.find((d) => d.slug === slug);
    /** The slugs whose prayers were asked for in Latin, in order. */
    const latinAsked = () =>
      net.asked
        .filter((u) => u.includes("chosen=la"))
        .map((u) => new URL(u).pathname.split("/").at(-2));

    it("a first download the website saves under its own address, Latin chosen while it runs: found where it was saved, and downloaded again with Latin", async () => {
      expect(useDownloads.getState().items).toEqual([]);
      followPrayerLanguage();
      // An old address (a reminder's), which the website answers with its own.
      net.moved = { "Memorare.": "memorare" };
      net.onAsk = (url) => {
        if (url.includes("chosen=")) return;
        net.onAsk = null;
        useSettings.setState({ prayerLanguage: "la" });
      };
      const first = await downloadItem({ type: "prayer", slug: "Memorare.", title: "Memorare" });
      expect(first).toMatchObject({ slug: "memorare" });
      expect(first.chosen).toBeUndefined();
      await waitFor(() =>
        expect(savedAs("memorare")).toMatchObject({ chosen: "la", complete: true }),
      );
      expect(latinAsked()).toEqual(["memorare"]);
      expect(useDownloads.getState().items).toHaveLength(1);
      removeDownload("prayer", "memorare");
    });

    // 1.5 polish, round 2: a first download that ended before the look came to it was looked for
    // under the address it was asked for; saved under the website's own, it was not found, and kept
    // no Latin until the next launch.
    it("a first download under an address the website has moved, ended before its turn: downloaded again with Latin all the same", async () => {
      await downloadItem({ type: "prayer", slug: "angelus", title: "Angelus" });
      net.asked = [];
      followPrayerLanguage();
      net.moved = { "Memorare.": "memorare" };
      // The saved download is looked at first, and the website answers it only once the first
      // download has ended.
      let answerIt = () => undefined as void;
      net.gate = { angelus: new Promise<void>((r) => (answerIt = r)) };
      const first = downloadItem({ type: "prayer", slug: "Memorare.", title: "Memorare" });
      useSettings.setState({ prayerLanguage: "la" });
      const saved = await first;
      // Saved under the website's own address, in the language of its press.
      expect(saved).toMatchObject({ slug: "memorare" });
      expect(saved.chosen).toBeUndefined();
      answerIt();
      await waitFor(() => {
        expect(savedAs("angelus")).toMatchObject({ chosen: "la", complete: true });
        expect(savedAs("memorare")).toMatchObject({ chosen: "la", complete: true });
      });
      // Each in Latin once, the first download under the address it was saved at.
      expect(latinAsked()).toEqual(["angelus", "memorare"]);
      expect(useDownloads.getState().items).toHaveLength(2);
      removeDownload("prayer", "angelus");
      removeDownload("prayer", "memorare");
    });

    it("an item asked for again while it is downloaded is downloaded once", async () => {
      const [a, b] = await Promise.all([downloadItem(MEMORARE), downloadItem(MEMORARE)]);
      expect(b).toBe(a);
      expect(net.asked).toHaveLength(1);
      expect(net.mostAtOnce).toBe(1);
      // Asked for once it has ended: downloaded again.
      await downloadItem(MEMORARE);
      expect(net.asked).toHaveLength(2);
      removeDownload("prayer", "memorare");
    });

    it("a clip asked for twice at once is downloaded once, and neither loses its file", async () => {
      const url = "https://etviafidei.com/api/pray-along/clip/twice?v=1";
      const into: string[] = [];
      // As on the phone: the download writes into its file from the start, and fails when that
      // file is taken away under it; a file is never moved onto one that is there.
      fs.downloadFileAsync = async (_url, to) => {
        into.push(to.uri);
        files().add(to.uri);
        await new Promise((r) => setTimeout(r, 5));
        if (!files().has(to.uri)) throw new Error("its file was deleted under it");
        return to;
      };
      const move = jest.spyOn(File.prototype, "move").mockImplementation(async function (
        this: File,
        to: Directory | File,
      ) {
        if (files().has(to.uri)) throw new Error("a file is there already");
        files().delete(this.uri);
        files().add(to.uri);
      });
      try {
        await expect(Promise.all([downloadClip(url), downloadClip(url)])).resolves.toEqual([
          1000, 1000,
        ]);
        expect(into).toHaveLength(1);
        expect(localClipFor(url)).toMatch(/^file:/);
        expect([...files()].filter((f) => f.includes(".part"))).toEqual([]);
      } finally {
        move.mockRestore();
        deleteClip(url);
      }
    });

    it("a clip that could not be downloaded leaves nothing half-written behind", async () => {
      const url = "https://etviafidei.com/api/pray-along/clip/cut-short?v=1";
      fs.downloadFileAsync = async (_url, to) => {
        files().add(to.uri);
        throw new Error("the connection went");
      };
      await expect(downloadClip(url)).rejects.toThrow("the connection went");
      expect([...files()].filter((f) => f.includes(".part"))).toEqual([]);
      expect(localClipFor(url)).toBeNull();
    });

    it("each download writes into a part file of its own", async () => {
      const url = "https://etviafidei.com/api/pray-along/clip/own-part?v=1";
      const into: string[] = [];
      fs.downloadFileAsync = async (u, to, o) => {
        into.push(to.uri);
        return realDownload(u, to, o);
      };
      await downloadClip(url);
      deleteClip(url);
      await downloadClip(url);
      expect(into).toHaveLength(2);
      expect(into[0]).not.toBe(into[1]);
      deleteClip(url);
    });

    it("at launch, a part file left by a download cut short goes; one being written stays", async () => {
      const proto = Directory.prototype as unknown as Record<string, unknown>;
      // What the phone's file system gives: a directory's files, each with its name.
      Object.defineProperty(proto, "list", {
        configurable: true,
        value(this: { uri: string }) {
          return [...files()]
            .filter(
              (f) => f.startsWith(`${this.uri}/`) && !f.slice(this.uri.length + 1).includes("/"),
            )
            .map((f) => new File(f));
        },
      });
      Object.defineProperty(proto, "name", {
        configurable: true,
        get(this: { uri: string }) {
          return this.uri.split("/").at(-1);
        },
      });
      const left = "file:///doc/clips/0123456789abcdef.m4a.part-1-mbx1";
      const old = "file:///doc/clips/fedcba9876543210.m4a.part";
      const clip = "file:///doc/clips/0123456789abcdef.m4a";
      let release = () => undefined as void;
      fs.downloadFileAsync = async (u, to, o) => {
        files().add(to.uri);
        await new Promise<void>((r) => (release = r));
        return realDownload(u, to, o);
      };
      try {
        files().add(left).add(old).add(clip);
        const url = "https://etviafidei.com/api/pray-along/clip/being-written?v=1";
        const running = downloadClip(url);
        await new Promise((r) => setTimeout(r, 1));
        const writing = [...files()].filter((f) => f.includes(".part-") && f !== left);
        expect(writing).toHaveLength(1);
        await restoreDownloads();
        expect(files().has(left)).toBe(false);
        expect(files().has(old)).toBe(false);
        expect(files().has(clip)).toBe(true);
        expect(files().has(writing[0]!)).toBe(true);
        release();
        await expect(running).resolves.toBe(1000);
        expect(localClipFor(url)).toMatch(/^file:/);
        deleteClip(url);
      } finally {
        delete proto.list;
        delete proto.name;
        files().delete(clip);
      }
    });
  });

  // 1.5, round 4, round 2: the website's answers are kept in the cache under the key the download
  // filled, and one that says the prayer's clips are being made (a newer text) took the download's
  // place there for the rest of the session: Pray along no longer found the prayer on the phone,
  // waited two minutes for clips that never came, and said it was unavailable.
  describe("Pray along finds the prayer as it was downloaded (1.5, round 4)", () => {
    const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
    const TARGET = { kind: "prayer" as const, slug: "memorare" };
    const OWN = { query: prayAlongQuery(TARGET, "female") };
    /** The website's answer while it makes the clips of a newer text: none ready, none on the phone. */
    const beingMade = {
      ...bundle.audio[0]!.playlist,
      ready: 0,
      items: [
        { type: "clip", url: "https://etviafidei.com/api/pray-along/clip/m?v=2", ready: false },
      ],
    };
    beforeEach(() => {
      net.offline = net.busy = net.chosenFails = false;
    });
    afterEach(() => {
      getPlayer().stop();
      net.prayAlong = null;
      useSettings.setState({ prayerLanguage: null });
      for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
    });

    it("kept as it was downloaded, under the cache's own key, whatever the website's answer kept there since, until it is downloaded again or removed", async () => {
      await downloadItem(MEMORARE);
      const own = mockClient.cacheKey("/pray-along", OWN);
      expect(asDownloaded(own)).toEqual(bundle.audio[0]!.playlist);
      net.prayAlong = beingMade;
      await mockClient.get("/pray-along", { ...OWN, keep: true });
      expect(await mockClient.cached("/pray-along", OWN)).toEqual(beingMade);
      expect(asDownloaded(own)).toEqual(bundle.audio[0]!.playlist);
      // Downloaded again with Latin chosen: its Latin too. Again without: its own alone.
      const latin = mockClient.cacheKey("/pray-along", {
        query: prayAlongQuery({ ...TARGET, chosen: "la" }, "female"),
      });
      useSettings.setState({ prayerLanguage: "la" });
      await downloadItem(MEMORARE);
      expect(asDownloaded(latin)).toMatchObject({ lang: "la" });
      useSettings.setState({ prayerLanguage: null });
      await downloadItem(MEMORARE);
      expect(asDownloaded(latin)).toBeNull();
      expect(asDownloaded(own)).toEqual(bundle.audio[0]!.playlist);
      removeDownload("prayer", "memorare");
      expect(asDownloaded(own)).toBeNull();
    });

    it("while the website says a newer text is being made, it prays the download at once, and again the next time", async () => {
      await downloadItem(MEMORARE);
      net.prayAlong = beingMade;
      const player = getPlayer();
      for (const time of ["first", "next"]) {
        void player.start(TARGET, "Memorare", 1);
        await waitFor(() =>
          expect({ time, ...player.state }).toMatchObject({
            time,
            state: "playing",
            count: 1,
            error: null,
          }),
        );
        player.stop();
      }
      // The website's answer is kept: in the cache it took the download's place the first time.
      expect(await mockClient.cached("/pray-along", OWN)).toEqual(beingMade);
    });

    // Round 3 (the round-4 verifier, on the Pixel and probe): offline after that, the client gave
    // the answer it kept last, whose clips are not on the phone, and the prayer said it was not
    // downloaded.
    it("offline later in the session, after the website said a newer text was being made: the download as it was is prayed", async () => {
      await downloadItem(MEMORARE);
      net.prayAlong = beingMade;
      const player = getPlayer();
      void player.start(TARGET, "Memorare", 1);
      await waitFor(() => expect(player.state).toMatchObject({ state: "playing", count: 1 }));
      player.stop();
      expect(await mockClient.cached("/pray-along", OWN)).toEqual(beingMade);
      net.offline = true;
      void player.start(TARGET, "Memorare", 1);
      await waitFor(() =>
        expect(player.state).toMatchObject({
          state: "playing",
          count: 1,
          error: null,
          otherVoice: false,
        }),
      );
    });

    // Round 3 (probe SB2): downloaded again while the website made a newer text, the newer playlist
    // took the place of the one before, whose clip stays on the phone until the newer set is all
    // there: Pray along waited for the website instead of praying it.
    describe("downloaded again while the website makes a newer text", () => {
      const was = bundle.audio[0]!.playlist;
      const V1 = bundle.clips[0]!.url;
      const V2 = "https://etviafidei.com/api/pray-along/clip/m?v=2";
      const before = { audio: bundle.audio, clips: bundle.clips };
      /** The website's bundle from now on: its Memorare playlist, and its clips. */
      const website = (playlist: typeof was, clips: typeof bundle.clips) => {
        bundle.audio = [{ ...before.audio[0]!, playlist }];
        bundle.clips = clips;
      };
      afterEach(() => {
        bundle.audio = before.audio;
        bundle.clips = before.clips;
        net.chosenFails = false;
      });

      it("the prayer as it was stays, and is prayed, until every clip of the newer one is on the phone", async () => {
        await downloadItem(MEMORARE);
        const own = mockClient.cacheKey("/pray-along", OWN);
        website(beingMade, [{ url: V2, ready: false }]);
        expect(await downloadItem(MEMORARE)).toMatchObject({ complete: false });
        expect(localClipFor(V1)).toMatch(/^file:/);
        expect(asDownloaded(own)).toEqual(was);
        // Pray along, the website saying the newer text is being made: the download as it was.
        net.prayAlong = beingMade;
        const player = getPlayer();
        void player.start(TARGET, "Memorare", 1);
        await waitFor(() =>
          expect(player.state).toMatchObject({ state: "playing", count: 1, error: null }),
        );
        player.stop();
        // The newer text made and downloaded: it takes the place of the one before, whose clip goes.
        const made = { ...beingMade, ready: 1, items: [{ ...beingMade.items[0]!, ready: true }] };
        website(made, [{ url: V2, ready: true }]);
        expect(await downloadItem(MEMORARE)).toMatchObject({ complete: true });
        expect(asDownloaded(own)).toEqual(made);
        expect(localClipFor(V1)).toBeNull();
      });

      it("not complete for want of its Latin: a newer playlist all on the phone takes the place of the one before, and the Latin as it was stays", async () => {
        useSettings.setState({ prayerLanguage: "la" });
        await downloadItem(MEMORARE);
        const own = mockClient.cacheKey("/pray-along", OWN);
        const latin = mockClient.cacheKey("/pray-along", {
          query: prayAlongQuery({ ...TARGET, chosen: "la" }, "female"),
        });
        const whole = { ...was, items: [{ type: "clip", url: V2, ready: true }] };
        website(whole, [{ url: V2, ready: true }]);
        net.chosenFails = true;
        expect(await downloadItem(MEMORARE)).toMatchObject({ complete: false });
        expect(asDownloaded(own)).toEqual(whole);
        // Its Latin clip is still on the phone: the Latin as it was downloaded is prayed.
        expect(localClipFor(LATIN_CLIP)).toMatch(/^file:/);
        expect(asDownloaded(latin)).toMatchObject({ lang: "la" });
      });

      it("the voice changed while the website makes its clips: the clips of the voice before stay until the new set is all on the phone, then go", async () => {
        const male = "https://etviafidei.com/api/pray-along/clip/m-male?v=1";
        await downloadItem(MEMORARE);
        try {
          website(was, [{ url: male, ready: false }]);
          useSettings.getState().setVoice("male");
          expect(await downloadItem(MEMORARE)).toMatchObject({ voice: "male", complete: false });
          expect(localClipFor(V1)).toMatch(/^file:/);
          website(was, [{ url: male, ready: true }]);
          expect(await downloadItem(MEMORARE)).toMatchObject({ voice: "male", complete: true });
          expect(localClipFor(male)).toMatch(/^file:/);
          expect(localClipFor(V1)).toBeNull();
        } finally {
          // Removed first: back to the voice before, nothing is downloaded again.
          removeDownload("prayer", "memorare");
          useSettings.getState().setVoice("female");
        }
      });
    });
  });

  it("sizes people can picture", () => {
    // A no-break space holds the figure and its unit together at a line's end.
    expect(sizeLabel(1_234_567, "en")).toBe("1.2\u00a0MB");
    expect(sizeLabel(350_400, "en")).toBe("350\u00a0KB");
    // 1.4: in the reader's figures and units (French counts in octets).
    expect(sizeLabel(1_234_567, "de")).toBe("1,2\u00a0MB");
    expect(sizeLabel(1_234_567, "fr")).toBe("1,2\u00a0Mo");
    expect(sizeLabel(350_400, "fr")).toBe("350\u00a0Ko");
    expect(sizeLabel(12, "ko")).toBe("1\u00a0KB");
  });
});
