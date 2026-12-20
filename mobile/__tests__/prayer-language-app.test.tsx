/**
 * 1.5: Pray along in the reader's prayer language, through the whole app. The megaphone asks for
 * the prayer in the language the Latin and Greek chips chose; a chip pressed while it is prayed
 * changes the language it goes on in and nothing else (the same prayer for its button, Now praying
 * and Magic Tap); and what is said of that is heard after the chip's own word, whole and once,
 * and stays under the boxes for the screen reader to find again (1.5 review: one line whose words
 * change, never taken away under it; PA-1), and in the Now praying bar away from the prayer's page
 * (PA-8).
 */
import { act, fireEvent, screen } from "expo-router/testing-library";

import {
  getPlayer,
  targetKey,
  usePlayer,
  type LanguageNote,
  type Playlist,
  type PrayAlongTarget,
} from "@/audio";
import { LANGUAGE_NOTE_AFTER_MS, useLanguageNoteHeard } from "@/audio/PrayAlongVoice";
import { translatorFor } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { listen, onDevice, openAt, press, quiet, said, settle } from "./support/app";
import { api, item, newSite, site } from "./support/site";

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

const t = translatorFor("en");
const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
const KEY = targetKey(HAIL_MARY);
const ended = {
  key: null,
  state: "idle",
  title: "",
  error: null,
  otherVoice: false,
  chosen: null,
  note: null,
} as const;

const variant = (code: string, text: string) => ({
  code,
  label: code,
  lang: code,
  status: "received",
  preserve: false,
  text,
  stanzas: [{ lines: [{ kind: "spoken", runs: [{ text, role: "text" }] }] }],
});
const PAGE = {
  ...item(1),
  slug: "hail-mary",
  title: "Hail Mary",
  prayAlong: HAIL_MARY,
  body: {
    prayerType: "marian",
    prayer: {
      slug: "hail-mary",
      title: "Hail Mary",
      url: "",
      shown: "en",
      variants: [
        variant("en", "Hail Mary, full of grace"),
        variant("la", "Ave Maria, gratia plena"),
        variant("el", "Θεοτόκε Παρθένε, χαῖρε"),
      ],
    },
  },
};

const note = (n: number, kind: LanguageNote["kind"], language = "la"): LanguageNote => ({
  n,
  kind,
  language,
  current: "en",
});
const WAIT = t("prayAlong.languageWait", { language: "Latin", current: "English" });
/** Long enough for the chip's word to be heard, and the note's moment to come. */
const HEARD_MS = LANGUAGE_NOTE_AFTER_MS + 2000;

/** The player follows the chips; how it answers (its snapshot) is the test's. */
function following(answer: (chosen: string | null) => Partial<typeof ended> | object = () => ({})) {
  return jest
    .spyOn(getPlayer(), "follow")
    .mockImplementation((chosen) => usePlayer.setState({ chosen, ...answer(chosen) }));
}
const praying = () =>
  act(async () => usePlayer.setState({ key: KEY, title: "Hail Mary", state: "playing" }));

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  newSite();
  site.answers["/items/prayer/hail-mary"] = PAGE;
  await act(async () => {
    signedInForTests();
    useSettings.setState({
      locale: "en",
      church: "roman",
      prayerLanguage: null,
      myParish: null,
      parishNotice: null,
    });
    usePlayer.setState(ended);
  });
});
afterEach(async () => {
  await act(async () => {
    usePlayer.setState(ended);
    useSettings.setState({ prayerLanguage: null });
  });
  jest.restoreAllMocks();
});

