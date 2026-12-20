/**
 * 1.5 round 7, lane polish (the final device checks of b835728c, NOTES/lanes/v1.5-device-*-final):
 * - iOS F5: the Now praying bar opens its prayer's page at the player, the screen reader on it
 *   (never on the title far above it, off screen); what the screen reader is put on is named as
 *   it is drawn then (the Language rows, Pray along after Stop, a page that has loaded).
 * - iOS F6: a reminder added after its time today first comes tomorrow (src/reminders/today.ts).
 * - Android N1: Set as my parish holds the app out of TalkBack's reach from the press itself, so
 *   the tab bar's own change is not said before the parish's name.
 * - Latin: the last English words of la.ts.
 * The bell-row margin (N2) and the removal words (F6) are in inbox-removed.test.tsx.
 */
import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";
import { AccessibilityInfo } from "react-native";

import { forgetHushes, hushedNow } from "@/a11y/hush";
import { getPlayer, targetKey, usePlayer, type PrayAlongTarget } from "@/audio";
import { noteOrigin, useNowPrayingStore } from "@/audio/nowPraying";
import { playerOf } from "@/components/Screen";
import {
  askToLandOnPlayer,
  playerAnchor,
  playerLandingAsked,
  PLAYER_LANDING_MS,
  playerLandingTaken,
} from "@/components/playerLanding";
import { translate, translatorFor } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { at, type Reminder } from "@/reminders/model";
import { dayState, madeAfterItsTime, madeAt } from "@/reminders/today";
import { useSettings } from "@/store/settings";
import {
  heardAll,
  landedOn,
  listen,
  onDevice,
  openAt,
  pressOf,
  press,
  quiet,
  said,
  settle,
} from "./support/app";
import { windowPlaces } from "./support/places";
import { hold, item, newSite, parish, site } from "./support/site";

jest.mock("@/api/index", () => jest.requireActual("./support/site").api);
jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork);

const t = translatorFor("en");
const HAIL_MARY: PrayAlongTarget = { kind: "prayer", slug: "hail-mary" };
const KEY = targetKey(HAIL_MARY);
const PAGE = {
  ...item(1),
  slug: "hail-mary",
  title: "Hail Mary",
  prayAlong: HAIL_MARY,
  body: { prayerType: "marian" },
};
const ended = {
  key: null,
  state: "idle",
  title: "",
  error: null,
  otherVoice: false,
  chosen: null,
  note: null,
} as const;

/** The preset's own mock: whether TalkBack (VoiceOver) is on, as the app asks it. */
const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;

/** What each focus move said: the element's name as it was drawn at that moment. */
let namedAt: { id: string; label: string }[] = [];
function recordNames(): void {
  namedAt = [];
  const send = AccessibilityInfo.sendAccessibilityEvent as unknown as jest.Mock;
  const heard = send.getMockImplementation();
  send.mockImplementation((node: unknown, type: string) => {
    const props = (node as { props?: { testID?: string; accessibilityLabel?: string } })?.props;
    if (type === "focus")
      namedAt.push({ id: props?.testID ?? "?", label: props?.accessibilityLabel ?? "" });
    heard?.(node, type);
  });
}
const labelOf = (testID: string) =>
  screen.getByTestId(testID, { includeHiddenElements: true }).props.accessibilityLabel as string;
const moves = () => heardAll().filter((h) => h.startsWith("focus:"));

beforeEach(async () => {
  jest.useFakeTimers();
  listen();
  recordNames();
  newSite();
  site.answers["/items/prayer/hail-mary"] = PAGE;
  playerLandingTaken();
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
    useNowPrayingStore.setState({ onScreen: {}, origin: null });
  });
});
afterEach(async () => {
  await act(async () => {
    usePlayer.setState(ended);
    useSettings.setState({ prayerLanguage: null, locale: "en", myParish: null });
  });
  reader.mockResolvedValue(false);
  forgetHushes();
  jest.restoreAllMocks();
});

