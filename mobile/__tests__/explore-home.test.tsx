/**
 * 1.2 (E1): the Explore main page is the website's home page, section by section, with the
 * app's data; 1.1's Today stays a tap away. Pure parts first, then the page as drawn (the whole
 * app under expo-router), asserted on the accessibility tree.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import { createHash } from "node:crypto";
import path from "node:path";
import { Dimensions, StyleSheet } from "react-native";

import type { ItemSummary } from "@/api/types";
import { otherMasses } from "@/explore/Home";
import { dateOnOneLine, homeColumns, homeWide, railColumnsAt } from "@/explore/HomeParts";
import {
  cardMeta,
  dayFacts,
  FALLBACK_FEATURED,
  featuredCards,
  featuredDayKey,
  prayerExcerpt,
  railColumns,
  splitAtWeekday,
  todayHeadingParts,
  websiteFeatured,
} from "@/explore/homeWords";
import { md5Hex } from "@/explore/md5";
import { GLYPHS } from "@/explore/MorphIcon";
import { entryLabel, whenLabel } from "@/explore/NotificationsPanel";
import { useHours } from "@/hours/availability";
import { translate, translatorFor, type Translate } from "@/i18n";
import { forgetFormats } from "@/i18n/format";
import { signedInForTests } from "@/onboarding/gate";
import { useSettings } from "@/store/settings";

// As the prayer list serves them: the record's kind line, and the category ("General" none).
const prayer = (n: number): ItemSummary => ({
  id: `p${n}`,
  type: "prayer",
  slug: `prayer-${n}`,
  title: `Prayer ${n}`,
  subtitle: "Catholic prayer · Latin text",
  ...(n % 2 ? { meta: ["Marian"] } : {}),
  url: "",
});
/** Postgres's md5(), as the website orders its featured prayers. */
const pgMd5 = (text: string) => createHash("md5").update(text, "utf8").digest("hex");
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
    // As /today serves it: the record's kind line, no category, no words.
    prayerOfTheDay: {
      id: "p1",
      type: "prayer",
      slug: "hail-mary",
      title: "Hail Mary",
      subtitle: "Catholic prayer · Latin text",
      url: "",
    },
  },
  "/items/prayer/hail-mary": {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    url: "",
    body: {
      category: "marian",
      categoryLabel: "Marian",
      prayer: {
        slug: "hail-mary",
        title: "Hail Mary",
        url: "",
        shown: "en",
        variants: [
          {
            code: "en",
            label: "English",
            lang: "en",
            status: "received",
            text: "Hail Mary, full of grace,\n   the Lord is with thee.",
          },
        ],
      },
    },
    prayAlong: { kind: "prayer", slug: "hail-mary" },
    language: { requested: "en", shown: "en", machineTranslated: false },
  },
  // The whole library in pages of 100 (page 2 is the last).
  "/sections/prayers/items|1": {
    section: "prayers",
    filter: null,
    q: "",
    items: Array.from({ length: 100 }, (_, i) => prayer(i + 1)),
    page: { number: 1, size: 100, total: 130, count: 2 },
  },
  "/sections/prayers/items|2": {
    section: "prayers",
    filter: null,
    q: "",
    items: Array.from({ length: 30 }, (_, i) => prayer(i + 101)),
    page: { number: 2, size: 100, total: 130, count: 2 },
  },
};

jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (p: string, opts?: { query?: { page?: number } }) => {
        const paged = opts?.query?.page ? `${p}|${opts.query.page}` : p;
        const key = paged in mockFixtures ? paged : p;
        if (!(key in mockFixtures)) throw new ApiError("not_found", 404);
        return { data: mockFixtures[key], source: "network", stale: false };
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
      oneLine: "Sunday, December 6, 2026",
    });
    const ko = todayHeadingParts("2026-12-06", "ko");
    expect(ko.first).toMatch(/2026/);
    expect(ko.second).toMatch(/일요일/);
    // Latin: the Church's own names (Intl has none).
    expect(todayHeadingParts("2026-12-06", "la")).toEqual({
      first: "Dominica,",
      second: "6 Decembris 2026",
      whole: "Dominica, 6 Decembris 2026",
      oneLine: "Dominica, 6 Decembris 2026",
    });
  });

  describe("1.3.1: a weekday of several words stays on one line", () => {
    const NBSP = "\u00a0";
    const NB_HYPHEN = "\u2011";
    // Foundation's dates, as Hermes formats them on iOS (the 1.3.1 store pictures).
    const IOS: Record<string, { whole: string; weekday: string }> = {
      vi: { whole: "Thứ Sáu, ngày 11 tháng 12, 2026", weekday: "Thứ Sáu" },
      pt: { whole: "sexta-feira, 11 de dezembro de 2026", weekday: "sexta-feira" },
      ko: { whole: "2026년 12월 11일 금요일", weekday: "금요일" },
      zh: { whole: "2026年12月11日 星期五", weekday: "星期五" },
      en: { whole: "Friday, December 11, 2026", weekday: "Friday" },
    };
    /**
     * Intl as Hermes has it on iOS: format is Foundation's, and formatToParts cuts the text at
     * every space and hyphen, naming the first piece the weekday. That is how the store
     * pictures came to draw "Thứ / Sáu, ngày 11 tháng 12, 2026" and "sexta- / feira, …".
     */
    function hermesOnIos() {
      const Real = Intl.DateTimeFormat;
      const fake = (tag?: string | string[], opts?: Intl.DateTimeFormatOptions) => {
        const lang = String(Array.isArray(tag) ? tag[0] : tag);
        const known = IOS[lang];
        if (!known) return new Real(tag, opts);
        const text = opts?.year ? known.whole : known.weekday;
        return {
          format: () => text,
          formatToParts: () =>
            (text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) ?? []).map((value, i) => ({
              type: i === 0 ? "weekday" : /[\p{L}\p{N}]/u.test(value) ? "day" : "literal",
              value,
            })),
          resolvedOptions: () => ({ locale: lang }),
        };
      };
      forgetFormats();
      return jest.spyOn(Intl, "DateTimeFormat").mockImplementation(fake as never);
    }

    it("on iOS the weekday is found by its name, never cut at its space or hyphen", () => {
      const spy = hermesOnIos();
      try {
        const vi = todayHeadingParts("2026-12-11", "vi");
        expect(vi.first).toBe(`Thứ${NBSP}Sáu,`);
        expect(vi.second).toBe("ngày 11 tháng 12, 2026");
        // Spoken as written: the screen reader hears plain spaces.
        expect(vi.whole).toBe("Thứ Sáu, ngày 11 tháng 12, 2026");
        expect(vi.oneLine).toBe(`Thứ${NBSP}Sáu, ngày 11 tháng 12, 2026`);
        const pt = todayHeadingParts("2026-12-11", "pt");
        expect(pt.first).toBe(`sexta${NB_HYPHEN}feira,`);
        expect(pt.second).toBe("11 de dezembro de 2026");
        expect(pt.whole).toBe("sexta-feira, 11 de dezembro de 2026");
        // Where the weekday comes last, the whole date is the first line and the day the second.
        expect(todayHeadingParts("2026-12-11", "ko")).toMatchObject({
          first: "2026년 12월 11일",
          second: "금요일",
        });
        expect(todayHeadingParts("2026-12-11", "zh")).toMatchObject({
          first: "2026年12月11日",
          second: "星期五",
        });
        // A one-word weekday is drawn as before.
        expect(todayHeadingParts("2026-12-11", "en")).toEqual({
          first: "Friday,",
          second: "December 11, 2026",
          whole: "Friday, December 11, 2026",
          oneLine: "Friday, December 11, 2026",
        });
      } finally {
        spy.mockRestore();
        forgetFormats();
      }
    });

    it("every multi-word weekday of the app's languages is kept whole (Intl's own names)", () => {
      const plain = (s: string) => s.replace(/\u00a0/g, " ").replace(/\u2011/g, "-");
      // Sunday 2026-12-06 to Saturday 2026-12-12, in every language the app speaks.
      const days = ["06", "07", "08", "09", "10", "11", "12"].map((d) => `2026-12-${d}`);
      const kept = new Set<string>();
      for (const locale of [
        "en",
        "es",
        "fr",
        "it",
        "de",
        "pt",
        "pl",
        "la",
        "tl",
        "vi",
        "ko",
        "zh",
      ]) {
        for (const day of days) {
          const h = todayHeadingParts(day, locale);
          // Drawn and spoken say the same words; only the drawn weekday has no place to break.
          expect(h.whole).not.toMatch(/[\u00a0\u2011]/);
          expect(plain(h.oneLine)).toBe(h.whole);
          expect(plain(h.first + h.second).replace(/\s/g, "")).toBe(h.whole.replace(/\s/g, ""));
          for (const line of [h.first, h.second]) {
            if (/[\u00a0\u2011]/.test(line)) kept.add(`${locale}:${line}`);
          }
          // Vietnamese, Portuguese and Latin name their days in more than one word: the
          // weekday's line has no plain space or hyphen left to break at.
          if (["vi", "pt", "la"].includes(locale)) expect(h.first).not.toMatch(/[ -]/);
        }
      }
      expect([...kept]).toEqual(
        expect.arrayContaining([
          `vi:Thứ${NBSP}Sáu,`,
          `vi:Chủ${NBSP}Nhật,`,
          `pt:sexta${NB_HYPHEN}feira,`,
          `pt:segunda${NB_HYPHEN}feira,`,
          `la:Feria${NBSP}sexta,`,
        ]),
      );
      // No other language's weekday was touched.
      expect([...kept].every((k) => /^(vi|pt|la):/.test(k))).toBe(true);
    });

    it("the weekday inside a date, or a name not found, leaves the date on one line", () => {
      expect(splitAtWeekday("11 Friday 2026", "Friday")).toEqual({
        first: "11 Friday 2026",
        second: "",
        whole: "11 Friday 2026",
        oneLine: "11 Friday 2026",
      });
      expect(splitAtWeekday("December 11, 2026", "Friday").second).toBe("");
    });
  });

  it("md5 as Postgres writes it (the website's featured order)", () => {
    expect(md5Hex("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5Hex("The quick brown fox jumps over the lazy dog")).toBe(
      "9e107d9d372bb6826bd81d3542a419d6",
    );
    for (const text of ["cmf0q8x1z0000abcd2026-12-06", "x".repeat(56), "Ave María ✝ 祈祷"]) {
      expect(md5Hex(text)).toBe(pgMd5(text));
    }
  });

  it("the website's six featured prayers: md5(id || day), the same all day, others tomorrow", () => {
    const library = Array.from({ length: 130 }, (_, i) => prayer(i + 1));
    const today = websiteFeatured(library, "2026-12-06");
    // listFeaturedPrayers: ORDER BY md5("id" || dayKey) LIMIT 6.
    const expected = [...library]
      .sort((a, b) => (pgMd5(a.id + "2026-12-06") < pgMd5(b.id + "2026-12-06") ? -1 : 1))
      .slice(0, 6);
    expect(today).toEqual(expected);
    expect(websiteFeatured(library, "2026-12-06")).toEqual(today);
    expect(websiteFeatured(library, "2026-12-07")).not.toEqual(today);
    // The library's order does not matter; a prayer read twice counts once; only prayers.
    expect(websiteFeatured([...library].reverse(), "2026-12-06")).toEqual(today);
    expect(websiteFeatured([...library, ...library, saint(1)], "2026-12-06")).toEqual(today);
    // The website's day is the date in UTC.
    expect(featuredDayKey(new Date("2026-12-06T23:30:00-05:00"))).toBe("2026-12-07");
  });

  it("section III's cards: the six once read; the website's three when none can be; none while read", () => {
    const library = Array.from({ length: 20 }, (_, i) => prayer(i + 1));
    expect(featuredCards(library, false, "2026-12-06")).toEqual(
      websiteFeatured(library, "2026-12-06"),
    );
    expect(featuredCards(null, false, "2026-12-06")).toBeNull();
    expect(featuredCards(null, true, "2026-12-06")).toEqual(FALLBACK_FEATURED);
    expect(featuredCards([], false, "2026-12-06")).toEqual(FALLBACK_FEATURED);
    expect(featuredCards([saint(1)], false, "2026-12-06")?.map((p) => p.title)).toEqual([
      "Pater Noster",
      "Ave Maria",
      "Anima Christi",
    ]);
  });

  it("a card's line is the category, never the kind line; 'General' names none", () => {
    const en = translatorFor("en");
    expect(cardMeta(prayer(1), en)).toBe("Marian");
    expect(cardMeta(prayer(2), en)).toBeNull();
    expect(cardMeta({ ...prayer(2), meta: ["General"] }, en)).toBeNull();
    expect(FALLBACK_FEATURED.map((p) => cardMeta(p, en))).toEqual([
      "Dominical",
      "Marian",
      "Eucharistic",
    ]);
    // 1.4: the three fallback cards' lines are in the reader's language too.
    expect(FALLBACK_FEATURED.map((p) => cardMeta(p, translatorFor("es")))).toEqual([
      "Oración dominical",
      "Mariana",
      "Eucarística",
    ]);
  });

  it("the prayer of the day's italic lines: its first text, flat, at most 220 characters", () => {
    const body = (text: string, lang = "en") => ({
      prayer: {
        slug: "x",
        title: "X",
        url: "",
        shown: lang,
        variants: [{ code: lang, label: "", lang, status: "received", text }],
      },
    });
    expect(prayerExcerpt(body("Hail Mary,\n  full of grace."))).toEqual({
      text: "Hail Mary, full of grace.",
      lang: "en",
    });
    const long = prayerExcerpt(body(`${"word ".repeat(60)}end`))!;
    // Cut at 217 characters (even inside a word), then the ellipsis, as the website.
    expect(long.text).toBe(`${"word ".repeat(43)}wo…`);
    expect(prayerExcerpt(body("  ", "la"))).toBeNull();
    expect(prayerExcerpt(null)).toBeNull();
  });

  it("the rail's columns and the page's compositions", () => {
    expect(railColumns(6)).toBe(3);
    expect(railColumns(4)).toBe(2);
    expect(railColumns(3)).toBe(3);
    // Section II, by the section's content width: two across from 40rem, three from 58rem.
    expect(homeColumns(390, 1)).toBe(1);
    expect(homeColumns(639, 1)).toBe(1);
    expect(homeColumns(640, 1)).toBe(2);
    expect(homeColumns(700, 1)).toBe(2);
    expect(homeColumns(927, 1)).toBe(2);
    expect(homeColumns(928, 1)).toBe(3);
    expect(homeColumns(1000, 1)).toBe(3);
    // Enlarged text steps a composition down exactly as a narrow screen does.
    expect(homeColumns(1000, 1.5)).toBe(1);
    // Begin here and the closing pair: side by side from 44rem.
    expect(homeWide(703, 1)).toBe(false);
    expect(homeWide(704, 1)).toBe(true);
    expect(homeWide(1000, 1.5)).toBe(false);
    // The rail of six: three across from 44rem, one below; a rail of four two across from 40rem.
    expect(railColumnsAt(3, 703, 1)).toBe(1);
    expect(railColumnsAt(3, 704, 1)).toBe(3);
    expect(railColumnsAt(2, 639, 1)).toBe(1);
    expect(railColumnsAt(2, 640, 1)).toBe(2);
    expect(railColumnsAt(3, 1000, 1.5)).toBe(1);
    // An iPad held upright (744 to 834 pt, 32 pt of gutters): the readings across the row, split,
    // then the prayer and the saints two across; six featured prayers in two rows of three.
    for (const ipad of [744, 820, 834]) {
      expect(homeColumns(ipad - 32, 1)).toBe(2);
      expect(railColumnsAt(railColumns(6), ipad - 32, 1)).toBe(3);
    }
    // Section II's date: one line from 34rem (the iPad's 1032 pt); the weekday alone on a phone.
    expect(dateOnOneLine(1032 - 32, 1)).toBe(true);
    expect(dateOnOneLine(744 - 32, 1)).toBe(true);
    expect(dateOnOneLine(402 - 32, 1)).toBe(false);
    expect(dateOnOneLine(1032 - 32, 2)).toBe(false);
    expect(dateOnOneLine(0, 1)).toBe(false);
  });

  it("the anticipated Masses: every Mass but the one shown, by the website's ?mass=", () => {
    const mass = (variant: string | null, which: string, isActive = false) => ({
      variant,
      label: which,
      isActive,
      url: `https://etviafidei.com/liturgy/readings?date=2026-12-05&mass=${which}`,
    });
    expect(otherMasses(null)).toEqual([]);
    expect(
      otherMasses({ date: "", title: "", sections: [], masses: [mass(null, "day", true)] }),
    ).toEqual([]);
    const day = mass(null, "day", true);
    const vigil = mass("evening", "vigil");
    expect(
      otherMasses({ date: "", title: "", sections: [], masses: [day, vigil] }).map((o) => o.which),
    ).toEqual(["vigil"]);
    // None marked as shown: the first is the day's own.
    expect(
      otherMasses({
        date: "",
        title: "",
        sections: [],
        masses: [{ ...day, isActive: false }, vigil],
      }).map((o) => o.which),
    ).toEqual(["vigil"]);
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
      ["Liturgical color", "Violet"],
    ]);
    // Each colour that the day may have, as the website's home page names them.
    const [choice] = dayFacts(
      { date: "2026-12-13", celebration: "x", color: "rose", colorOptions: ["Rose", "Violet"] },
      t,
    );
    expect(choice!.value).toBe("Rose or violet");
    // A fact the day does not have is left out, never drawn empty.
    expect(dayFacts({ date: "2026-12-06", celebration: "x" }, t)).toEqual([]);
  });

  it("a notification as the panel says it: title, body, when, then whether it is unread", () => {
    const today = "2026-12-06";
    const at = (h: number, d = 6) => new Date(2026, 11, d, h, 0).toISOString();
    expect(whenLabel(at(7), today, t)).toMatch(/^Today, 7:00/);
    expect(whenLabel(at(21, 5), today, t)).toMatch(/^Yesterday, 9:00/);
    expect(whenLabel(at(7, 1), today, t)).toMatch(/^Tue, Dec 1, 7:00/);
    expect(whenLabel("not a date", today, t)).toBe("");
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
    // The /today fixture is the day of 2026-12-06, and the page draws a day only when it is the
    // phone's today (dayResult). So the clock starts at noon that day, whatever the real date.
    // renderRouter turns on fake timers itself and keeps the time it finds, so this holds.
    jest.useFakeTimers({ now: new Date(2026, 11, 6, 12, 0) });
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
    await waitFor(() => expect(screen.getByLabelText("Liturgical color: Violet")).toBeTruthy());
    expect(screen.getByLabelText("Season: Advent")).toBeTruthy();
    expect(screen.getByLabelText("Sunday cycle: A")).toBeTruthy();
    expect(screen.getByLabelText("Weekday cycle: II")).toBeTruthy();
    expect(screen.getByText("Second Sunday of Advent")).toBeTruthy();
    // The prayer of the day: one link (title, category, its first words in italics), then Pray
    // along; never the record's kind line.
    expect(
      await screen.findByRole("link", {
        name: "Hail Mary. Marian. Hail Mary, full of grace, the Lord is with thee.",
      }),
    ).toBeTruthy();
    expect(screen.getByTestId("home-prayer-excerpt")).toHaveTextContent(
      "Hail Mary, full of grace, the Lord is with thee.",
    );
    expect(StyleSheet.flatten(screen.getByTestId("home-prayer-excerpt").props.style)).toEqual(
      expect.objectContaining({ fontStyle: "italic" }),
    );
    expect(screen.queryByText("Catholic prayer · Latin text")).toBeNull();
    expect(await screen.findByRole("button", { name: "Pray along: Hail Mary" })).toBeTruthy();
    // The same boxes as on the prayer's own page (F44): the website's round megaphone, then
    // Voice and speed; never a pill.
    const main = screen.getByTestId("home-pray-along-main");
    // As tall as a box of one line beside it at the test window's font scale of 2 (round 5).
    expect(StyleSheet.flatten(main.props.style)).toMatchObject({ width: 50, borderRadius: 999 });
    expect(
      within(screen.getByTestId("home-pray-along-row")).getByRole("button", {
        name: "Voice and speed, 1×",
      }),
    ).toBeTruthy();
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

  it("the date is one line where the section has room for it (34rem), the weekday alone on a phone", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    const page = await screen.findByTestId("home-page");
    const lines = () =>
      within(screen.getByTestId("home-date"))
        .getAllByText(/./, { includeHiddenElements: true })
        .map((line) => line.props.children as string)
        .filter((line) => line !== "II.");
    const header = screen.getByTestId("home-date").props.accessibilityLabel as string;
    const whole = header.replace(/^2\. /, "");
    const { fontScale } = Dimensions.get("window");
    await act(async () => {
      fireEvent(page, "layout", {
        nativeEvent: { layout: { width: 380, height: 4000, x: 0, y: 0 } },
      });
    });
    expect(lines()).toHaveLength(2);
    expect(lines().join(" ")).toBe(whole);
    const wide = Math.ceil(544 * fontScale) + 32 + 1;
    await act(async () => {
      fireEvent(page, "layout", {
        nativeEvent: { layout: { width: wide, height: 4000, x: 0, y: 0 } },
      });
    });
    expect(lines()).toEqual([whole]);
    // One heading either way: "2. Sunday, December 6, 2026".
    expect(screen.getByTestId("home-date").props.accessibilityLabel).toBe(header);
  });

  it("on an iPad held upright the page is the website's at that width (F37)", async () => {
    const window = { width: 820, height: 1180, scale: 2, fontScale: 1 };
    const before = Dimensions.get("window");
    Dimensions.set({ window, screen: window });
    try {
      await renderRouter(APP, { initialUrl: "/" });
      const page = await screen.findByTestId("home-page");
      await act(async () => {
        fireEvent(page, "layout", {
          nativeEvent: { layout: { width: 820, height: 4000, x: 0, y: 0 } },
        });
      });
      // II. The readings across the row, split in two inside: the day and its facts on the
      // left; the way to the readings and the calendar's link on the right.
      const split = await screen.findByTestId("home-readings-split");
      const [left, right] = split.children as unknown as Parameters<typeof within>[0][];
      expect(within(left!).getByTestId("home-facts")).toBeTruthy();
      expect(within(right!).getByTestId("home-read-readings")).toBeTruthy();
      expect(within(right!).getByTestId("home-open-calendar")).toBeTruthy();
      // III. Six featured prayers in two rows of three.
      await waitFor(() =>
        expect(screen.getAllByTestId(/^home-featured-grid-row-/)).toHaveLength(2),
      );
      for (const row of screen.getAllByTestId(/^home-featured-grid-row-/)) {
        expect(within(row).getAllByTestId(/^home-featured-prayer-/)).toHaveLength(3);
      }
    } finally {
      Dimensions.set({ window: before, screen: before });
    }
  });

  it("the readings and the whole feast list open the calendar (1.1's Today, a tap away)", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Read today's Mass readings" }),
    );
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    // At the readings themselves, for the day the page shows (the website's ?date=).
    expect(r.getSearchParams().part).toBe("readings");
    expect(r.getSearchParams().date).toBe("2026-12-06");
  });

  it("on a Saturday the anticipated Mass follows the button, as on the website (F36)", async () => {
    const today = mockFixtures["/today"] as Record<string, unknown>;
    const saved = today.readings;
    today.readings = {
      date: "2026-12-06",
      title: "Saturday",
      sections: [],
      masses: [
        {
          variant: null,
          label: "Sunday Mass",
          isActive: true,
          url: "https://etviafidei.com/liturgy/readings?date=2026-12-06&mass=day",
        },
        {
          variant: "evening",
          label: "Immaculate Conception Vigil (Sunday evening)",
          isActive: false,
          url: "https://etviafidei.com/liturgy/readings?date=2026-12-06&mass=vigil",
        },
      ],
    };
    try {
      const r = await renderRouter(APP, { initialUrl: "/" });
      const link = await screen.findByRole("link", {
        name: "Immaculate Conception Vigil (Sunday evening)",
      });
      // Right under "Read today's Mass readings", in the readings part.
      expect(within(screen.getByTestId("home-readings")).getByTestId("home-mass-vigil")).toBe(link);
      await fireEvent.press(link);
      await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
      expect(r.getSearchParams().mass).toBe("vigil");
      expect(r.getSearchParams().part).toBe("readings");
    } finally {
      today.readings = saved;
    }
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

  it("III. the website's six featured prayers as cards; IV. the tagline and its two panels", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    const featured = await screen.findByTestId("home-featured");
    expect(within(featured).getByRole("header", { name: "3. Featured prayers" })).toBeTruthy();
    // From the whole library (both pages), in the website's order, each with its category.
    const library = Array.from({ length: 130 }, (_, i) => prayer(i + 1));
    const six = websiteFeatured(library, featuredDayKey());
    await waitFor(() =>
      expect(
        within(featured)
          .getAllByRole("link")
          .map((l) => l.props.accessibilityLabel),
      ).toEqual(
        six.map((p) => [p.title, cardMeta(p, translatorFor("en"))].filter(Boolean).join(". ")),
      ),
    );
    expect(within(featured).queryByText("Catholic prayer · Latin text")).toBeNull();
    // A card's title is never cut, as the website's .vf-entry-title (F43).
    expect(within(featured).getByText(six[0]!.title).props.numberOfLines).toBeUndefined();
    const mission = screen.getByTestId("home-mission");
    expect(within(mission).getByRole("header", { name: "4. The Way of Faith" })).toBeTruthy();
    expect(within(mission).getByRole("header", { name: "Our mission" })).toBeTruthy();
    expect(within(mission).getByRole("header", { name: "What is Catholicism?" })).toBeTruthy();
    const card = within(featured).getAllByRole("link")[0]!;
    await fireEvent.press(card);
    await waitFor(() => expect(r.getPathname()).toMatch(/^\/prayers\/prayer-\d+$/));
  });
});
