/**
 * Now praying (DESIGN-1.1 §4.7): when the global mini-player shows, what it says and does,
 * and Magic Tap on the root, the element and the in-page player. Each test fails on 854fe4ed.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { targetKey, usePlayer, type PlayerState, type PrayAlongTarget } from "@/audio";
import { magicTapProps, togglePrayAlong } from "@/audio/magicTap";
import {
  noteOrigin,
  nowPrayingVisible,
  originFor,
  pathForTarget,
  registerOnScreen,
  targetFromKey,
  useNowPrayingStore,
} from "@/audio/nowPraying";
import { useLanguageNoteHeard } from "@/audio/PrayAlongVoice";
import { languageNoteWords } from "@/audio/words";
import { NowPraying, PrayAlongPlayer } from "@/components";
import { roundSide } from "@/components/Boxes";
import {
  accessoryNote,
  nowPrayingLabel,
  nowPrayingNote,
  nowPrayingPart,
} from "@/components/NowPraying";
import { translatorFor } from "@/i18n";
import { useSettings } from "@/store/settings";

const mockPlayer = {
  start: jest.fn(async () => undefined),
  pause: jest.fn(),
  resume: jest.fn(),
  stop: jest.fn(),
  setRate: jest.fn(),
};
jest.mock("@/audio", () => ({
  ...jest.requireActual("@/audio"),
  getPlayer: () => mockPlayer,
}));
const mockRouter = {
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
/** Where the iOS 26 tab bar puts its accessory: regular, or inline (the tab bar minimized). */
let mockPlacement: "regular" | "inline" = "regular";
jest.mock("expo-router/native-tabs", () => ({
  NativeTabs: { BottomAccessory: { usePlacement: () => mockPlacement } },
}));
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    useSegments: () => ["(tabs)", "(calendar)", "calendar"],
    useRouter: () => mockRouter,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const HAIL_MARY = { kind: "prayer" as const, slug: "hail-mary" };
const KEY = targetKey(HAIL_MARY);
const action = (name: string) => ({ nativeEvent: { actionName: name } }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  usePlayer.setState({
    key: null,
    state: "idle",
    title: "",
    error: null,
    otherVoice: false,
    note: null,
  });
  useNowPrayingStore.setState({ onScreen: {}, origin: null });
  useLanguageNoteHeard.setState({ note: null });
});

describe("when the mini-player shows", () => {
  const states: PlayerState[] = [
    "idle",
    "preparing",
    "playing",
    "waiting",
    "paused",
    "finished",
    "stopped",
    "error",
  ];
  it.each(states)("%s, with its page on screen or not", (state) => {
    const under = ["preparing", "playing", "waiting", "paused"].includes(state);
    expect(nowPrayingVisible({ key: KEY, state }, {})).toBe(under);
    expect(nowPrayingVisible({ key: KEY, state }, { [KEY]: 1 })).toBe(false);
    // Another prayer's page on screen does not hide it.
    expect(nowPrayingVisible({ key: KEY, state }, { "prayer|our-father|||": 1 })).toBe(under);
  });

  it("never without a prayer", () => {
    expect(nowPrayingVisible({ key: null, state: "playing" }, {})).toBe(false);
  });

  it("a page's players are counted: the page is on screen until the last one leaves", () => {
    const a = registerOnScreen(KEY);
    const b = registerOnScreen(KEY);
    a();
    a();
    expect(useNowPrayingStore.getState().onScreen[KEY]).toBe(1);
    b();
    expect(useNowPrayingStore.getState().onScreen[KEY]).toBeUndefined();
  });
});

describe("which page it opens", () => {
  it("each kind of prayer opens its own page; the Rosary its guide", () => {
    expect(pathForTarget(HAIL_MARY)).toBe("/prayers/hail-mary");
    expect(pathForTarget({ kind: "novena", slug: "divine-mercy-novena", day: 3 })).toBe(
      "/novenas/divine-mercy-novena",
    );
    expect(pathForTarget({ kind: "guide", slug: "how-to-pray-the-rosary", set: "joyful" })).toBe(
      "/guides/how-to-pray-the-rosary",
    );
    expect(pathForTarget({ kind: "rosary", set: "joyful" })).toBe("/guides/how-to-pray-the-rosary");
    expect(targetFromKey(targetKey({ kind: "novena", slug: "n", day: 2 }))).toEqual({
      kind: "novena",
      slug: "n",
      day: 2,
      set: undefined,
    });
  });

  it("the page it was started from wins (a guide's prayer opens the guide)", () => {
    noteOrigin(KEY, "/guides/how-to-pray-the-rosary");
    expect(originFor(KEY)).toBe("/guides/how-to-pray-the-rosary");
    expect(originFor(targetKey({ kind: "prayer", slug: "our-father" }))).toBe(
      "/prayers/our-father",
    );
  });
});

