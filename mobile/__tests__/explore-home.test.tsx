/**
 * 1.2 (E1): the Explore main page is the website's home page, section by section, with the
 * app's data; 1.1's Today stays a tap away. Pure parts first, then the page as drawn (the whole
 * app under expo-router), asserted on the accessibility tree.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";

import type { ItemSummary } from "@/api/types";
import { homeColumns } from "@/explore/HomeParts";
import {
  cardMeta,
  dayFacts,
  FALLBACK_FEATURED,
  featuredForDay,
  railColumns,
  todayHeadingParts,
} from "@/explore/homeWords";
import { GLYPHS } from "@/explore/MorphIcon";
import { entryLabel, whenLabel } from "@/explore/NotificationsPanel";
import { useHours } from "@/hours/availability";
import { translate, type Translate } from "@/i18n";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";

const prayer = (n: number): ItemSummary => ({
  id: `p${n}`,
  type: "prayer",
  slug: `prayer-${n}`,
  title: `Prayer ${n}`,
  subtitle: n % 2 ? "Marian" : "General",
  url: "",
});
const saint = (n: number): ItemSummary => ({
  id: `s${n}`,
  type: "saint",
  slug: `saint-${n}`,
  title: `Saint ${n}`,
  url: "",
});

// Hoisted above the imports with the mock that reads it.
const mockFixtures: Record<string, unknown> = {
  "/today": {
    date: "2026-12-06",
    calendar: { church: "roman", available: true, id: "roman-us", name: "Roman Calendar" },
    day: {
      date: "2026-12-06",
      celebration: "Second Sunday of Advent",
      color: "violet",
      season: "advent",
      seasonLabel: "Advent",
      sundayCycle: "A",
      weekdayCycle: "II",
      lang: "en",
    },
    saints: [1, 2, 3, 4, 5, 6].map((n) => ({
      id: `s${n}`,
      type: "saint",
      slug: `saint-${n}`,
      title: `Saint ${n}`,
      url: "",
    })),
    prayerOfTheDay: {
      id: "p1",
      type: "prayer",
      slug: "hail-mary",
      title: "Hail Mary",
      subtitle: "Marian",
      excerpt: "Hail Mary, full of grace.",
      url: "",
    },
  },
  "/items/prayer/hail-mary": {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    url: "",
    body: {},
    prayAlong: { kind: "prayer", slug: "hail-mary" },
    language: { requested: "en", shown: "en", machineTranslated: false },
  },
  "/sections/prayers/items": {
    section: "prayers",
    filter: null,
    q: "",
    items: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      id: `p${n}`,
      type: "prayer",
      slug: `prayer-${n}`,
      title: `Prayer ${n}`,
      subtitle: "Marian",
      url: "",
    })),
    page: { number: 1, size: 60, total: 8, count: 8 },
  },
};

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string) => {
        if (!(p in mockFixtures)) throw new ApiError("not_found", 404);
        return { data: mockFixtures[p], source: "network", stale: false };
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

const APP = path.join(__dirname, "..", "app");
const t = ((key: string, vars?: Record<string, string | number>) =>
  translate("en", key as never, vars)) as Translate;
Object.assign(t, { locale: "en" });

describe("the main page's words and choices (pure)", () => {
  it("the date heading in two parts, in each language's order", () => {
    expect(todayHeadingParts("2026-12-06", "en")).toEqual({
      first: "Sunday,",
      second: "December 6, 2026",
      whole: "Sunday, December 6, 2026",
    });
    const ko = todayHeadingParts("2026-12-06", "ko");
    expect(ko.first).toMatch(/2026/);
    expect(ko.second).toMatch(/일요일/);
    // Latin: the Church's own names (Intl has none).
    expect(todayHeadingParts("2026-12-06", "la")).toEqual({
      first: "Dominica,",
      second: "6 Decembris 2026",
      whole: "Dominica, 6 Decembris 2026",
    });
  });

  it("six featured prayers, the same all day, others tomorrow; the website's three without any", () => {
    const items = Array.from({ length: 40 }, (_, i) => prayer(i + 1));
    const today = featuredForDay(items, "2026-12-06");
    expect(today).toHaveLength(6);
    expect(featuredForDay(items, "2026-12-06")).toEqual(today);
    expect(featuredForDay(items, "2026-12-07")).not.toEqual(today);
    expect(new Set(today.map((p) => p.id)).size).toBe(6);
    expect(featuredForDay([], "2026-12-06")).toEqual(FALLBACK_FEATURED);
    expect(featuredForDay(null, "2026-12-06").map((p) => p.title)).toEqual([
      "Pater Noster",
      "Ave Maria",
      "Anima Christi",
    ]);
    // Only prayers are featured.
    expect(featuredForDay([saint(1)], "2026-12-06")).toEqual(FALLBACK_FEATURED);
  });

  it("a card's kind line; 'General' names no kind", () => {
    expect(cardMeta(prayer(1))).toBe("Marian");
    expect(cardMeta(prayer(2))).toBeNull();
    expect(cardMeta({ ...prayer(2), subtitle: undefined, meta: ["Eucharistic"] })).toBe(
      "Eucharistic",
    );
  });

  it("the rail's columns and the page's compositions", () => {
    expect(railColumns(6)).toBe(3);
    expect(railColumns(4)).toBe(2);
    expect(railColumns(3)).toBe(3);
    expect(homeColumns(390, 1)).toBe(1);
    expect(homeColumns(700, 1)).toBe(2);
    expect(homeColumns(1000, 1)).toBe(3);
    // Enlarged text steps a composition down exactly as a narrow screen does.
    expect(homeColumns(1000, 1.5)).toBe(1);
  });

  it("the readings part's facts, in the website's order, in words", () => {
    const facts = dayFacts(
      {
        date: "2026-12-06",
        celebration: "x",
        color: "violet",
        season: "advent",
        seasonLabel: "Advent",
        sundayCycle: "A",
        weekdayCycle: "II",
      },
      t,
    );
    expect(facts.map((f) => [f.label, f.value])).toEqual([
      ["Season", "Advent"],
      ["Sunday cycle", "A"],
      ["Weekday cycle", "II"],
      ["Liturgical colour", "Violet"],
    ]);
    // A fact the day does not have is left out, never drawn empty.
    expect(dayFacts({ date: "2026-12-06", celebration: "x" }, t)).toEqual([]);
  });

  it("a notification as the panel says it: title, body, when, then whether it is unread", () => {
    const now = new Date(2026, 11, 6, 9, 0);
    const at = (h: number, d = 6) => new Date(2026, 11, d, h, 0).toISOString();
    expect(whenLabel(at(7), now, t)).toMatch(/^Today, 7:00/);
    expect(whenLabel(at(21, 5), now, t)).toMatch(/^Yesterday, 9:00/);
    expect(whenLabel(at(7, 1), now, t)).toMatch(/^Tue, Dec 1, 7:00/);
    expect(whenLabel("not a date", now, t)).toBe("");
    const entry = {
      id: "n1",
      kind: "prayer" as never,
      title: "The Angelus",
      body: "It is noon.",
      url: "/prayers/angelus",
      firedAt: at(12),
    };
    expect(entryLabel(entry, "Today, 12:00 PM", t)).toBe(
      "The Angelus. It is noon. Today, 12:00 PM. Unread",
    );
    expect(entryLabel({ ...entry, body: undefined, readAt: at(13) }, "Today, 12:00 PM", t)).toBe(
      "The Angelus. Today, 12:00 PM",
    );
  });

  it("the header's three drawings are each three lines on the 24-unit grid", () => {
    for (const glyph of Object.values(GLYPHS)) {
      expect(glyph).toHaveLength(3);
      for (const bar of glyph) {
        expect(bar.cx).toBeGreaterThanOrEqual(0);
        expect(bar.cx).toBeLessThanOrEqual(24);
        expect(bar.len).toBeLessThanOrEqual(17);
      }
    }
    // The X's middle line is gone; the ≡'s three are drawn.
    expect(GLYPHS.close[1].op).toBe(0);
    expect(GLYPHS.menu.every((b) => b.op === 1)).toBe(true);
  });
});

describe("the main page as drawn", () => {
  beforeEach(async () => {
    await act(async () => useSettings.setState({ appearance: "light", locale: null }));
    useHours.setState({ available: false });
    // 1.2's sign-in wall: the main page is the signed-in app's (signed out: the landing).
    signedInForTests();
  });

  it("I. Begin here: the welcome, Spiritual Life, and the five first places to go", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    const begin = await screen.findByTestId("home-begin");
    expect(within(begin).getByRole("header", { name: "1. Begin here" })).toBeTruthy();
    expect(within(begin).getByRole("header", { name: "New to the faith?" })).toBeTruthy();
    const rows = within(screen.getByTestId("home-quick-links")).getAllByRole("link");
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      "The Seven Sacraments",
      "OCIA / RCIA",
      "Praying the Rosary",
      "A guide to Confession",
      "Find a parish",
    ]);
    await fireEvent.press(within(begin).getByRole("button", { name: "Spiritual Life" }));
    await waitFor(() => expect(r.getPathname()).toBe("/explore/spiritual-life"));
  });

  it("II. the day: its facts, the readings, the prayer with Pray along, five saints and more", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    const day = await screen.findByTestId("home-today");
    expect(within(day).getByRole("header", { name: /^2\. \w+day, / })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("Liturgical colour: Violet")).toBeTruthy());
    expect(screen.getByLabelText("Season: Advent")).toBeTruthy();
    expect(screen.getByLabelText("Sunday cycle: A")).toBeTruthy();
    expect(screen.getByLabelText("Weekday cycle: II")).toBeTruthy();
    expect(screen.getByText("Second Sunday of Advent")).toBeTruthy();
    // The prayer of the day: one link (title, kind, words), then Pray along.
    expect(
      screen.getByRole("link", { name: "Hail Mary. Marian. Hail Mary, full of grace." }),
    ).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Pray along: Hail Mary" })).toBeTruthy();
    // "Pray it in full" is only drawn: the prayer is already one stop.
    expect(screen.queryByRole("link", { name: "Pray it in full" })).toBeNull();
    const saints = within(screen.getByTestId("home-saints-list")).getAllByRole("link");
    expect(saints.map((s) => s.props.accessibilityLabel)).toEqual([
      "Saint 1",
      "Saint 2",
      "Saint 3",
      "Saint 4",
      "Saint 5",
    ]);
    expect(screen.getByRole("link", { name: "See more saints (1)" })).toBeTruthy();
  });

  it("the readings and the whole feast list open the calendar (1.1's Today, a tap away)", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Read today's Mass readings" }),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
  });

  it("the Hours, once served, are the day's fourth part", async () => {
    useHours.setState({ available: true });
    const r = await renderRouter(APP, { initialUrl: "/" });
    const hours = await screen.findByTestId("home-hours");
    expect(within(hours).getByRole("header", { name: "Liturgy of the Hours" })).toBeTruthy();
    expect(
      within(hours)
        .getAllByRole("link")
        .map((l) => l.props.accessibilityLabel),
    ).toEqual([
      "Morning Prayer (Lauds)",
      "Midday Prayer (Sext)",
      "Evening Prayer (Vespers)",
      "Night Prayer (Compline)",
    ]);
    await fireEvent.press(within(hours).getByRole("link", { name: "Evening Prayer (Vespers)" }));
    await waitFor(() => expect(r.getPathname()).toBe("/hours/evening"));
  });

  it("III. six featured prayers as cards; IV. the tagline and its two panels", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    const featured = await screen.findByTestId("home-featured");
    expect(within(featured).getByRole("header", { name: "3. Featured prayers" })).toBeTruthy();
    await waitFor(() =>
      expect(within(featured).getAllByRole("link", { name: /^Prayer \d\. Marian$/ })).toHaveLength(
        6,
      ),
    );
    const mission = screen.getByTestId("home-mission");
    expect(within(mission).getByRole("header", { name: "4. The Way of Faith" })).toBeTruthy();
    expect(within(mission).getByRole("header", { name: "Our mission" })).toBeTruthy();
    expect(within(mission).getByRole("header", { name: "What is Catholicism?" })).toBeTruthy();
    const card = within(featured).getAllByRole("link")[0]!;
    await fireEvent.press(card);
    await waitFor(() => expect(r.getPathname()).toMatch(/^\/prayers\/prayer-\d$/));
  });
});