describe("the megaphone asks in the reader's prayer language", () => {
  it.each<[string | null, PrayAlongTarget]>([
    ["la", { ...HAIL_MARY, chosen: "la" }],
    ["el", { ...HAIL_MARY, chosen: "el" }],
    // The reader's own words, or another the website reads as theirs: none is named.
    [null, HAIL_MARY],
    ["es", HAIL_MARY],
  ])("chosen %s", async (language, target) => {
    const start = jest.spyOn(getPlayer(), "start").mockResolvedValue(undefined);
    await act(async () => useSettings.setState({ prayerLanguage: language as never }));
    await openAt("/prayers/hail-mary");
    await press("pray-along-main");
    expect(start).toHaveBeenCalledTimes(1);
    const asked = start.mock.calls[0]![0];
    expect(asked).toEqual(target);
    expect("chosen" in asked).toBe("chosen" in target);
    expect(start.mock.calls[0]!.slice(1)).toEqual(["Hail Mary", 1]);
  });
});

describe("a chip pressed while the prayer is prayed", () => {
  it("the player follows it, and it stays the same prayer for its button and Magic Tap", async () => {
    const follow = following();
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    // VoiceOver's double tap is the press: the chips offer no action of their own (one would be
    // offered in VoiceOver's Actions rotor; TalkBack's is below).
    for (const code of ["la", "el"]) {
      const chip = screen.getByTestId(`language-${code}`);
      expect(chip.props.accessibilityActions).toBeUndefined();
      expect(chip.props.onAccessibilityAction).toBeUndefined();
    }
    await press("language-la");
    expect(follow).toHaveBeenLastCalledWith("la");
    await settle(HEARD_MS);
    // Ready at once: the chip's word, and nothing more (its new state is the chip's value).
    expect(said()).toEqual(["Latin"]);
    expect(screen.getByTestId("language-la").props.accessibilityValue).toEqual({
      text: t("a11y.on"),
    });
    expect(screen.getByTestId("pray-along-main").props.accessibilityLabel).toBe(
      t("site:prayAlong.pause", { title: "Hail Mary" }),
    );
    expect(screen.getByTestId("item-actions").props.accessibilityActions).toEqual([
      { name: "magicTap" },
    ]);
    // The prayer's page is on screen: no Now praying bar over it.
    expect(screen.queryAllByTestId("now-praying")).toEqual([]);
    // Greek, then back to the reader's own (the chip pressed again).
    await press("language-el");
    expect(follow).toHaveBeenLastCalledWith("el");
    await settle();
    await press("language-el");
    expect(follow).toHaveBeenLastCalledWith(null);
    await settle(HEARD_MS);
    expect(said()).toEqual(["Latin", "Greek", "English"]);
    expect(follow).toHaveBeenCalledTimes(3);
  });

  it("being prepared: said after the chip's word, once, and under the boxes while it holds", async () => {
    following((chosen) => ({ note: chosen ? note(1, "wait", chosen) : null }));
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await press("language-la");
    await settle(HEARD_MS);
    expect(said()).toEqual(["Latin", WAIT]);
    // Readable by the screen reader too, not only by the eye.
    expect(screen.getByTestId("pray-along-language-note")).toHaveTextContent(WAIT);
    // Told again by the engine (a new line, the same note): no news.
    await act(async () => usePlayer.setState({ index: 2 }));
    await settle(HEARD_MS);
    expect(said()).toEqual(["Latin", WAIT]);
    // Here: said once, and the same line says so. The screen reader may be resting on it: only
    // its words change, it is never taken away from under it.
    const line = screen.getByTestId("pray-along-language-note");
    await act(async () => usePlayer.setState({ note: note(2, "now") }));
    await settle(HEARD_MS);
    const NOW = t("prayAlong.languageNow", { language: "Latin" });
    expect(said()).toEqual(["Latin", WAIT, NOW]);
    expect(screen.getByTestId("pray-along-language-note")).toBe(line);
    expect(line).toHaveTextContent(NOW);
    // Until the prayer ends.
    await act(async () => usePlayer.setState({ state: "finished", note: null }));
    expect(
      screen.queryByTestId("pray-along-language-note", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("what is no longer true by its moment is never said", async () => {
    following((chosen) => ({ note: chosen === "la" ? note(1, "wait") : null }));
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await press("language-la");
    // Greek, before Latin's note was said: only the chips' words.
    await press("language-el");
    await settle(HEARD_MS);
    expect(said()).toEqual(["Latin", "Greek"]);
    expect(screen.queryByTestId("pray-along-language-note")).toBeNull();
  });

  it("a note that comes without a chip (Profile, another device) waits a moment first", async () => {
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await act(async () => usePlayer.setState({ chosen: "la", note: note(1, "wait") }));
    // The screen reader may still be saying what changed on its own.
    await act(async () => jest.advanceTimersByTimeAsync(LANGUAGE_NOTE_AFTER_MS - 100));
    expect(said()).toEqual([]);
    await settle(HEARD_MS);
    expect(said()).toEqual([WAIT]);
  });

  it("not to be had: said, and kept under the boxes", async () => {
    following(() => ({ note: note(1, "none") }));
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await press("language-la");
    await settle(HEARD_MS);
    const none = t("prayAlong.languageNone", { language: "Latin", current: "English" });
    expect(said()).toEqual(["Latin", none]);
    expect(screen.getByTestId("pray-along-language-note")).toHaveTextContent(none);
  });

  it("a note put right while the prayer plays: drawn put right, its name and the voice unchanged until the prayer pauses (1.5 round 6)", async () => {
    following(() => ({ note: note(1, "offline") }));
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await press("language-la");
    await settle(HEARD_MS);
    const offline = t("prayAlong.languageOffline", { language: "Latin", current: "English" });
    const none = t("prayAlong.languageNone", { language: "Latin", current: "English" });
    expect(said()).toEqual(["Latin", offline]);
    const line = screen.getByTestId("pray-along-language-note");
    expect(line.props.accessibilityLabel).toBe(offline);
    // The website answers that the Latin is being made: the engine puts the words right where
    // they stand (the same number), keeping what the screen reader was told while it plays.
    const put = {
      ...note(1, "none"),
      named: { kind: "offline" as const, language: "la", current: "en" },
    };
    await act(async () => usePlayer.setState({ note: put }));
    await settle(HEARD_MS);
    expect(screen.getByTestId("pray-along-language-note")).toBe(line);
    expect(
      screen.getByTestId("pray-along-language-note-words", { includeHiddenElements: true }),
    ).toHaveTextContent(none);
    expect(line.props.accessibilityLabel).toBe(offline);
    expect(said()).toEqual(["Latin", offline]);
    // Paused (the engine drops `named` then): its name is the words put right; nothing is said.
    await act(async () => usePlayer.setState({ state: "paused", note: note(1, "none") }));
    await settle(HEARD_MS);
    expect(screen.getByTestId("pray-along-language-note").props.accessibilityLabel).toBe(none);
    // Only the pause itself is said ("Paused."), never the note again.
    expect(said()).toHaveLength(3);
    expect(said()).not.toContain(none);
  });

  it("with TalkBack, the chip's word and the note are heard one after the other", async () => {
    await onDevice({ os: "android", width: 412, height: 915 }, async () => {
      following(() => ({ note: note(1, "wait") }));
      await openAt("/prayers/hail-mary");
      await praying();
      await settle();
      quiet();
      await press("language-la");
      await settle(HEARD_MS);
      // Two announcements, not one joined (TalkBack would cut the first for the second).
      expect(said()).toEqual(["Latin", WAIT]);
    });
  });

  // 1.5, round 4 (Pixel F6): TalkBack's double tap came to a chip as Android's click, which said the
  // state the chip had ("off") before the language and its new state ("on") whenever the app was a
  // moment slow. It comes as the chip's "activate" action now, which Android takes for the click
  // without saying anything of it: the chip's word, then its one new state (said by Android as the
  // state changes, as before). VoiceOver has no such click (above: no action there).
  it("with TalkBack, a double tap comes as the chip's activate action: one press, one state", async () => {
    const follow = following();
    const activate = async (testID: string) => {
      await act(async () =>
        fireEvent(screen.getByTestId(testID), "accessibilityAction", {
          nativeEvent: { actionName: "activate" },
        }),
      );
      await settle(HEARD_MS);
    };
    await onDevice({ os: "android", width: 412, height: 915 }, async () => {
      await openAt("/prayers/hail-mary");
      await praying();
      await settle();
      quiet();
      for (const code of ["la", "el"]) {
        expect(screen.getByTestId(`language-${code}`).props.accessibilityActions).toEqual([
          { name: "activate" },
        ]);
      }
      await activate("language-la");
      expect(follow).toHaveBeenCalledTimes(1);
      expect(follow).toHaveBeenLastCalledWith("la");
      expect(said()).toEqual(["Latin"]);
      expect(screen.getByTestId("language-la").props.accessibilityState).toMatchObject({
        checked: true,
      });
      // Activated again: back to the reader's own, once.
      await activate("language-la");
      expect(follow).toHaveBeenCalledTimes(2);
      expect(follow).toHaveBeenLastCalledWith(null);
      expect(said()).toEqual(["Latin", "English"]);
      expect(screen.getByTestId("language-la").props.accessibilityState).toMatchObject({
        checked: false,
      });
      // Another action (none is offered) does nothing.
      await act(async () =>
        fireEvent(screen.getByTestId("language-el"), "accessibilityAction", {
          nativeEvent: { actionName: "magicTap" },
        }),
      );
      expect(follow).toHaveBeenCalledTimes(2);
      // A touch still presses it.
      await press("language-el");
      await settle(HEARD_MS);
      expect(follow).toHaveBeenLastCalledWith("el");
      expect(said()).toEqual(["Latin", "English", "Greek"]);
    });
  });

  // 1.5, round 4, round 2 (the round-4 verifier, on the Pixel and probe VG): the activate action went
  // straight to the chip's press, past Box's rule that a box pressed twice at once is pressed once.
  // Two double taps 486 ms apart said "Latin", "on", "English", "off", and left Latin off; two
  // touches so close are one press.
  it("with TalkBack, two double taps at once are one press, as two touches are", async () => {
    const follow = following();
    const activate = (testID: string) =>
      act(async () =>
        fireEvent(screen.getByTestId(testID), "accessibilityAction", {
          nativeEvent: { actionName: "activate" },
        }),
      );
    const later = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
    await onDevice({ os: "android", width: 412, height: 915 }, async () => {
      await openAt("/prayers/hail-mary");
      await praying();
      await settle();
      quiet();
      await activate("language-la");
      await later(486);
      await activate("language-la");
      await settle(HEARD_MS);
      expect(follow.mock.calls).toEqual([["la"]]);
      expect(said()).toEqual(["Latin"]);
      expect(screen.getByTestId("language-la").props.accessibilityState).toMatchObject({
        checked: true,
      });
      // A moment later it is a new press: back to the reader's own.
      await activate("language-la");
      await settle(HEARD_MS);
      expect(follow.mock.calls).toEqual([["la"], [null]]);
      expect(said()).toEqual(["Latin", "English"]);
      // A touch and a double tap at once are one press too.
      await press("language-el");
      await later(100);
      await activate("language-el");
      await settle(HEARD_MS);
      expect(follow.mock.calls).toEqual([["la"], [null], ["el"]]);
      expect(said()).toEqual(["Latin", "English", "Greek"]);
      expect(screen.getByTestId("language-el").props.accessibilityState).toMatchObject({
        checked: true,
      });
    });
  });

  it("in Spanish, in Spanish", async () => {
    following(() => ({ note: note(1, "wait") }));
    await act(async () => useSettings.setState({ locale: "es" }));
    await openAt("/prayers/hail-mary");
    await praying();
    await settle();
    quiet();
    await press("language-la");
    await settle(HEARD_MS);
    expect(said()).toEqual([
      "Latín",
      translatorFor("es")("prayAlong.languageWait", { language: "latín", current: "inglés" }),
    ]);
  });
});

describe("changed away from the prayer's page (PA-8)", () => {
  it("the Now praying bar shows what became of it, and the screen reader hears it once", async () => {
    following((chosen) => ({ note: chosen ? note(1, "wait", chosen) : null }));
    await openAt("/saved/prayers-devotions");
    await praying();
    await settle();
    quiet();
    // Profile's Prayer language, or the account from another device: no chip on this page.
    await act(async () => useSettings.setState({ prayerLanguage: "la" }));
    await settle(HEARD_MS);
    const bar = screen.getAllByTestId("now-praying").at(-1)!;
    expect(bar.props.accessibilityLabel).toBe(`Now praying, Hail Mary, praying. ${WAIT}`);
    const drawn = screen.getAllByTestId("now-praying-note", { includeHiddenElements: true });
    expect(drawn.at(-1)).toHaveTextContent(WAIT);
    expect(said()).toEqual([WAIT]);
    // Standing a while: never said again.
    await settle(HEARD_MS);
    expect(said()).toEqual([WAIT]);
    // Here: the words change where they stand.
    await act(async () => usePlayer.setState({ note: note(2, "now") }));
    await settle(HEARD_MS);
    const NOW = t("prayAlong.languageNow", { language: "Latin" });
    expect(said()).toEqual([WAIT, NOW]);
    expect(screen.getAllByTestId("now-praying").at(-1)!.props.accessibilityLabel).toBe(
      `Now praying, Hail Mary, praying. ${NOW}`,
    );
  });

  it("each word is known once it has been said, not before (the iOS 26 accessory's name lets 'now' go then; 1.5 polish)", async () => {
    following((chosen) => ({ note: chosen ? note(1, "wait", chosen) : null }));
    await act(async () => useLanguageNoteHeard.setState({ note: null }));
    await openAt("/saved/prayers-devotions");
    await praying();
    await settle();
    quiet();
    await act(async () => useSettings.setState({ prayerLanguage: "la" }));
    expect(useLanguageNoteHeard.getState().note).toBeNull();
    await settle(HEARD_MS);
    expect(said()).toEqual([WAIT]);
    expect(useLanguageNoteHeard.getState().note).toBe(usePlayer.getState().note);
    // Long enough for those words to have been heard.
    await settle(HEARD_MS);
    const now = note(2, "now");
    await act(async () => usePlayer.setState({ note: now }));
    expect(useLanguageNoteHeard.getState().note).not.toBe(now);
    await settle(HEARD_MS);
    expect(said()).toEqual([WAIT, t("prayAlong.languageNow", { language: "Latin" })]);
    expect(useLanguageNoteHeard.getState().note).toBe(now);
  });
});

describe("with the real player (PA-3)", () => {
  const playlist = (lang: string): Playlist => ({
    title: "Hail Mary",
    album: null,
    lang,
    voice: "female",
    rate: 1,
    total: 1,
    ready: 1,
    missing: 0,
    items: [
      {
        type: "clip",
        url: `https://etviafidei.com/api/pray-along/clip/${lang}-1?v=1`,
        ready: true,
      },
    ],
  });

  it("the Latina chip pressed while it is prayed asks for the prayer in Latin", async () => {
    const asked: Record<string, unknown>[] = [];
    const website = api.getApiClient;
    jest.spyOn(api, "getApiClient").mockImplementation(() => {
      const client = website();
      const get = async (path: string, opts: { query?: Record<string, unknown> } = {}) => {
        if (path !== "/pray-along") return client.get(path, opts);
        asked.push(opts.query ?? {});
        const lang = (opts.query?.chosen as string | undefined) ?? "en";
        return { data: playlist(lang), source: "network", stale: false };
      };
      return { ...client, get } as never;
    });
    await openAt("/prayers/hail-mary");
    await press("pray-along-main");
    await settle();
    expect(getPlayer().state).toMatchObject({ key: KEY, state: "playing", chosen: null });
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toHaveProperty("chosen", expect.anything());
    await press("language-la");
    await settle(HEARD_MS);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatchObject({ kind: "prayer", slug: "hail-mary", chosen: "la" });
    // The same prayer for its button, Now praying and Magic Tap.
    expect(getPlayer().state).toMatchObject({ key: KEY, state: "playing", chosen: "la" });
    await act(async () => getPlayer().stop());
  });
});