describe("the mini-player", () => {
  async function showBar() {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NowPraying placement="bar" />
      </SafeAreaProvider>,
    );
  }

  it("draws nothing while idle", async () => {
    await showBar();
    expect(screen.queryByTestId("now-praying")).toBeNull();
  });

  it("is one element: 'Now praying, Hail Mary, praying', with Pause, Stop and Open prayer", async () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary" });
    await showBar();
    const el = screen.getByTestId("now-praying");
    expect(el.props.accessible).toBe(true);
    expect(el.props.accessibilityLabel).toBe("Now praying, Hail Mary, praying");
    const names = (el.props.accessibilityActions as { name: string; label?: string }[]).map(
      (a) => a.label ?? a.name,
    );
    expect(names).toEqual(["Open prayer", "Pause", "Stop", "Open prayer", "magicTap"]);
    // The drawn buttons are for touch; the screen reader has the element and its actions.
    // (1.5.1 round 2: on iOS they carry no identifier either.)
    expect(screen.queryByTestId("now-praying-toggle", { includeHiddenElements: true })).toBeNull();
  });

  it("its actions pause, resume and stop; a double tap opens the prayer in Explore", async () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary" });
    await showBar();
    const el = screen.getByTestId("now-praying");
    await act(async () => el.props.onAccessibilityAction(action("toggle")));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    await act(async () => usePlayer.setState({ state: "paused" }));
    const paused = screen.getByTestId("now-praying");
    expect(paused.props.accessibilityLabel).toBe("Now praying, Hail Mary, paused");
    expect(paused.props.accessibilityActions[1].label).toBe("Resume");
    await act(async () => paused.props.onAccessibilityAction(action("magicTap")));
    expect(mockPlayer.resume).toHaveBeenCalledTimes(1);
    await act(async () => paused.props.onAccessibilityAction(action("stop")));
    expect(mockPlayer.stop).toHaveBeenCalledTimes(1);
    await act(async () => paused.props.onAccessibilityAction(action("activate")));
    expect(mockRouter.navigate).toHaveBeenCalledWith("/(tabs)/(explore)/prayers/hail-mary", {
      withAnchor: true,
    });
  });

  it("a tap on the drawn title opens the prayer too", async () => {
    usePlayer.setState({ key: KEY, state: "preparing", title: "Hail Mary" });
    await showBar();
    await fireEvent.press(screen.getByText("Hail Mary", { includeHiddenElements: true }));
    expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
  });
});

