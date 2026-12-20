/**
 * 1.5 round 7, lane engine (the final iPhone checks of b835728c, F3): a prayer downloaded while its
 * pray-along audio was still being made kept only its text, its page still read "Downloaded", and
 * offline Pray along said "Preparing the audio…" and then that its audio was not downloaded, with
 * advice ("choose Download for offline") the page could not take. Now, with the app's own source
 * (src/offline/downloads.ts, src/audio/index.ts, the real client):
 * - the download finishes by itself, quietly, once the phone is online and the audio is ready (the
 *   app back in front, online again, the prayer's page opened, a Pray along of it);
 * - until then its Download box says "Text downloaded, audio to follow" (named so for VoiceOver and
 *   TalkBack), and keeps saying so while a prayer is prayed after the audio came;
 * - offline, Pray along says at once that the audio comes by itself, never "Preparing" first.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";

import { ApiClient } from "@/api/client";
import { MemoryCache } from "@/api/cache";

import { internet } from "./support/network";

const CLIP = "https://etviafidei.com/api/pray-along/clip/memorare";
const net = {
  offline: false,
  /** The website has made the prayer's clips. */
  ready: false,
  /** As `ready`, for one prayer, language and voice ("slug|lang|voice"): set for that one only. */
  readyFor: {} as Record<string, boolean>,
  /** Lines of the prayer neither voice can say (round 7 repair). */
  missing: 0,
  /** The bundles asked for. */
  bundles: 0,
  /** The prayers whose bundles were asked for, in order (round 7 repair). */
  asked: [] as string[],
  /** Pray along's questions. */
  questions: 0,
  /** While set, Pray along's questions wait for it (and then fail when the phone is offline). */
  gate: null as Promise<void> | null,
};
/**
 * The prayer's playlist (Memorare by default, in English, in the female voice, whose clips keep the
 * URLs of the first tests); another prayer, language or voice says its own clips.
 */
