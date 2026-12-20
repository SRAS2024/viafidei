/**
 * 1.5.1, lane player.
 * - Offline, "Preparing the audio for X" was said about 2 s before each offline refusal and before
 *   "Praying along." from a download (iPhone r7 nit 5). Nothing can be fetched then: the first
 *   word is the prayer from the phone, or why it cannot be prayed. Online it still says Preparing.
 * - After the app's language changed, a download's box said "Downloaded" while offline Pray along
 *   said it was not downloaded, until a relaunch (iPhone r7 nit 4, Pixel r7 O5). A download is one
 *   for the language it was downloaded in: its box and Pray along agree in every language, with no
 *   relaunch, and a relaunch in another language no longer prays it as that language's.
 * The file mock writes and reads a download's bundle, so a relaunch reads back what was written.
 */
import { act, render, screen, waitFor } from "@testing-library/react-native";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";

import { internet } from "./support/network";

const CLIP = "https://etviafidei.com/api/pray-along/clip/memorare";
const net = { offline: false, locale: "en", prayAlong: null as unknown };
const memorare = (lang: string) => ({
  title: "Memorare",
  album: null,
  lang,
  voice: "female",
  rate: 1,
  total: 1,
  ready: 1,
  missing: 0,
  items: [{ type: "clip", url: `${CLIP}-${lang}`, ready: true }],
});
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => net.locale,
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (net.offline) throw new Error("offline");
    const u = new URL(url);
    const lang = u.searchParams.get("lang") ?? "en";
    if (u.pathname.endsWith("/offline")) {
      const language = { requested: lang, shown: lang, machineTranslated: false };
      const item = { id: "p1", type: "prayer", slug: "memorare", title: "Memorare", url: "" };
      return new Response(
        JSON.stringify({
          item: { ...item, body: {}, language },
          prayers: [],
          audio: [{ target: { kind: "prayer", slug: "memorare" }, playlist: memorare(lang) }],
          clips: [{ url: `${CLIP}-${lang}`, ready: true }],
        }),
        { status: 200 },
      );
    }
    if (u.pathname.endsWith("/pray-along") && net.prayAlong) {
      return new Response(JSON.stringify(net.prayAlong), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/a11y", () => ({ ...jest.requireActual("@/a11y"), announce: jest.fn() }));
jest.mock("@/routes/nav", () => ({ useNav: () => ({ push: jest.fn() }) }));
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

/* eslint-disable import/first */
import { announce } from "@/a11y";
import { getPlayer, prayAlongQuery, type PlayerState } from "@/audio";
import { PrayAlongVoice } from "@/audio/PrayAlongVoice";
import { prayAlongWords } from "@/audio/words";
import { DownloadBox } from "@/components/ItemActions";
import { translatorFor } from "@/i18n";
import { asDownloaded, forgetDownloaded } from "@/offline/asDownloaded";
import {
  downloadedHere,
  downloadItem,
  removeDownload,
  restoreDownloads,
  useDownloads,
} from "@/offline/downloads";
import { watchConnection } from "@/offline/network";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
/* eslint-enable import/first */

const t = translatorFor("en");
const de = translatorFor("de");
const PRAYING = prayAlongWords(t, { state: "playing", error: null, busy: false });
const NOT_DOWNLOADED = prayAlongWords(t, { state: "error", error: "offline", busy: false });
const PREPARING = t("site:prayAlong.preparing", { title: "Memorare" });
const TARGET = { kind: "prayer" as const, slug: "memorare" };
const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
const ITEM = { ...MEMORARE, id: "p1", url: "", body: {} } as never;
const OWN = prayAlongQuery(TARGET, "female");
const said = () => jest.mocked(announce).mock.calls.map(([words]) => String(words));
const label = () => String(screen.getByTestId("download").props.accessibilityLabel);

function setLanguage(l: "en" | "de") {
  net.locale = l;
  useSettings.getState().setLocale(l);
}
async function offline(off: boolean) {
  net.offline = off;
  await internet(!off);
}

/** Presses Pray along until it plays or fails: what it went through, and what was said. */
async function press() {
  const states: PlayerState[] = [];
  const fromPhone: boolean[] = [];
  const off = getPlayer().subscribe((s) => {
    if (states.at(-1) !== s.state) states.push(s.state);
    if (s.state === "preparing") fromPhone.push(s.fromPhone === true);
  });
  jest.mocked(announce).mockClear();
  await act(async () => void getPlayer().start(TARGET, "Memorare", 1));
  await waitFor(() => expect(["playing", "error"]).toContain(getPlayer().state.state), {
    timeout: 4000,
  });
  await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
  off();
  return { states, fromPhone, now: getPlayer().state };
}

beforeAll(async () => {
  watchConnection();
  await act(async () => signedInForTests());
});

afterEach(async () => {
  await act(async () => getPlayer().stop());
  await offline(false);
  net.prayAlong = null;
  setLanguage("en");
  for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
});

describe("no 'Preparing' when nothing can be fetched (iPhone r7 nit 5)", () => {
  it("offline, downloaded: 'Praying along.' alone, from the phone", async () => {
    await downloadItem(MEMORARE);
    await offline(true);
    await render(<PrayAlongVoice />);
    const { states, fromPhone, now } = await press();
    expect(states).toEqual(["preparing", "playing"]);
    expect(fromPhone.length > 0 && fromPhone.every(Boolean)).toBe(true);
    expect(now.fromPhone).toBeUndefined();
    expect(said()).toEqual([PRAYING]);
  });

  it("offline, not downloaded: only the refusal", async () => {
    await offline(true);
    await render(<PrayAlongVoice />);
    const { now } = await press();
    expect(now).toMatchObject({ state: "error", error: "offline" });
    expect(said()).toEqual([NOT_DOWNLOADED]);
  });

  it("online it really asks the website: 'Preparing' first, as before, also after an offline press", async () => {
    await offline(true);
    await render(<PrayAlongVoice />);
    await press();
    await act(async () => getPlayer().stop());
    await offline(false);
    net.prayAlong = memorare("en");
    const { now, fromPhone } = await press();
    expect(now.state).toBe("playing");
    expect(fromPhone).not.toContain(true);
    expect(said()).toEqual([PREPARING, PRAYING]);
  });
});

describe("the download box and Pray along agree after the app's language changes (iPhone r7 nit 4, Pixel r7 O5)", () => {
  it("downloadedHere: in the app's language, or not known (before 1.5.1)", () => {
    expect(downloadedHere({ language: "de" }, "de")).toBe(true);
    expect(downloadedHere({ language: "de" }, "en")).toBe(false);
    expect(downloadedHere({}, "en")).toBe(true);
  });

  it("downloaded in German: Downloaded only while the app is in German; in English the box offers Download and Pray along says it is not downloaded; back in German both find it, with no relaunch", async () => {
    setLanguage("de");
    expect(await downloadItem(MEMORARE)).toMatchObject({ language: "de" });
    await render(<DownloadBox item={ITEM} />);
    expect(label()).toBe(de("downloads.saved"));
    await act(async () => setLanguage("en"));
    expect(label()).toBe(t("downloads.download"));
    await offline(true);
    expect((await press()).now).toMatchObject({ state: "error", error: "offline" });
    await act(async () => setLanguage("de"));
    expect(label()).toBe(de("downloads.saved"));
    expect((await press()).now).toMatchObject({ state: "playing", error: null });
  });

  it("a relaunch in English does not pray the German download as English's; Download again, in English, does", async () => {
    setLanguage("de");
    await downloadItem(MEMORARE);
    setLanguage("en");
    // A new run in English: the index is filled again at launch.
    forgetDownloaded("prayer:memorare");
    await restoreDownloads();
    expect(asDownloaded(mockClient.cacheKey("/pray-along", { query: OWN }))).toBeNull();
    const inGerman = { query: { ...OWN, lang: "de" }, noLang: true };
    expect(asDownloaded(mockClient.cacheKey("/pray-along", inGerman))).toEqual(memorare("de"));
    await render(<PrayAlongVoice />);
    await offline(true);
    expect((await press()).now).toMatchObject({ state: "error", error: "offline" });
    expect(said()).toEqual([NOT_DOWNLOADED]);
    await offline(false);
    expect(await downloadItem(MEMORARE)).toMatchObject({ language: "en" });
    await offline(true);
    const { now } = await press();
    expect(now).toMatchObject({ state: "playing", error: null });
    expect(said()).toEqual([PRAYING]);
  });

  it("a download from before 1.5.1 learns its language from its bundle at launch, in its place", async () => {
    setLanguage("de");
    await downloadItem(MEMORARE);
    useDownloads.setState((s) => ({ items: s.items.map(({ language: _gone, ...d }) => d) }));
    setLanguage("en");
    forgetDownloaded("prayer:memorare");
    await restoreDownloads();
    expect(useDownloads.getState().items).toEqual([
      expect.objectContaining({ slug: "memorare", language: "de" }),
    ]);
  });
});