describe("what became of the prayer's language, in the mini-player (PA-8)", () => {
  const t = translatorFor("en");
  const WAIT_NOTE = { n: 1, kind: "wait" as const, language: "la", current: "en" };
  const WAIT =
    "The Latin audio is being prepared. Until it is ready, the prayer goes on in English.";
  const placed = (placement: "accessory" | "bar") =>
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NowPraying placement={placement} />
      </SafeAreaProvider>,
    );
  afterEach(() => void (mockPlacement = "regular"));

  it("the same words as under the prayer's boxes, while it is under way", () => {
    for (const state of ["playing", "waiting", "paused"] as const) {
      expect(nowPrayingNote(t, state, WAIT_NOTE)).toBe(WAIT);
    }
    for (const state of ["idle", "preparing", "finished", "stopped", "error"] as const) {
      expect(nowPrayingNote(t, state, WAIT_NOTE)).toBe("");
    }
    expect(nowPrayingNote(t, "playing", null)).toBe("");
    expect(nowPrayingLabel(t, "Hail Mary", "paused", WAIT)).toBe(
      `Now praying, Hail Mary, paused. ${WAIT}`,
    );
    expect(nowPrayingLabel(t, "Hail Mary", "paused")).toBe("Now praying, Hail Mary, paused");
  });

  it("the bar shows it on a line of its own under the state, and its one name ends with it", async () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary", note: WAIT_NOTE });
    await placed("bar");
    const el = screen.getByTestId("now-praying");
    expect(el.props.accessibilityLabel).toBe(`Now praying, Hail Mary, praying. ${WAIT}`);
    // Drawn for the eye; the screen reader has it in the element's name (never a second stop).
    expect(screen.queryByTestId("now-praying-note")).toBeNull();
    const note = screen.getByTestId("now-praying-note", { includeHiddenElements: true });
    expect(note).toHaveTextContent(WAIT);
    expect(note.props.numberOfLines).toBe(3);
    expect(screen.getByText("Praying", { includeHiddenElements: true })).toBeTruthy();
    // Here now: the words change; nothing told, nothing drawn.
    const now = { n: 2, kind: "now" as const, language: "la", current: "la" };
    await act(async () => usePlayer.setState({ note: now }));
    expect(screen.getByTestId("now-praying").props.accessibilityLabel).toBe(
      "Now praying, Hail Mary, praying. The prayer now goes on in Latin.",
    );
    await act(async () => usePlayer.setState({ note: null }));
    expect(screen.getByTestId("now-praying").props.accessibilityLabel).toBe(
      "Now praying, Hail Mary, praying",
    );
    expect(screen.queryByTestId("now-praying-note", { includeHiddenElements: true })).toBeNull();
  });

  it("the iOS 26 accessory shows it in place of the state; minimized, only its name has it", async () => {
    usePlayer.setState({ key: KEY, state: "paused", title: "Hail Mary", note: WAIT_NOTE });
    await placed("accessory");
    const note = screen.getByTestId("now-praying-note", { includeHiddenElements: true });
    expect(note).toHaveTextContent(WAIT);
    expect(note.props.numberOfLines).toBe(1);
    expect(screen.queryByText("Paused", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("now-praying").props.accessibilityLabel).toBe(
      `Now praying, Hail Mary, paused. ${WAIT}`,
    );
    await screen.unmount();
    mockPlacement = "inline";
    await placed("accessory");
    expect(screen.queryByTestId("now-praying-note", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("now-praying").props.accessibilityLabel).toBe(
      `Now praying, Hail Mary, paused. ${WAIT}`,
    );
  });

  // 1.5 polish: a "now" note once stood in the accessory in place of the state for the rest of
  // the prayer, so "Praying" or "Paused" was never drawn again there.
  const NOW_NOTE = { n: 2, kind: "now" as const, language: "la", current: "la" };
  const NOW = "The prayer now goes on in Latin.";

  it("the accessory draws a note only while it explains why; once it is 'now', the state again (1.5 polish)", () => {
    for (const kind of ["wait", "none", "offline", "noAnswer"] as const) {
      for (const heard of [false, true]) {
        expect(accessoryNote("Why.", { kind }, heard)).toEqual({ drawn: "Why.", spoken: "Why." });
      }
    }
    expect(accessoryNote(NOW, NOW_NOTE, false)).toEqual({ drawn: "", spoken: NOW });
    expect(accessoryNote(NOW, NOW_NOTE, true)).toEqual({ drawn: "", spoken: "" });
    expect(accessoryNote("", null, false)).toEqual({ drawn: "", spoken: "" });
    expect(accessoryNote("", NOW_NOTE, false)).toEqual({ drawn: "", spoken: "" });
  });

  it("in the accessory, 'now' gives the state's line back, and its one name keeps 'now' until it is heard (1.5 polish)", async () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary", note: WAIT_NOTE });
    await placed("accessory");
    const el = () => screen.getByTestId("now-praying");
    expect(screen.queryByText("Praying", { includeHiddenElements: true })).toBeNull();
    await act(async () => usePlayer.setState({ note: NOW_NOTE }));
    expect(screen.getByText("Praying", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId("now-praying-note", { includeHiddenElements: true })).toBeNull();
    // Not said yet: the one name ends with it, for a reader who finds it first.
    expect(el().props.accessibilityLabel).toBe(`Now praying, Hail Mary, praying. ${NOW}`);
    // Said by PrayAlongVoice: the name is what is drawn.
    await act(async () => useLanguageNoteHeard.setState({ note: NOW_NOTE }));
    expect(el().props.accessibilityLabel).toBe("Now praying, Hail Mary, praying");
    await act(async () => usePlayer.setState({ state: "paused" }));
    expect(screen.getByText("Paused", { includeHiddenElements: true })).toBeTruthy();
    expect(el().props.accessibilityLabel).toBe("Now praying, Hail Mary, paused");
    // Still one stop for the screen reader: what is drawn is in its name, nothing of its own.
    expect(screen.queryByText("Paused")).toBeNull();
    expect(screen.getAllByTestId("now-praying")).toHaveLength(1);
    // Minimized, the same name.
    await screen.unmount();
    mockPlacement = "inline";
    await act(async () => useLanguageNoteHeard.setState({ note: null }));
    await placed("accessory");
    expect(el().props.accessibilityLabel).toBe(`Now praying, Hail Mary, paused. ${NOW}`);
    await act(async () => useLanguageNoteHeard.setState({ note: NOW_NOTE }));
    expect(el().props.accessibilityLabel).toBe("Now praying, Hail Mary, paused");
  });

  it("the bar keeps its note line and its name, 'now' too, heard or not (1.5 polish)", async () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary", note: NOW_NOTE });
    await act(async () => useLanguageNoteHeard.setState({ note: NOW_NOTE }));
    await placed("bar");
    expect(screen.getByTestId("now-praying").props.accessibilityLabel).toBe(
      `Now praying, Hail Mary, praying. ${NOW}`,
    );
    expect(
      screen.getByTestId("now-praying-note", { includeHiddenElements: true }),
    ).toHaveTextContent(NOW);
    expect(screen.getByText("Praying", { includeHiddenElements: true })).toBeTruthy();
  });

  it("its name and the note are two sentences in the reader's language: Chinese ends the first with 。 (1.5 polish)", () => {
    const zh = translatorFor("zh");
    const words = nowPrayingNote(zh, "playing", WAIT_NOTE);
    expect(words).toMatch(/\S/);
    const name = nowPrayingLabel(zh, "Hail Mary", "playing");
    expect(nowPrayingLabel(zh, "Hail Mary", "playing", words)).toBe(`${name}。${words}`);
    expect(nowPrayingLabel(zh, "Hail Mary", "playing", words)).not.toContain(". ");
    const ko = translatorFor("ko");
    const koWords = nowPrayingNote(ko, "playing", WAIT_NOTE);
    expect(nowPrayingLabel(ko, "Hail Mary", "playing", koWords)).toBe(
      `${nowPrayingLabel(ko, "Hail Mary", "playing")}. ${koWords}`,
    );
  });

  // 1.5 round 6 (the round-5 verifier, Pixel): a note put right while the prayer plays (offline,
  // then the website answers that its Latin is being made) changed the bar's name, and TalkBack
  // resting on it said the whole new name over the prayer.
  const OFFLINE = { kind: "offline" as const, language: "la", current: "en" };
  const NONE = { n: 1, kind: "none" as const, language: "la", current: "en" };
  const OFFLINE_WORDS = languageNoteWords(t, OFFLINE);
  const NONE_WORDS = languageNoteWords(t, NONE);

  it("a note put right while the prayer plays: the bar draws the words put right, its name keeps the words told until it pauses (1.5 round 6)", async () => {
    usePlayer.setState({
      key: KEY,
      state: "playing",
      title: "Hail Mary",
      note: { ...OFFLINE, n: 1 },
    });
    await placed("bar");
    const name = () => screen.getByTestId("now-praying").props.accessibilityLabel;
    expect(name()).toBe(`Now praying, Hail Mary, praying. ${OFFLINE_WORDS}`);
    await act(async () => usePlayer.setState({ note: { ...NONE, named: OFFLINE } }));
    // The eye reads the words put right; the one element's name is as it was (nothing new to say).
    expect(
      screen.getByTestId("now-praying-note", { includeHiddenElements: true }),
    ).toHaveTextContent(NONE_WORDS);
    expect(name()).toBe(`Now praying, Hail Mary, praying. ${OFFLINE_WORDS}`);
    // Paused (the engine drops `named` then): the name follows, nothing is prayed over.
    await act(async () => usePlayer.setState({ state: "paused", note: NONE }));
    expect(name()).toBe(`Now praying, Hail Mary, paused. ${NONE_WORDS}`);
    // In the iOS 26 accessory too.
    await screen.unmount();
    usePlayer.setState({ state: "playing", note: { ...NONE, named: OFFLINE } });
    await placed("accessory");
    expect(
      screen.getByTestId("now-praying-note", { includeHiddenElements: true }),
    ).toHaveTextContent(NONE_WORDS);
    expect(name()).toBe(`Now praying, Hail Mary, praying. ${OFFLINE_WORDS}`);
  });
});

