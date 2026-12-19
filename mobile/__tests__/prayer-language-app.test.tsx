/**
 * 1.5: Pray along in the reader's prayer language, through the whole app. The megaphone asks for
 * the prayer in the language the Latin and Greek chips chose; a chip pressed while it is prayed
 * changes the language it goes on in and nothing else (the same prayer for its button, Now praying
 * and Magic Tap); and what is said of that is heard after the chip's own word, whole and once,
 * and stays under the boxes for the screen reader to find again.
 */
import { act, screen } from "expo-router/testing-library";

import { getPlayer, targetKey, usePlayer, type LanguageNote, type PrayAlongTarget } from "@/audio";
import { LANGUAGE_NOTE_AFTER_MS } from "@/audio/PrayAlongVoice";
import { translatorFor } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";
import { listen, onDevice, openAt, press, quiet, said, settle } from "./support/app";
import { item, newSite, site } from "./support/site";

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
    await press("language-la");
    expect(follow).toHaveBeenLastCalledWith("la");
    await settle(HEARD_MS);
    // Ready at once: the chip's word, and nothing more.
    expect(said()).toEqual(["Latin"]);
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
    // Here: said once, and the line goes.
    await act(async () => usePlayer.setState({ note: note(2, "now") }));
    await settle(HEARD_MS);
    expect(said()).toEqual(["Latin", WAIT, t("prayAlong.languageNow", { language: "Latin" })]);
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
