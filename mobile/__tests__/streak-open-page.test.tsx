/**
 * The third sign of a prayer (1.4, design D6; src/streak/usePrayedHere.ts): its page kept open
 * long enough to pray it. How long each kind takes, what stops the count, and the app's own pages
 * (a prayer, a novena, the Rosary, an Hour, the day's readings), which must stay exactly as they
 * are: nothing is drawn, said, felt or redrawn for it.
 */
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import path from "node:path";
import { useState } from "react";
import { AccessibilityInfo, AppState, type AppStateStatus } from "react-native";

import type { PrayerText } from "@/api/types";
import { Text } from "@/components";
import { useHours } from "@/hours/availability";
import { undoSession } from "@/inbox/session";
import { signedInForTests } from "@/onboarding/gate";
import { useAccount } from "@/store/account";
import { forgetPrayerDays, usePrayerDays } from "@/store/prayerDays";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import {
  prayerPageOf,
  secondsToPray,
  usePrayedHere,
  WHOLE_PRAYER_SECONDS,
  type PrayerPage,
} from "@/streak/usePrayedHere";

let mockZone = "America/New_York";
jest.mock("@/screens/time", () => ({
  ...jest.requireActual<object>("@/screens/time"),
  deviceTimeZone: () => mockZone,
}));

const NOON = Date.parse("2026-12-12T17:00:00.000Z");
const TODAY = "2026-12-12";

const variant = (code: string, text: string, stanzas: string[] | null = [text]) => ({
  code,
  label: code,
  lang: code,
  status: "received",
  preserve: false,
  text,
  stanzas: stanzas?.map((line) => ({
    lines: [{ kind: "spoken", runs: [{ text: line, role: "text" }] }],
  })),
});
const prayer = (variants: unknown[], shown = "en") =>
  ({ slug: "a-prayer", title: "A prayer", url: "", shown, variants }) as unknown as PrayerText;
/** A prayer of `characters` letters: at 20 a second, its time. */
const ofLength = (characters: number) => prayer([variant("en", "a".repeat(characters))]);

describe("how long a prayer takes", () => {
  it("the length of its text, at 20 characters a second, from ten seconds to a minute", () => {
    expect(secondsToPray(ofLength(500), null)).toBe(25);
    expect(secondsToPray(ofLength(40), null)).toBe(10);
    expect(secondsToPray(ofLength(9000), null)).toBe(WHOLE_PRAYER_SECONDS);
    expect(WHOLE_PRAYER_SECONDS).toBe(60);
  });

  it("the text that the page opens with: the reader's prayer language, else the one shown", () => {
    const both = prayer([variant("en", "a".repeat(400)), variant("la", "a".repeat(800))]);
    expect(secondsToPray(both, null)).toBe(20);
    expect(secondsToPray(both, "la")).toBe(40);
  });

  it("every line of it, and a text that comes without lines", () => {
    const lines = Array.from({ length: 10 }, () => "a".repeat(49));
    expect(secondsToPray(prayer([variant("en", "", lines)]), null)).toBeCloseTo(24.95, 5);
    expect(secondsToPray(prayer([variant("en", "a".repeat(600), null)]), null)).toBe(30);
    expect(secondsToPray(prayer([variant("en", "", null)]), null)).toBe(10);
  });

  it("which pages are prayed: prayers, novenas, devotions, the Rosary and the Chaplet", () => {
    const at = (type: string, body: unknown, page = "/x/y") =>
      prayerPageOf({ type, body } as never, page, page)?.seconds() ?? null;
    expect(at("prayer", { prayer: ofLength(500) })).toBe(25);
    expect(at("novena", {})).toBe(60);
    expect(at("devotion", {})).toBe(60);
    expect(at("guide", {}, "/guides/how-to-pray-the-rosary")).toBe(60);
    expect(at("guide", {}, "/guides/how-to-pray-the-divine-mercy-chaplet")).toBe(60);
    // A prayer whose text has not come, other guides, practices and everything that is read.
    expect(at("prayer", {})).toBeNull();
    expect(at("prayer", null)).toBeNull();
    expect(at("guide", {}, "/guides/examination-of-conscience")).toBeNull();
    for (const type of ["spiritual-practice", "saint", "sacrament", "history-event", "parish"]) {
      expect(at(type, {})).toBeNull();
    }
  });

  it("keeps the address it was opened with beside its own (the item has moved)", () => {
    expect(
      prayerPageOf({ type: "novena", body: {} }, "/novenas/new-name", "/novenas/old-name")!.paths,
    ).toEqual(["/novenas/new-name", "/novenas/old-name"]);
  });
});