describe("Magic Tap", () => {
  it("is offered only while a prayer is under way (the system keeps it otherwise)", () => {
    expect(magicTapProps(false)).toEqual({});
    expect(magicTapProps(true).accessibilityActions).toEqual([{ name: "magicTap" }]);
  });

  it("pauses, then resumes; does nothing when nothing is prayed", () => {
    usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary" });
    magicTapProps(true).onAccessibilityAction?.(action("magicTap"));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    usePlayer.setState({ state: "paused" });
    expect(togglePrayAlong()).toBe(true);
    expect(mockPlayer.resume).toHaveBeenCalledTimes(1);
    usePlayer.setState({ state: "finished" });
    expect(togglePrayAlong()).toBe(false);
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
  });

  it("the in-page player carries it while its prayer is under way", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PrayAlongPlayer target={HAIL_MARY} title="Hail Mary" />
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId("pray-along").props.accessibilityActions).toBeUndefined();
    await act(async () => usePlayer.setState({ key: KEY, state: "playing", title: "Hail Mary" }));
    const player = screen.getByTestId("pray-along");
    expect(player.props.accessibilityActions).toEqual([{ name: "magicTap" }]);
    await act(async () => player.props.onAccessibilityAction(action("magicTap")));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
  });
});

describe("the in-page player", () => {
  it("tells the app its prayer is on screen, so the mini-player is not drawn twice", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PrayAlongPlayer target={HAIL_MARY} title="Hail Mary" path="/prayers/hail-mary" />
      </SafeAreaProvider>,
    );
    expect(useNowPrayingStore.getState().onScreen[KEY]).toBe(1);
    await fireEvent.press(screen.getByRole("button", { name: "Pray along: Hail Mary" }));
    expect(mockPlayer.start).toHaveBeenCalledWith(HAIL_MARY, "Hail Mary", 1);
    expect(useNowPrayingStore.getState().origin).toEqual({
      key: KEY,
      path: "/prayers/hail-mary",
    });
    expect(
      nowPrayingVisible({ key: KEY, state: "playing" }, useNowPrayingStore.getState().onScreen),
    ).toBe(false);
  });

  // 1.5: every page's Pray along (a prayer, a novena's day, a Rosary set, Explore's and Today's
  // prayer of the day) starts here, in the reader's Latin or Greek.
  it.each<[PrayAlongTarget, string | null, PrayAlongTarget]>([
    [HAIL_MARY, "la", { ...HAIL_MARY, chosen: "la" }],
    [
      { kind: "novena", slug: "divine-mercy-novena", day: 3 },
      "el",
      { kind: "novena", slug: "divine-mercy-novena", day: 3, chosen: "el" },
    ],
    [
      { kind: "rosary", slug: "how-to-pray-the-rosary", set: "joyful" },
      "la",
      { kind: "rosary", slug: "how-to-pray-the-rosary", set: "joyful", chosen: "la" },
    ],
    [
      { kind: "guide", slug: "examination-of-conscience" },
      "el",
      { kind: "guide", slug: "examination-of-conscience", chosen: "el" },
    ],
    [HAIL_MARY, "pl", HAIL_MARY],
    [HAIL_MARY, null, HAIL_MARY],
  ])("asks for %o in the reader's prayer language (%s)", async (target, language, asked) => {
    useSettings.setState({ prayerLanguage: language as never });
    try {
      await render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <PrayAlongPlayer target={target} title="A prayer" />
        </SafeAreaProvider>,
      );
      await fireEvent.press(screen.getByTestId("pray-along-main"));
      expect(mockPlayer.start).toHaveBeenCalledWith(asked, "A prayer", 1);
      const [sent] = mockPlayer.start.mock.calls[0] as unknown as [PrayAlongTarget];
      expect("chosen" in sent).toBe("chosen" in asked);
      // The page knows it as the same prayer, whatever its language.
      expect(useNowPrayingStore.getState().onScreen[targetKey(target)]).toBe(1);
    } finally {
      useSettings.setState({ prayerLanguage: null });
    }
  });

  it("the website's round megaphone while idle; Pause or Resume with a round Stop while praying", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PrayAlongPlayer target={HAIL_MARY} title="Hail Mary" />
      </SafeAreaProvider>,
    );
    const idle = screen.getByTestId("pray-along-main");
    expect(idle.props.accessibilityLabel).toBe("Pray along: Hail Mary");
    // An icon alone in a circle: its name is only spoken. As tall as a box of one line beside it at
    // the text size (React Native's test window has a font scale of 2: 18 × 2 + 14), round 5.
    expect(StyleSheet.flatten(idle.props.style)).toMatchObject({
      width: 50,
      height: 50,
      borderRadius: 999,
    });
    expect(screen.queryByTestId("pray-along-stop")).toBeNull();
    expect(screen.getByRole("button", { name: "Voice and speed, 1×" })).toBeTruthy();
    await act(async () => usePlayer.setState({ key: KEY, state: "paused", title: "Hail Mary" }));
    expect(screen.getByTestId("pray-along-main").props.accessibilityLabel).toBe(
      "Resume praying along: Hail Mary",
    );
    expect(screen.getByTestId("pray-along-stop").props.accessibilityLabel).toBe(
      "Stop praying along: Hail Mary",
    );
    // The state in words under the boxes, for the eye (the screen reader hears it said).
    expect(
      screen.getByTestId("pray-along-status", { includeHiddenElements: true }),
    ).toHaveTextContent("Paused.");
  });

  it("Voice and speed open in a sheet that closes with the escape gesture", async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PrayAlongPlayer target={HAIL_MARY} title="Hail Mary" />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Voice and speed, 1×" }));
    const sheet = screen.getByTestId("pray-along-sheet");
    expect(screen.getByLabelText("Speed").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByLabelText("Voice").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("button", { name: "1×" })).toBeSelected();
    await act(async () => sheet.props.onAccessibilityEscape());
    expect(screen.queryByTestId("pray-along-sheet")).toBeNull();
  });
});