describe("iOS final F5: Now praying opens its prayer at the player", () => {
  /** The prayer is prayed from its page, then another tab is in front: the bar shows. */
  async function prayedThenAway(): Promise<void> {
    await act(async () => {
      noteOrigin(KEY, "/prayers/hail-mary");
      usePlayer.setState({ key: KEY, title: "Hail Mary", state: "playing" });
    });
    await act(async () => router.navigate("/profile"));
    await settle();
  }
  const openFromBar = async () => {
    quiet();
    const bar = screen.getAllByTestId("now-praying-open", { includeHiddenElements: true }).at(-1)!;
    await act(async () => void fireEvent.press(bar));
    await settle(1500);
  };

  it.each(["ios", "android"] as const)(
    "%s: the page left scrolled to its player: the screen reader is put on the player, once, not on the title",
    (os) =>
      onDevice({ os, width: os === "ios" ? 402 : 411 }, async () => {
        const places = windowPlaces("pray-along-main", 900);
        await openAt("/prayers/hail-mary");
        await prayedThenAway();
        expect(screen.getAllByTestId("now-praying").length).toBeGreaterThan(0);
        await openFromBar();
        expect(moves()).toEqual(["focus:pray-along-main"]);
        expect(landedOn()).toBe("pray-along-main");
        // Brought into the view before the move (TalkBack takes no focus out of sight).
        expect(places.inView()).toBe(true);
        expect(labelOf("pray-along-main")).toBe("Pause praying along: Hail Mary");
        // Asked once: the next page that comes is named as any page.
        expect(playerLandingAsked()).toBeNull();
      }),
  );

  it.each(["ios", "android"] as const)(
    "%s: the page not open yet: it opens at its player once its words are there",
    (os) =>
      onDevice({ os, width: os === "ios" ? 402 : 411 }, async () => {
        windowPlaces("pray-along-main", 900);
        await openAt("/profile");
        await act(async () => {
          noteOrigin(KEY, "/prayers/hail-mary");
          usePlayer.setState({ key: KEY, title: "Hail Mary", state: "playing" });
        });
        await settle();
        await openFromBar();
        expect(moves()).toEqual(["focus:pray-along-main"]);
      }),
  );

  it("a page without that prayer's player, come back to, is named as before", async () => {
    await openAt("/profile");
    await act(async () => router.navigate("/"));
    await settle();
    await act(async () => askToLandOnPlayer(KEY));
    quiet();
    await act(async () => router.navigate("/profile"));
    await settle();
    expect(moves()).toEqual(["focus:profile-name"]);
    // Taken all the same: no later page is opened at a player.
    expect(playerLandingAsked()).toBeNull();
  });

  it("the ask is pure and short-lived: one page takes it, and it lapses", () => {
    askToLandOnPlayer(KEY);
    expect(playerLandingAsked()).toBe(KEY);
    jest.advanceTimersByTime(PLAYER_LANDING_MS + 1);
    expect(playerLandingAsked()).toBeNull();
    const box = { current: { props: { testID: "box" } } } as never;
    const anchors = new Map([[playerAnchor(KEY), box]]);
    expect(playerOf(null, anchors, true)).toBeNull();
    expect(playerOf(KEY, new Map(), false)).toBeNull();
    expect(playerOf(KEY, anchors, false)?.current).toEqual({ props: { testID: "box" } });
    // A page that comes new waits for its box: read when it is asked for.
    const later = new Map();
    const place = playerOf(KEY, later, true)!;
    expect(place.current).toBeNull();
    later.set(playerAnchor(KEY), box);
    expect(place.current).toEqual({ props: { testID: "box" } });
  });
});