const memorare = (ready: boolean, slug = "memorare", lang = "en", voice = "female") => {
  const base =
    slug === "memorare" && lang === "en" && voice === "female"
      ? CLIP
      : `https://etviafidei.com/api/pray-along/clip/${slug}-${lang}-${voice}`;
  return {
    title: slug === "memorare" ? "Memorare" : "Angelus",
    album: null,
    lang,
    voice,
    rate: 1,
    total: 2,
    ready: ready ? 2 : 0,
    missing: net.missing,
    items: [1, 2].map((n) => ({
      type: "clip",
      url: ready ? `${base}-${n}?v=1` : `${base}-${n}`,
      ready,
      part: n,
    })),
  };
};
const readyOf = (slug: string, lang: string, voice: string) =>
  net.readyFor[`${slug}|${lang}|${voice}`] ?? net.ready;
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => "en",
  cache: new MemoryCache(),
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    if (net.offline) throw new Error("offline");
    const u = new URL(url);
    const voice = u.searchParams.get("voice") ?? "female";
    const lang = u.searchParams.get("chosen") ?? "en";
    if (u.pathname.endsWith("/offline")) {
      const slug = decodeURIComponent(u.pathname.split("/").slice(-2)[0]!);
      net.bundles++;
      net.asked.push(slug);
      const p = memorare(readyOf(slug, lang, voice), slug, lang, voice);
      return new Response(
        JSON.stringify({
          item: { id: `p-${slug}`, type: "prayer", slug, title: p.title, body: {} },
          prayers: [],
          audio: [{ target: { kind: "prayer", slug }, playlist: p }],
          clips: p.items.map((i) => ({ url: i.url, ready: i.ready })),
          voice,
        }),
        { status: 200 },
      );
    }
    if (u.pathname.endsWith("/pray-along")) {
      net.questions++;
      await net.gate;
      if (net.offline) throw new Error("offline");
      const slug = u.searchParams.get("slug") ?? "memorare";
      return new Response(JSON.stringify(memorare(readyOf(slug, lang, voice), slug, lang, voice)), {
        status: 200,
      });
    }
    return new Response("{}", { status: 404 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);
jest.mock("@/routes/nav", () => ({ useNav: () => ({ push: jest.fn() }) }));
jest.mock("@/a11y", () => ({ ...jest.requireActual("@/a11y"), announce: jest.fn() }));

// eslint-disable-next-line import/first
import { announce } from "@/a11y";
// eslint-disable-next-line import/first
import { allReady, audioBeingMade, getPlayer, usePlayer, type PlayerState } from "@/audio";
// eslint-disable-next-line import/first
import { prayAlongWords } from "@/audio/words";
// eslint-disable-next-line import/first
import { DownloadBox } from "@/components/ItemActions";
// eslint-disable-next-line import/first
import { translatorFor } from "@/i18n";
// eslint-disable-next-line import/first
import { localClipFor } from "@/offline/clips";
// eslint-disable-next-line import/first
import {
  COMPLETE_GAP_MS,
  downloadItem,
  removeDownload,
  restoreDownloads,
  useDownloads,
} from "@/offline/downloads";
// eslint-disable-next-line import/first
import { useConnection } from "@/offline/network";
// eslint-disable-next-line import/first
import { useSettings } from "@/store/settings";

const t = translatorFor("en");
const MEMORARE = { type: "prayer", slug: "memorare", title: "Memorare" };
const TARGET = { kind: "prayer" as const, slug: "memorare" };
const record = () => useDownloads.getState().items.find((d) => d.slug === "memorare");
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

/** The app comes back to the front (the listener downloads.ts set at launch). */
let backInFront: (state: string) => void = () => undefined;
/** The clock moves on by `ms` (Date.now, which the minute between looks is counted on). */
let shift = 0;
const later = (ms: number) => void (shift += ms);

beforeAll(async () => {
  const realNow = Date.now.bind(Date);
  jest.spyOn(Date, "now").mockImplementation(() => realNow() + shift);
  const listen = jest.spyOn(AppState, "addEventListener");
  await restoreDownloads();
  const call = listen.mock.calls.find(([kind]) => kind === "change");
  backInFront = call![1] as (state: string) => void;
});

beforeEach(() => {
  Object.assign(net, {
    offline: false,
    ready: false,
    readyFor: {},
    missing: 0,
    bundles: 0,
    asked: [],
    questions: 0,
    gate: null,
  });
  later(COMPLETE_GAP_MS + 1);
  jest.mocked(announce).mockClear();
});

afterEach(async () => {
  getPlayer().stop();
  useSettings.setState({ voice: "female", prayerLanguage: null });
  net.offline = false;
  net.gate = null;
  await internet(true);
  useConnection.setState({ offline: false });
  usePlayer.setState({ state: "idle", key: null });
  await flush();
  for (const d of [...useDownloads.getState().items]) removeDownload(d.type, d.slug);
});

/** Downloaded while the website makes the audio: the text, and no clip. */
async function downloadWhileMade() {
  const d = await downloadItem(MEMORARE);
  expect(d).toMatchObject({ complete: false, audioLater: true });
  expect(localClipFor(`${CLIP}-1`)).toBeNull();
  net.bundles = 0;
}

describe("round 7, F3: downloaded while its audio was being made", () => {
  it("allReady: every clip made, none missing, at least one", () => {
    expect(allReady(memorare(true) as never)).toBe(true);
    expect(allReady(memorare(false) as never)).toBe(false);
    const one = memorare(true);
    expect(
      allReady({ ...one, items: [one.items[0]!, { ...one.items[1]!, ready: false }] } as never),
    ).toBe(false);
    expect(allReady({ ...one, missing: 1 } as never)).toBe(false);
    expect(allReady({ ...one, items: [{ type: "pause", ms: 1000 }] } as never)).toBe(false);
  });

  it("a whole download waits for nothing (no audioLater)", async () => {
    net.ready = true;
    const d = await downloadItem(MEMORARE);
    expect(d).toMatchObject({ complete: true });
    expect(d.audioLater).toBeUndefined();
  });

  it("finished by itself once the app is back in front and the audio is ready, at most once a minute", async () => {
    await downloadWhileMade();
    backInFront("active");
    await waitFor(() => expect(net.bundles).toBe(1));
    await flush();
    expect(record()).toMatchObject({ audioLater: true });
    // Again at once: not looked at again within the minute.
    net.ready = true;
    backInFront("active");
    await flush();
    expect(net.bundles).toBe(1);
    backInFront("background");
    await flush();
    expect(net.bundles).toBe(1);
    later(COMPLETE_GAP_MS);
    backInFront("active");
    await waitFor(() => expect(record()?.complete).toBe(true));
    expect(record()?.audioLater).toBeUndefined();
    expect(localClipFor(`${CLIP}-1?v=1`)).toMatch(/^file:/);
    // Nothing was said: it is quiet.
    expect(announce).not.toHaveBeenCalled();
  });

  it("finished by itself when the phone is online again; offline nothing is asked", async () => {
    await downloadWhileMade();
    net.ready = true;
    useConnection.setState({ offline: true });
    backInFront("active");
    await flush();
    expect(net.bundles).toBe(0);
    useConnection.setState({ offline: false });
    await waitFor(() => expect(record()?.complete).toBe(true));
    expect(net.bundles).toBe(1);
    expect(record()?.audioLater).toBeUndefined();
  });

  it("a Pray along of it that the website answers with every clip ready finishes it at once, within the minute too", async () => {
    await downloadWhileMade();
    backInFront("active");
    await waitFor(() => expect(net.bundles).toBe(1));
    await flush();
    net.ready = true;
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(record()?.complete).toBe(true));
    expect(net.bundles).toBe(2);
    expect(getPlayer().state.state).toBe("playing");
  });

  it("offline, Pray along says at once that the audio comes by itself: never Preparing, nothing asked", async () => {
    await downloadWhileMade();
    net.offline = true;
    await internet(false);
    const states: PlayerState[] = [];
    const off = getPlayer().subscribe((s) => states.push(s.state));
    void getPlayer().start(TARGET, "Memorare", 1);
    off();
    expect(states).toEqual(["error"]);
    expect(getPlayer().state).toMatchObject({ key: "prayer|memorare||", error: "audioLater" });
    expect(net.questions).toBe(0);
    expect(prayAlongWords(t, getPlayer().state, true)).toBe(
      "You're offline, and this prayer's audio was not ready yet when it was downloaded. It will download by itself once you're back online.",
    );
  });

  it("offline only once asked (the phone said so after the press): the same sentence, not 'choose Download for offline'", async () => {
    await downloadWhileMade();
    let release: () => void = () => undefined;
    net.gate = new Promise((r) => (release = r));
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(net.questions).toBe(1));
    net.offline = true;
    await internet(false);
    release();
    await waitFor(() => expect(getPlayer().state.state).toBe("error"));
    expect(getPlayer().state.error).toBe("audioLater");
  });

  it("guards: a whole download prays offline; a prayer not downloaded keeps the old sentence", async () => {
    net.ready = true;
    await downloadItem(MEMORARE);
    net.offline = true;
    await internet(false);
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(getPlayer().state.state).toBe("playing"));
    getPlayer().stop();
    removeDownload("prayer", "memorare");
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(getPlayer().state.state).toBe("error"));
    expect(getPlayer().state.error).toBe("offline");
  });
});