// 1.5 round 5 (iPad F8): at the largest text sizes the round megaphone stayed 44 pt beside 1x,
// Share and Saved at 78 pt. It is as tall as a box with one line of words beside it (18 pt line,
// 6 pt above and below, a 1 pt edge), and never under the least target.
describe("the round boxes grow with the text (1.5, round 5)", () => {
  it.each([
    ["iOS, usual size", 44, 1, 44],
    ["iOS, smaller than usual", 44, 0.82, 44],
    ["iOS, AX5 (the iPad's 78 pt boxes)", 44, 3.571, 78],
    ["iOS, 200 %", 44, 2, 50],
    ["Android, usual size", 48, 1, 48],
    ["Android, 200 %", 48, 2, 50],
  ])("%s", (_how, minTarget, fontScale, side) => {
    expect(roundSide(minTarget, fontScale)).toBe(side);
  });
});

describe("its parts are no elements of their own, wherever it is hosted (1.5.1: iPhone r7 nit 7, r8 finding 2; round 2, iPhone finding 2)", () => {
  const t = translatorFor("en");
  const IDS = ["now-praying-open", "now-praying-toggle", "now-praying-stop"];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Platform } = require("react-native") as typeof import("react-native");
  const was = Platform.OS;
  const setOS = (os: string) =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  const placed = (placement: "accessory" | "bar") =>
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NowPraying placement={placement} />
      </SafeAreaProvider>,
    );
  afterEach(() => {
    mockPlacement = "regular";
    setOS(was);
  });
  /** What a part is given, without what it leaves as it was (undefined). */
  const defined = (o: object) =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  type Host = { props: Record<string, unknown>; children?: unknown[] };
  /** The drawn parts (focusable for touch and keyboards), in the order they are drawn. */
  const drawnParts = () => {
    const found: Host[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n !== "object") return;
      const el = n as Host;
      if (el.props?.focusable === true) found.push(el);
      for (const c of el.children ?? []) walk(c);
    };
    walk(screen.root);
    return found;
  };

  it("nowPrayingPart: iOS no element, hidden, no identifier; Android off TalkBack, its id kept", () => {
    const hidden = {
      importantForAccessibility: "no-hide-descendants",
      accessibilityElementsHidden: true,
    };
    for (const id of IDS) {
      expect(nowPrayingPart(id, "ios")).toEqual({
        ...hidden,
        testID: undefined,
        accessible: false,
      });
      expect(nowPrayingPart(id, "android")).toEqual({
        ...hidden,
        testID: id,
        accessible: undefined,
      });
    }
  });

  it.each([
    ["bar", "regular"],
    ["accessory", "regular"],
    ["accessory", "inline"],
  ] as const)(
    "%s (%s), iOS and Android: one named button with its actions; each drawn part hidden on itself",
    async (placement, look) => {
      mockPlacement = look;
      for (const os of ["ios", "android"] as const) {
        setOS(os);
        for (const state of ["playing", "paused"] as const) {
          usePlayer.setState({ key: KEY, state, title: "Hail Mary" });
          const view = await placed(placement);
          const el = screen.getByTestId("now-praying");
          expect(el.props).toMatchObject({ accessible: true, accessibilityRole: "button" });
          expect(el.props.accessibilityLabel).toBe(
            `Now praying, Hail Mary, ${state === "paused" ? "paused" : "praying"}`,
          );
          const named = (el.props.accessibilityActions as { name: string; label?: string }[])
            .filter((a) => a.label)
            .map((a) => [a.name, a.label]);
          expect(named).toEqual([
            ["activate", t("player.openPrayer")],
            ["toggle", t(state === "paused" ? "prayAlong.resumeShort" : "prayAlong.pauseShort")],
            ["stop", t("prayAlong.stopShort")],
            ["open", t("player.openPrayer")],
          ]);
          // The title, Pause and Stop (the inline copy draws no Stop), each hidden on itself.
          const parts = drawnParts();
          expect(parts).toHaveLength(look === "inline" ? 2 : 3);
          parts.forEach((part, n) =>
            expect(part.props).toMatchObject({
              ...defined(nowPrayingPart(IDS[n]!, os)),
              importantForAccessibility: "no-hide-descendants",
              accessibilityElementsHidden: true,
            }),
          );
          if (os === "ios") {
            // No identifier: XCUITest listed every part that had one as an unnamed "Other".
            for (const part of parts) expect(part.props.accessible).toBe(false);
            for (const id of IDS) {
              expect(screen.queryByTestId(id, { includeHiddenElements: true })).toBeNull();
            }
          } else {
            for (const part of parts) expect(IDS).toContain(part.props.testID);
          }
          // What is drawn is unchanged: the touch targets keep their 44 pt.
          const box = StyleSheet.flatten(parts[1]!.props.style as never) as {
            width?: number;
            height?: number;
          };
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          await view.unmount();
        }
      }
    },
  );
});