describe("iOS final F5: what the screen reader is put on is named as it is drawn then", () => {
  it("Language, then Prayer language: back on each row, it says the value just chosen", async () => {
    await openAt("/profile/settings");
    const before = labelOf("language-row");
    await press("language-row");
    await settle();
    namedAt = [];
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Deutsch" })));
    await settle(1500);
    const row = namedAt.filter((n) => n.id === "language-row");
    expect(row.length).toBe(1);
    expect(row[0]!.label).toBe(labelOf("language-row"));
    expect(row[0]!.label).toContain("Deutsch");
    expect(row[0]!.label).not.toBe(before);
    const prayerBefore = labelOf("prayer-language-row");
    await press("prayer-language-row");
    await settle();
    namedAt = [];
    await act(async () =>
      fireEvent.press(
        screen.getByRole("button", { name: translate("de", "site:prayerLanguage.la") }),
      ),
    );
    await settle(1500);
    const prayerRow = namedAt.filter((n) => n.id === "prayer-language-row");
    expect(prayerRow.length).toBe(1);
    expect(prayerRow[0]!.label).toBe(labelOf("prayer-language-row"));
    expect(prayerRow[0]!.label).toContain(translate("de", "site:prayerLanguage.la"));
    expect(prayerRow[0]!.label).not.toBe(prayerBefore);
  });

  it("Stop: back on Pray along, it says Pray along, never Pause", async () => {
    jest
      .spyOn(getPlayer(), "stop")
      .mockImplementation(() => usePlayer.setState({ state: "stopped" }));
    await openAt("/prayers/hail-mary");
    await act(async () => usePlayer.setState({ key: KEY, title: "Hail Mary", state: "playing" }));
    await settle();
    namedAt = [];
    await press("pray-along-stop");
    await settle();
    expect(namedAt).toEqual([
      { id: "pray-along-main", label: t("site:prayAlong.play", { title: "Hail Mary" }) },
    ]);
  });

  it("a page that loads late: named Loading while it loads, then by its new name, never Loading again", async () => {
    site.answers["/items/prayer/saint-michael-prayer"] = {
      ...item(2),
      slug: "saint-michael-prayer",
    };
    site.failing = "server_error";
    const release = hold();
    await openAt("/prayers/saint-michael-prayer");
    expect(namedAt.at(-1)).toEqual({ id: "screen-title", label: t("site:common.loading") });
    namedAt = [];
    await release();
    await settle(60_000);
    expect(namedAt.length).toBeGreaterThan(0);
    for (const n of namedAt) expect(n.label).not.toBe(t("site:common.loading"));
    // The page's name now: why it could not be opened.
    expect(namedAt.at(-1)).toEqual({ id: "screen-title", label: t("error.title") });
  });
});

describe("Android final N1: Set as my parish says nothing before the parish's name", () => {
  const PARISH = {
    ...parish(1),
    type: "parish",
    body: { designationLabel: "Parish" },
  };
  beforeEach(() => {
    site.answers["/items/parish/saint-1"] = PARISH;
  });

  it("Android with TalkBack: out of its reach from the press itself (the tab bar's change too), then the name, then the words once", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ os: "android", width: 411 }, async () => {
      await openAt("/parishes/saint-1");
      const box = screen.getByTestId("pin-parish");
      quiet();
      let atPress = false;
      await act(async () => {
        pressOf(box)();
        // Before anything is drawn for the press: the app out of reach is drawn in the same
        // render as the My Parish tab chosen (one press, one render), never after it.
        atPress = hushedNow();
      });
      expect(atPress).toBe(true);
      await settle(1500);
      expect(hushedNow()).toBe(false);
      const first = heardAll()[0];
      expect(first?.startsWith("focus:")).toBe(true);
      expect(said().filter((s) => s === "Saint 1 is now your parish.")).toHaveLength(1);
    });
  });

  it("iPhone: never out of reach (VoiceOver says nothing of its own then)", async () => {
    reader.mockResolvedValue(true);
    await onDevice({ os: "ios", width: 402 }, async () => {
      await openAt("/parishes/saint-1");
      let atPress = true;
      await act(async () => {
        pressOf(screen.getByTestId("pin-parish"))();
        atPress = hushedNow();
      });
      expect(atPress).toBe(false);
      await settle(1500);
    });
  });
});