describe("round 7, F3: the page's Download box", () => {
  const ITEM = { id: "p1", type: "prayer" as const, slug: "memorare", title: "Memorare" };

  it("says the text is downloaded and the audio will follow, by name and hint; 'Downloaded' once it came", async () => {
    await downloadWhileMade();
    useConnection.setState({ offline: true });
    await render(<DownloadBox item={ITEM} />);
    const box = screen.getByTestId("download");
    expect(box.props.accessibilityLabel).toBe("Text downloaded, audio to follow");
    expect(box.props.accessibilityHint).toBe(
      "Its pray-along audio is still being prepared, and downloads by itself once it's ready. Opens your downloads.",
    );
    expect(screen.getByText("Text downloaded, audio to follow")).toBeTruthy();
    // Offline, opening the page asks nothing.
    await flush();
    expect(net.bundles).toBe(0);
    net.ready = true;
    await act(async () => useConnection.setState({ offline: false }));
    await act(async () => void (await downloadItem(MEMORARE)));
    await flush();
    await waitFor(() =>
      expect(screen.getByTestId("download").props.accessibilityLabel).toBe("Downloaded"),
    );
    expect(screen.getByTestId("download").props.accessibilityHint).toBe("Opens your downloads.");
  });

  it("the audio coming while a prayer is prayed: the name stays until nothing is prayed (TalkBack says a focused element's new name over the prayer)", async () => {
    await downloadWhileMade();
    useConnection.setState({ offline: true });
    await render(<DownloadBox item={ITEM} />);
    await act(async () => usePlayer.setState({ state: "playing", key: "prayer|other||" }));
    net.ready = true;
    await act(async () => useConnection.setState({ offline: false }));
    await act(async () => void (await downloadItem(MEMORARE)));
    await flush();
    expect(record()?.audioLater).toBeUndefined();
    expect(screen.getByTestId("download").props.accessibilityLabel).toBe(
      "Text downloaded, audio to follow",
    );
    await act(async () => usePlayer.setState({ state: "waiting" }));
    expect(screen.getByTestId("download").props.accessibilityLabel).toBe(
      "Text downloaded, audio to follow",
    );
    await act(async () => usePlayer.setState({ state: "stopped" }));
    expect(screen.getByTestId("download").props.accessibilityLabel).toBe("Downloaded");
  });

  it("opening the page looks at the download again, quietly, when online", async () => {
    await downloadWhileMade();
    net.ready = true;
    await render(<DownloadBox item={ITEM} />);
    await flush();
    await waitFor(() => expect(record()?.complete).toBe(true));
    expect(net.bundles).toBe(1);
    await waitFor(() =>
      expect(screen.getByTestId("download").props.accessibilityLabel).toBe("Downloaded"),
    );
    expect(announce).not.toHaveBeenCalled();
  });

  it("pressed while the audio is being made: it says the text is downloaded and the audio will follow", async () => {
    await render(<DownloadBox item={ITEM} />);
    await fireEvent.press(screen.getByTestId("download"));
    await flush();
    await waitFor(() => expect(announce).toHaveBeenCalled());
    expect(announce).toHaveBeenCalledWith(
      "The text of Memorare is downloaded for offline use. Its pray-along audio is still being prepared, and downloads by itself once it's ready.",
    );
  });
});

