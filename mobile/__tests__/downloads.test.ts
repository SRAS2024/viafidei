import { waitFor } from "@testing-library/react-native";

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
      await new Promise((r) => setTimeout(r, 1));
      net.atOnce--;
      net.asked.push(url);
      const slug = url.split("/").at(-2)!;
      const item = { ...bundle.item, slug, title: slug === "memorare" ? "Memorare" : slug };
      const chosen = new URL(url).searchParams.get("chosen");
      if (chosen) {
        if (net.chosenFails) return new Response("{}", { status: 500 });
        return new Response(JSON.stringify({ ...bundle, item, ...inLatin }), { status: 200 });
      }
      return new Response(JSON.stringify({ ...bundle, item }), { status: 200 });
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
import { prayAlongQuery } from "@/audio";
// eslint-disable-next-line import/first
import { useSettings } from "@/store/settings";
// eslint-disable-next-line import/first
import { localClipFor } from "@/offline/clips";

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

  it.each<[string, "offline" | "busy", string]>([
    [
      "without internet",
      "offline",
      "Memorare could not be downloaded. Check your connection and try again.",
    ],
    ["when too many ask at once", "busy", "Too many requests. Please wait a moment and try again."],
  ])("Update %s: it says so, and what was downloaded stays as it is", async (_how, why, words) => {
    net.offline = net.busy = false;
    const was = await downloadItem({ type: "prayer", slug: "memorare", title: "Memorare" });
    net[why] = true;
    const t = translatorFor("en");
    const failed = await downloadItem(was).then(
      () => "up to date",
      (e: unknown) => downloadFailure(t, was.title, e),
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