describe("iOS final F6: a reminder added after its time today (pure)", () => {
  const DAY = "2026-12-19";
  const made = (h: number, m = 0) => `rem-${at(DAY, h, m).getTime().toString(36)}`;
  const daily = (id: string, hour: number): Reminder => ({
    id,
    kind: "general",
    enabled: true,
    hour,
    minute: 0,
    repeat: { kind: "daily" },
  });

  it("reads when it was made from its id, and only from an id that says so", () => {
    expect(madeAt(made(9))).toBe(at(DAY, 9, 0).getTime());
    for (const id of [
      "rem-litany",
      "rem-rosary",
      "rem-am",
      "hour-morning",
      "rem-zzzz",
      "rem-00000001",
    ]) {
      expect(madeAt(id)).toBeNull();
    }
  });

  it("made today after its time: first tomorrow; before its time, or another day: due today", () => {
    expect(madeAfterItsTime(daily(made(9), 8), DAY)).toBe(true);
    expect(madeAfterItsTime(daily(made(7), 8), DAY)).toBe(false);
    expect(madeAfterItsTime(daily(made(9), 8), "2026-12-20")).toBe(false);
    expect(dayState(daily(made(9), 8), false, DAY, true)).toEqual({
      kind: "tomorrow",
      hour: 8,
      minute: 0,
    });
    expect(dayState(daily(made(9), 8), false, DAY, false)).toEqual({
      kind: "due",
      hour: 8,
      minute: 0,
    });
    // Prayed today all the same: prayed.
    expect(dayState(daily(made(9), 8), true, DAY, true)).toEqual({ kind: "done" });
    // A weekly one whose day is today: its next day, a week on.
    const weekly = {
      ...daily(made(9), 8),
      repeat: { kind: "weekly" as const, weekday: 6 as const },
    };
    expect(dayState(weekly, false, DAY, true)).toEqual({ kind: "later", date: "2026-12-26" });
  });

  it("the words, in every language, name tomorrow and the time", () => {
    for (const lang of ["en", "de", "es", "fr", "it", "ko", "la", "pl", "pt", "tl", "vi", "zh"]) {
      const words = translate(lang as never, "myContent.state.tomorrow", { time: "8:00" });
      expect(words).toContain("8:00");
      expect(words).not.toBe(translate(lang as never, "myContent.state.due", { time: "8:00" }));
    }
    expect(translate("zh", "saved.said.reminderRemoved", { title: "圣母经" })).not.toMatch(/你/);
  });
});

describe("Latin: no English left among the app's own words", () => {
  const la = (key: string, values?: Record<string, string>) =>
    translate("la", key as never, values);
  const en = (key: string, values?: Record<string, string>) =>
    translate("en", key as never, values);

  it("Remove and Remove {title} are the website's own Latin word; Resume stays the Latin verb of its box", () => {
    for (const key of ["downloads.remove", "downloads.removeShort", "favorites.removeShort"]) {
      expect(la(key, { title: "Ave Maria" })).not.toBe(en(key, { title: "Ave Maria" }));
    }
    // The website's own word for the Saved cards' Remove (site:profile.saved.remove).
    expect(la("favorites.removeShort")).toBe(la("site:profile.saved.remove"));
    expect(la("downloads.removeShort")).toBe(la("site:profile.saved.remove"));
    // "Resume" is Latin (resumere), the verb of the box it stands for: "Orationem resume: …".
    expect(la("site:prayAlong.resume", { title: "Ave Maria" })).toContain(
      la("prayAlong.resumeShort").toLocaleLowerCase(),
    );
  });

  it("each drawn Remove begins the name the screen reader says for it (Voice Control finds it so)", () => {
    const pairs: [string, string][] = [
      ["downloads.removeShort", "downloads.remove"],
      ["favorites.removeShort", "favorites.removeNamed"],
      ["favorites.removeShort", "savedReadings.removeNamed"],
      ["site:profile.saved.remove", "saved.removeNamed"],
    ];
    for (const [drawn, named] of pairs) {
      expect(la(named, { title: "Ave Maria" }).startsWith(la(drawn))).toBe(true);
    }
  });
});