describe("after an action chosen from TalkBack's actions menu (1.5.1 round 2 F2; round 4 R2-2 to R2-4)", () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const a11y = require("@/a11y") as typeof import("@/a11y");
  const front = require("@/a11y/returnFocus") as typeof import("@/a11y/returnFocus");
  const voice = require("@/a11y/voice") as typeof import("@/a11y/voice");
  const heard = require("@/a11y/heard") as typeof import("@/a11y/heard");
  const magic = require("@/audio/magicTap") as typeof import("@/audio/magicTap");
  const { CAME_DRAWN_MS } = require("@/a11y/naming") as typeof import("@/a11y/naming");
  const { AccessibilityInfo, Platform } = require("react-native") as typeof import("react-native");
  const { useGoingOn } =
    require("@/components/NowPraying") as typeof import("@/components/NowPraying");
  /* eslint-enable @typescript-eslint/no-require-imports */
  const was = Platform.OS;
  const setOS = (os: string) =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  const en = translatorFor("en");
  let wordFirst: jest.SpyInstance;
  let goOnLater: jest.SpyInstance;
  let onBar: jest.SpyInstance;
  let toggled: jest.SpyInstance;
  let focusHeading: jest.Mock;
  let letGoOn: jest.Mock;
  beforeEach(() => {
    Object.values(mockPlayer).forEach((f) => f.mockClear());
    focusHeading = jest.fn(() => () => undefined);
    letGoOn = jest.fn();
    jest.spyOn(front, "pageInFront").mockReturnValue({ focusHeading } as never);
    onBar = jest.spyOn(a11y, "focusScreenReaderOn").mockReturnValue(() => undefined);
    wordFirst = jest.spyOn(a11y, "wordThenMove").mockReturnValue(() => undefined);
    goOnLater = jest.spyOn(a11y, "goOnAfterActionsMenu").mockReturnValue(letGoOn);
    toggled = jest.spyOn(magic, "togglePrayAlong").mockReturnValue(true);
  });
  afterEach(() => {
    setOS(was);
    jest.restoreAllMocks();
    jest.useRealTimers();
    useGoingOn.setState({ key: null });
  });
  const bar = async (state: PlayerState) => {
    usePlayer.setState({ key: KEY, state, title: "Hail Mary" });
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <NowPraying placement="bar" />
      </SafeAreaProvider>,
    );
    return screen.getByTestId("now-praying");
  };
  const choose = async (name: string) =>
    act(async () => screen.getByTestId("now-praying").props.onAccessibilityAction(action(name)));
  const named = () => screen.getByTestId("now-praying").props.accessibilityLabel as string;

  it("wordThenMove: the word waits until the menu has gone and is said alone; the move once it has been heard", async () => {
    wordFirst.mockRestore();
    setOS("android");
    jest.useFakeTimers();
    heard.forgetWhatWasSaid();
    const told = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    const cancel = jest.fn();
    const move = jest.fn(() => cancel);
    const off = a11y.wordThenMove(move);
    voice.say("Paused."); // as the prayer's voice does when it is paused
    await jest.advanceTimersByTimeAsync(a11y.ACTIONS_MENU_ANDROID_MS - 1);
    expect(told).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(told).toHaveBeenCalledWith("Paused.");
    await jest.advanceTimersByTimeAsync(heard.spokenMs("Paused.") - 1);
    expect(move).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(2);
    expect(move).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalledWith(CAME_DRAWN_MS);
    off();
    expect(cancel).toHaveBeenCalled();
  });

  it("goOnAfterActionsMenu: back on the element once the menu has gone; on once its name and role are heard; never once given up", async () => {
    goOnLater.mockRestore();
    jest.useFakeTimers();
    heard.forgetWhatWasSaid();
    const sent = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => undefined);
    const node = { bar: true } as never;
    const name = "Now praying, Hail Mary, praying. Open prayer";
    const goOn = jest.fn();
    a11y.goOnAfterActionsMenu(() => node, name, goOn);
    await jest.advanceTimersByTimeAsync(a11y.ACTIONS_MENU_ANDROID_MS - 1);
    expect(sent).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(sent).toHaveBeenCalledWith(node, "focus");
    await jest.advanceTimersByTimeAsync(heard.spokenMs(name));
    expect(goOn).not.toHaveBeenCalled(); // its role is said after its name
    await jest.advanceTimersByTimeAsync(1000);
    expect(goOn).toHaveBeenCalledTimes(1);
    const later = jest.fn();
    a11y.goOnAfterActionsMenu(() => node, name, later)();
    await jest.advanceTimersByTimeAsync(20_000);
    expect(later).not.toHaveBeenCalled();
  });

  it("Android, Pause: paused at once; the word first, then back on the bar", async () => {
    setOS("android");
    await bar("playing");
    await choose("toggle");
    expect(toggled).toHaveBeenCalledTimes(1);
    expect(goOnLater).not.toHaveBeenCalled();
    expect(wordFirst).toHaveBeenCalledTimes(1);
    expect(onBar).not.toHaveBeenCalled();
    (wordFirst.mock.calls[0][0] as (ms: number) => () => void)(CAME_DRAWN_MS);
    expect(onBar).toHaveBeenCalledWith(
      expect.objectContaining({ current: expect.anything() }),
      CAME_DRAWN_MS,
    );
    expect(focusHeading).not.toHaveBeenCalled();
  });

  it('Android, Stop: stopped at once; "Stopped." first, then the page\'s heading', async () => {
    setOS("android");
    await bar("playing");
    await choose("stop");
    expect(mockPlayer.stop).toHaveBeenCalledTimes(1);
    expect(wordFirst).toHaveBeenCalledTimes(1);
    expect(focusHeading).not.toHaveBeenCalled();
    (wordFirst.mock.calls[0][0] as (ms: number) => () => void)(CAME_DRAWN_MS);
    expect(focusHeading).toHaveBeenCalledWith(CAME_DRAWN_MS);
  });

  it("Android, Resume: not at once; named as praying while TalkBack says the bar; on after it", async () => {
    setOS("android");
    await bar("paused");
    await choose("toggle");
    expect(toggled).not.toHaveBeenCalled();
    expect(wordFirst).not.toHaveBeenCalled();
    expect(goOnLater).toHaveBeenCalledTimes(1);
    const [where, name, goOn] = goOnLater.mock.calls[0] as [() => unknown, string, () => void];
    expect(where()).toBeTruthy();
    expect(name).toContain(nowPrayingLabel(en, "Hail Mary", "playing"));
    // Its name does not change as the prayer goes on (TalkBack, resting on it, would say it).
    expect(named()).toBe(nowPrayingLabel(en, "Hail Mary", "playing"));
    await act(async () => goOn());
    expect(toggled).toHaveBeenCalledTimes(1);
    expect(letGoOn).toHaveBeenCalledTimes(1);
    // (The mock player stays paused: the bar is named as it is again.)
    expect(named()).toBe(nowPrayingLabel(en, "Hail Mary", "paused"));
  });

  it("Android, while it waits: anything else becoming of the prayer lets it go; chosen again it stays paused; a magic tap goes on at once", async () => {
    setOS("android");
    await bar("paused");
    await choose("toggle");
    await act(async () => usePlayer.setState({ state: "playing" }));
    expect(letGoOn).toHaveBeenCalledTimes(1);
    await act(async () => usePlayer.setState({ state: "paused" }));
    expect(named()).toBe(nowPrayingLabel(en, "Hail Mary", "paused"));
    await choose("toggle");
    await choose("toggle");
    expect(letGoOn).toHaveBeenCalledTimes(2);
    expect(goOnLater).toHaveBeenCalledTimes(2);
    expect(toggled).not.toHaveBeenCalled();
    await choose("toggle");
    await choose("magicTap");
    expect(letGoOn).toHaveBeenCalledTimes(3);
    expect(toggled).toHaveBeenCalledTimes(1);
  });

  it("Android: the bar's props that re-parent it on Fabric stay the same, praying, paused or waiting to go on", async () => {
    setOS("android");
    const stacking = () => {
      const el = screen.getByTestId("now-praying");
      const style = (StyleSheet.flatten(el.props.style) ?? {}) as Record<string, unknown>;
      const props = el.props as Record<string, unknown>;
      const keys = [
        "pointerEvents",
        "importantForAccessibility",
        "accessibilityElementsHidden",
        "aria-hidden",
        "collapsable",
        "accessible",
        "nativeID",
        "testID",
        "accessibilityViewIsModal",
      ];
      const looks = ["opacity", "transform", "zIndex", "overflow", "elevation", "position"];
      return [keys.map((k) => props[k]), looks.map((k) => style[k])];
    };
    await bar("playing");
    const praying = stacking();
    await act(async () => usePlayer.setState({ state: "paused" }));
    expect(stacking()).toEqual(praying);
    await choose("toggle");
    expect(stacking()).toEqual(praying);
  });

  it("iOS as it was: VoiceOver stays on the bar after Pause or Resume; Stop puts it on the heading", async () => {
    setOS("ios");
    await bar("playing");
    await choose("toggle");
    expect(toggled).toHaveBeenCalledTimes(1);
    await choose("stop");
    expect(wordFirst).not.toHaveBeenCalled();
    expect(goOnLater).not.toHaveBeenCalled();
    expect(onBar).not.toHaveBeenCalled();
    expect(focusHeading).toHaveBeenCalledWith(250);
  });
});