describe("round 7 repair (the verifier's findings on 723bcdf7)", () => {
  const ITEM = { id: "p1", type: "prayer" as const, slug: "memorare", title: "Memorare" };

  it("pressing Download on a prayer whose audio is being made asks for it once (nit: twice at once)", async () => {
    await render(<DownloadBox item={ITEM} />);
    await fireEvent.press(screen.getByTestId("download"));
    await waitFor(() => expect(announce).toHaveBeenCalled());
    await flush();
    await flush();
    expect(record()).toMatchObject({ audioLater: true });
    expect(net.bundles).toBe(1);
  });

  it("audioBeingMade: a clip not ready and not on the phone; never a line that cannot be said", () => {
    const none = () => null;
    expect(audioBeingMade(memorare(false) as never, none)).toBe(true);
    expect(audioBeingMade(memorare(true) as never, none)).toBe(false);
    expect(audioBeingMade(memorare(false) as never, (u) => `file://${u}`)).toBe(false);
    expect(audioBeingMade({ ...memorare(false), missing: 1 } as never, none)).toBe(false);
    const p = memorare(false);
    expect(
      audioBeingMade(
        { ...p, items: [{ ...p.items[0]!, missing: true }, p.items[1]!] } as never,
        none,
      ),
    ).toBe(false);
    expect(audioBeingMade({ ...p, items: [{ type: "pause", ms: 500 }] } as never, none)).toBe(
      false,
    );
  });

  it("a line neither voice can say is not 'audio to follow': no promise, no download each minute, not the audioLater sentence", async () => {
    net.ready = true;
    net.missing = 1;
    const d = await downloadItem(MEMORARE);
    expect(d.audioLater).toBeUndefined();
    await render(<DownloadBox item={ITEM} />);
    expect(screen.getByTestId("download").props.accessibilityLabel).toBe("Downloaded");
    net.bundles = 0;
    later(COMPLETE_GAP_MS + 1);
    backInFront("active");
    await flush();
    expect(net.bundles).toBe(0);
    net.offline = true;
    await internet(false);
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(getPlayer().state.state).toBe("error"));
    expect(getPlayer().state.error).not.toBe("audioLater");
  });

  it("the voice changed online and the new voice is being made: offline it prays the other voice, as downloaded", async () => {
    net.ready = true;
    await downloadItem(MEMORARE);
    net.readyFor["memorare|en|male"] = false;
    useSettings.setState({ voice: "male" });
    await waitFor(() => expect(record()).toMatchObject({ voice: "male", audioLater: true }));
    await flush();
    net.offline = true;
    await internet(false);
    void getPlayer().start(TARGET, "Memorare", 1);
    await waitFor(() => expect(getPlayer().state.state).toBe("playing"));
    expect(getPlayer().state).toMatchObject({ error: null, otherVoice: true });
  });

  it("Latin chosen and being made, the reader's own words whole: offline it prays them, with the language note", async () => {
    useSettings.setState({ prayerLanguage: "la" });
    net.ready = true;
    net.readyFor["memorare|la|female"] = false;
    const d = await downloadItem(MEMORARE);
    expect(d).toMatchObject({ audioLater: true });
    net.offline = true;
    await internet(false);
    void getPlayer().start({ ...TARGET, chosen: "la" }, "Memorare", 1);
    await waitFor(() => expect(getPlayer().state.state).toBe("playing"));
    expect(getPlayer().state.error).toBeNull();
    expect(getPlayer().state.note).not.toBeNull();
  });

  it("opening a prayer's page finishes only that prayer's download, not every one waiting", async () => {
    await downloadWhileMade();
    await downloadItem({ type: "prayer", slug: "angelus", title: "Angelus" });
    expect(useDownloads.getState().items.find((x) => x.slug === "angelus")?.audioLater).toBe(true);
    net.asked = [];
    net.ready = true;
    later(COMPLETE_GAP_MS + 1);
    await render(<DownloadBox item={ITEM} />);
    await waitFor(() => expect(record()?.complete).toBe(true));
    await flush();
    expect(net.asked).toEqual(["memorare"]);
  });
});