const store = () => usePrayerDays.getState();
const days = () => store().days;
/** Time passes with the app as it is. */
const pass = (seconds: number) =>
  act(async () => {
    jest.advanceTimersByTime(seconds * 1000);
  });

/** The app comes to the front or leaves it, as iOS and Android say it. */
let appListeners: ((s: AppStateStatus) => void)[] = [];
const app = (state: AppStateStatus) =>
  act(async () => {
    for (const f of [...appListeners]) f(state);
  });

beforeAll(async () => {
  await usePrayerDays.persist.rehydrate();
});
beforeEach(async () => {
  jest.useFakeTimers({ now: NOON });
  mockZone = "America/New_York";
  appListeners = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((event, f) => {
    const listener = f as (s: AppStateStatus) => void;
    if (event === "change") appListeners.push(listener);
    return { remove: () => (appListeners = appListeners.filter((x) => x !== listener)) } as never;
  });
  await act(async () => {
    useSettings.setState({ locale: null, church: "roman", prayerLanguage: null });
    useReminders.setState({ items: [] });
    signedInForTests();
    forgetPrayerDays();
  });
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe("what counts while a prayer is open", () => {
  /** How often the page has been drawn, and what it is now. */
  let drawn = 0;
  let page: PrayerPage | null = null;
  let redraw = () => undefined as void;
  function Prayer() {
    drawn++;
    const [, again] = useState(0);
    redraw = () => again((n) => n + 1);
    usePrayedHere(page);
    return <Text testID="prayer">Hail Mary</Text>;
  }
  const open = async (p: PrayerPage | null) => {
    drawn = 0;
    page = p;
    await renderRouter(
      { _layout: () => <Stack />, index: Prayer, other: () => <Text testID="other">Other</Text> },
      { initialUrl: "/" },
    );
    await screen.findByTestId("prayer");
  };
  const HAIL_MARY: PrayerPage = { paths: ["/prayers/hail-mary"], seconds: () => 30 };

  it("counts once the page has been open long enough, and not before", async () => {
    await open(HAIL_MARY);
    await pass(29);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual(["open:/prayers/hail-mary"]);
  });

  it("nothing is drawn, said or felt for it, and the page is not drawn again", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    const moved = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await open(HAIL_MARY);
    const before = drawn;
    const words = JSON.stringify(screen.toJSON());
    jest.mocked(Haptics.notificationAsync).mockClear();
    jest.mocked(Haptics.selectionAsync).mockClear();
    await pass(60);
    expect(days()).toEqual([TODAY]);
    expect(drawn).toBe(before);
    expect(JSON.stringify(screen.toJSON())).toBe(words);
    expect(said).not.toHaveBeenCalled();
    expect(moved).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it("only the time the app is in front counts: locked or left, it waits where it was", async () => {
    await open(HAIL_MARY);
    await pass(20);
    await app("inactive");
    await app("background");
    await pass(3600);
    expect(days()).toEqual([]);
    await app("active");
    await pass(9);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
  });

  it("only the time the page is in front counts: another page over it holds the count", async () => {
    await open(HAIL_MARY);
    await pass(20);
    await act(async () => router.push("/other"));
    await pass(3600);
    expect(days()).toEqual([]);
    // Coming back to the app on the other page does not count for this one.
    await app("background");
    await app("active");
    await pass(3600);
    expect(days()).toEqual([]);
    await act(async () => router.back());
    await pass(9);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
  });

  it("the page drawn again meanwhile loses nothing", async () => {
    await open(HAIL_MARY);
    for (let i = 0; i < 29; i++) {
      await pass(1);
      page = { ...HAIL_MARY, paths: [...HAIL_MARY.paths] };
      await act(async () => redraw());
    }
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
  });

  it("starts when the text has come, not while it loads", async () => {
    await open(null);
    await pass(3600);
    expect(days()).toEqual([]);
    page = HAIL_MARY;
    await act(async () => redraw());
    await pass(29);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
  });

  it("counts once in a visit: erased meanwhile, the page does not bring it back; opened anew it does", async () => {
    await open(HAIL_MARY);
    await pass(30);
    store().erase("u1", TODAY);
    await app("background");
    await app("active");
    await pass(3600);
    expect(days()).toEqual([]);
    await screen.unmount();
    await open(HAIL_MARY);
    await pass(30);
    expect(days()).toEqual([TODAY]);
  });

  it("marked as not prayed while it is open, this visit does not count", async () => {
    const id = "rem-1";
    useReminders.setState({
      items: [
        {
          id,
          kind: "prayer",
          enabled: true,
          hour: 7,
          minute: 0,
          repeat: { kind: "daily" },
          prayer: { type: "prayer", slug: "glory-be", title: "Glory Be" },
        },
      ],
    });
    // Its own prayer: the test's clock begins again with every page, and this stays undone.
    await open({ ...HAIL_MARY, paths: ["/prayers/glory-be"] });
    await pass(20);
    undoSession(id);
    await pass(3600);
    expect(days()).toEqual([]);
  });

  it("a prayer prayed over midnight counts for both days", async () => {
    jest.setSystemTime(Date.parse("2026-12-13T04:59:50.000Z")); // 11:59:50 PM
    await open(HAIL_MARY);
    await pass(30);
    expect(days()).toEqual(["2026-12-13", TODAY]);
  });

  it("left open overnight, it counts again when it is come back to the next day", async () => {
    await open(HAIL_MARY);
    await pass(30);
    await app("background");
    await pass(20 * 3600);
    await app("active");
    expect(days()).toEqual([TODAY]);
    await pass(30);
    expect(days()).toEqual(["2026-12-13", TODAY]);
  });

  it("the readings of another day do not count, and today's do when they are turned to", async () => {
    await open({ ...HAIL_MARY, day: "2026-12-25" });
    await pass(3600);
    expect(days()).toEqual([]);
    page = { ...HAIL_MARY, day: TODAY };
    await act(async () => redraw());
    await pass(30);
    expect(days()).toEqual([TODAY]);
  });

  it("signed out, nothing is kept; and whatever fails here, the page stands", async () => {
    await open({
      ...HAIL_MARY,
      seconds: () => {
        throw new Error("no text");
      },
    });
    await pass(3600);
    expect(screen.getByTestId("prayer")).toBeTruthy();
    expect(days()).toEqual([]);
    await screen.unmount();
    useAccount.setState({ user: null });
    await open(HAIL_MARY);
    await pass(3600);
    expect(days()).toEqual([]);
  });
});

/** The website's answers for the app's own pages. */
const mockAnswers: Record<string, (q: Record<string, unknown>) => unknown> = {};
/** An answer waits until it is let go (a slow network). */
const mockNet = { wait: null as Promise<void> | null };
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts: { query?: Record<string, unknown> } = {}) => {
        if (mockNet.wait) await mockNet.wait;
        const f = mockAnswers[p];
        if (!f) throw new ApiError("not_found", 404);
        return { data: f(opts.query ?? {}), source: "network", stale: false };
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

describe("the app's own pages", () => {
  const APP = path.join(__dirname, "..", "app");
  const item = (type: string, slug: string, title: string, body: unknown) => () => ({
    id: `id-${slug}`,
    type,
    slug,
    title,
    url: `https://etviafidei.com/x/${slug}`,
    body,
    language: { requested: "en", shown: "en", machineTranslated: false },
  });
  const ROMAN = { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" };
  const day = (date: string) => ({
    date,
    calendar: ROMAN,
    day: {
      date,
      celebration: "Saturday of the 2nd Week of Advent",
      color: "Violet",
      seasonLabel: "Advent",
      rankLabel: "Weekday",
      lang: "en",
    },
    readings: {
      date,
      title: "Saturday of the 2nd Week of Advent",
      hasText: true,
      sourceUrl: "https://bible.usccb.org/bible/readings/121226.cfm",
      sourceName: "USCCB",
      masses: [],
      sections: [
        {
          kind: "GOSPEL",
          label: "Gospel",
          citation: "Mt 17:9a, 10-13",
          reference: "Matthew 17:9-13",
          body: "As they were coming down from the mountain",
          layout: { form: "prose", paragraphs: ["As they were coming down from the mountain"] },
        },
      ],
    },
    saints: [],
    prayerOfTheDay: null,
  });

  beforeEach(async () => {
    for (const k of Object.keys(mockAnswers)) delete mockAnswers[k];
    mockNet.wait = null;
    Object.assign(mockAnswers, {
      "/items/prayer/hail-mary": item("prayer", "hail-mary", "Hail Mary", {
        prayerType: "marian",
        prayer: { ...ofLength(400), slug: "hail-mary", title: "Hail Mary" },
      }),
      "/items/novena/divine-mercy-novena": item("novena", "divine-mercy-novena", "Novena", {
        sections: [],
        prayers: [],
      }),
      "/items/saint/saint-agnes": item("saint", "saint-agnes", "Saint Agnes", { sections: [] }),
      "/items/guide/how-to-pray-the-rosary": item("guide", "how-to-pray-the-rosary", "Rosary", {
        kind: "rosary",
        outline: [],
        sections: [],
        prayers: [],
      }),
      "/items/guide/examination-of-conscience": item("guide", "examination-of-conscience", "Exam", {
        kind: "guide",
        outline: [],
        sections: [],
        prayers: [],
      }),
      "/today": (q: Record<string, unknown>) => day((q.date as string) ?? TODAY),
      "/hours/evening": () => ({
        title: "Evening Prayer",
        date: TODAY,
        parts: [{ heading: "Psalmody", body: [] }],
      }),
    });
    await act(async () => useHours.setState({ available: true }));
  });

  async function openPage(url: string, testID: string) {
    await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.push(url as never));
    await screen.findByTestId(testID);
    await act(async () => undefined);
  }

  it("a prayer counts after the time its text takes", async () => {
    await openPage("/prayers/hail-mary", "screen-item-prayers");
    await pass(19);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual(["open:/prayers/hail-mary"]);
  });

  it("a prayer that is still loading does not count", async () => {
    let come = () => undefined as void;
    await renderRouter(APP, { initialUrl: "/" });
    mockNet.wait = new Promise((resolve) => (come = resolve));
    await act(async () => router.push("/prayers/hail-mary"));
    await screen.findByTestId("screen-item-prayers");
    await pass(3600);
    expect(days()).toEqual([]);
    await act(async () => come());
    await pass(20);
    expect(days()).toEqual([TODAY]);
  });

  it.each([
    ["/novenas/divine-mercy-novena", "screen-item-novenas"],
    ["/guides/how-to-pray-the-rosary", "screen-item-guides"],
    ["/hours/evening", "screen-hour"],
    [`/calendar?part=readings`, "screen-calendar"],
    [`/calendar?session=readings&part=readings`, "screen-calendar"],
  ])("%s counts after a minute", async (url, testID) => {
    await openPage(url, testID);
    await pass(59);
    expect(days()).toEqual([]);
    await pass(1);
    expect(days()).toEqual([TODAY]);
    expect(store().marks[TODAY]!.evidence).toEqual([`open:${url.split("?")[0]}`]);
  });

  it("after a flight the readings count for the date it is here, as every prayer does", async () => {
    // The app started in America and was never closed: its Calendar still opens on the 12th.
    mockZone = "Pacific/Auckland";
    await openPage("/calendar?part=readings", "screen-calendar");
    await pass(60);
    expect(days()).toEqual(["2026-12-13"]);
    expect(store().lastZone).toBe("Pacific/Auckland");
  });

  it.each([
    ["/guides/examination-of-conscience", "screen-item-guides"],
    ["/saints/saint-agnes", "screen-item-saints"],
    // The calendar browsed, and the readings of another day.
    ["/calendar", "screen-calendar"],
    ["/calendar?date=2026-12-25&part=readings", "screen-calendar"],
  ])("%s never does", async (url, testID) => {
    await openPage(url, testID);
    await pass(3600);
    expect(days()).toEqual([]);
  });
});
