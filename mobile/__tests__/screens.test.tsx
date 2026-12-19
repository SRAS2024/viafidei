import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import {
  AccessibilityInfo,
  Alert,
  Dimensions,
  Linking,
  Share,
  StyleSheet,
  type AlertButton,
} from "react-native";

import { spokenTogether } from "@/a11y";
import { ApiError } from "@/api/errors";

import { splitMentions, spokenLine } from "@/components";
import { resetHoursProbe, useHours } from "@/hours/availability";
import { sessionHrefFor } from "@/inbox/open";
import { signedInForTests } from "@/onboarding/gate";
import { translate, translatorFor } from "@/i18n";
import { NOVENA_DAYS, pathFor } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { MENU_TYPES } from "@/routes/hub";
import { routeForIncoming, openExternal } from "@/routes/links";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { hourReminders, useReminders } from "@/store/reminders";
import { forgetSavedReadings, useSavedReadings } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";
import { calendarChurchParam, calendarFacts } from "@/screens/CalendarParts";
import { dailyTargetFor, licenceNameFrom } from "@/screens/ItemScreen";
import { resetParishChecks } from "@/screens/myParish";
import { parishCardLines, parishDirectionsUrl, parishMapsSearchUrl } from "@/screens/parishes";
import {
  searchFilter,
  searchFocus,
  searchPath,
  searchQuery,
  searchScope,
  sectionSearchHref,
} from "@/screens/search";
import { refreshLabel } from "@/screens/SectionParts";
import {
  matchSacrament,
  OPEN_ACTION,
  SACRAMENT_GROUPS,
  SECTION_KEYS,
  sectionCardLines,
  sectionForItem,
  sectionHero,
} from "@/screens/sections";
import { addDays, calendarDateParam, startOfWeek, weekDates } from "@/screens/time";

import { choicesIn, stands } from "./support/reader";

jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    status: "denied",
    canAskAgain: false,
  })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 30.28597, longitude: -81.54194 },
  })),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));

const v = (code: string, label: string, status: string, text: string) => ({
  code,
  label,
  lang: code,
  status,
  preserve: code === "la" || code === "el",
  text,
  stanzas: [{ lines: [{ kind: "spoken", runs: [{ text, role: "text" }] }] }],
});

const HAIL_MARY = {
  slug: "hail-mary",
  title: "Hail Mary",
  url: "https://etviafidei.com/prayers/hail-mary",
  shown: "en",
  variants: [
    v("en", "English", "received", "Hail Mary, full of grace"),
    v("la", "Latin", "received", "Ave Maria, gratia plena"),
    v("es", "Spanish", "machine", "Dios te salve, María"),
  ],
};

const SAINT_ROW = {
  id: "s1",
  type: "saint",
  slug: "saint-catherine-laboure",
  title: "Saint Catherine Labouré",
  subtitle: "Religious · Feast November 28",
  url: "https://etviafidei.com/saints/saint-catherine-laboure",
};

const ROMAN_DAY = {
  date: "2026-11-28",
  calendar: {
    church: "roman",
    available: true,
    id: "roman-us",
    name: "Roman Calendar for the United States",
  },
  day: {
    date: "2026-11-28",
    celebration: "Saturday of the 34th Week in Ordinary Time",
    color: "Green",
    seasonLabel: "Ordinary Time",
    rankLabel: "Weekday",
    sundayCycle: "A",
    weekdayCycle: "II",
    lang: "en",
  },
  readings: {
    date: "2026-11-28",
    title: "Saturday of the 34th Week in Ordinary Time",
    hasText: true,
    sourceUrl: "https://bible.usccb.org/bible/readings/112826.cfm",
    sourceName: "USCCB",
    masses: [
      {
        variant: null,
        label: "Saturday Mass",
        isActive: true,
        url: "https://etviafidei.com/liturgy/readings?date=2026-11-28&mass=day",
      },
      {
        variant: "evening",
        label: "Sunday Vigil (Saturday evening)",
        isActive: false,
        url: "https://etviafidei.com/liturgy/readings?date=2026-11-28&mass=vigil",
      },
    ],
    sections: [
      {
        kind: "FIRST_READING",
        label: "First Reading",
        citation: "Rv 22:1-7",
        reference: "Revelation 22:1-7",
        body: "And he showed me a river of water of life",
        layout: { form: "prose", paragraphs: ["And he showed me a river of water of life"] },
      },
      {
        kind: "GOSPEL",
        label: "Gospel",
        citation: "Lk 21:34-36",
        reference: "Luke 21:34-36",
        body: null,
      },
    ],
  },
  saints: [SAINT_ROW],
  prayerOfTheDay: {
    id: "p1",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian",
    url: "",
  },
};

const CATALOG = {
  sections: [
    {
      key: "prayers",
      title: "Prayers",
      url: "",
      types: ["prayer"],
      count: 1028,
      filters: [{ key: "marian", label: "Marian", count: 103 }],
    },
    { key: "novenas", title: "Novenas", url: "", types: ["novena"], count: 104, filters: [] },
    {
      key: "sacraments",
      title: "Sacraments",
      url: "",
      types: ["sacrament"],
      count: 7,
      filters: [],
    },
    {
      key: "history",
      title: "History",
      url: "",
      types: ["history-event"],
      count: 1529,
      filters: [{ key: "councils", label: "Councils", count: 69 }],
    },
  ],
};

const GUIDE = {
  id: "g1",
  type: "guide",
  slug: "how-to-pray-the-rosary",
  title: "How to Pray the Rosary",
  url: "https://etviafidei.com/guides/how-to-pray-the-rosary",
  body: {
    kind: "rosary",
    eyebrow: "Rosary",
    lede: "Pray the Rosary step by step.",
    stepCount: 1,
    durationLabel: "About 20 minutes",
    outline: [
      { id: "guide-steps", title: "Steps" },
      { id: "guide-mysteries", title: "The Mysteries" },
      { id: "guide-prayers", title: "Prayers of this guide" },
    ],
    sections: [
      {
        id: "guide-steps",
        heading: "Steps",
        content: {
          kind: "steps",
          steps: [
            {
              order: 1,
              title: "Make the Sign of the Cross",
              body: [
                {
                  kind: "text",
                  text: "Pray the Hail Mary now.",
                  mentions: [{ slug: "hail-mary", start: 9, end: 18 }],
                },
              ],
            },
          ],
        },
      },
    ],
    rosary: {
      todaySet: "joyful",
      sets: [
        {
          key: "joyful",
          name: "Joyful Mysteries",
          days: "Monday & Saturday",
          mysteries: [
            { number: 1, name: "The Annunciation", scripture: "Luke 1:26–38", fruit: "Humility" },
          ],
        },
        {
          key: "sorrowful",
          name: "Sorrowful Mysteries",
          days: "Tuesday & Friday",
          mysteries: [{ number: 1, name: "The Agony in the Garden", fruit: "Sorrow for sin" }],
        },
      ],
    },
    prayers: [HAIL_MARY],
    prayersOrdered: true,
    prayersHeading: "Prayers of this guide",
  },
  prayAlong: { kind: "guide", slug: "how-to-pray-the-rosary", set: "joyful" },
};

const NOVENA = {
  id: "n1",
  type: "novena",
  slug: "divine-mercy-novena",
  title: "Divine Mercy Novena",
  url: "https://etviafidei.com/novenas/divine-mercy-novena",
  body: {
    facts: [{ label: "Begins", value: "Good Friday" }],
    sections: [
      {
        id: "days",
        heading: "Days",
        content: {
          kind: "disclosures",
          dayTitlesAreIntentions: true,
          items: [
            {
              eyebrow: "Day 1",
              title: "All mankind, especially sinners",
              body: [{ kind: "spoken", lines: ["Eternal Father, I offer You"] }],
              authorizedTextUrl: "https://www.thedivinemercy.org/message/devotions/novena/firstday",
            },
          ],
        },
      },
    ],
    prayers: [],
  },
};

const SACRAMENT = {
  id: "c1",
  type: "sacrament",
  slug: "baptism",
  title: "Baptism",
  url: "https://etviafidei.com/sacraments/baptism",
  body: {
    eyebrow: "Sacrament of Christian Initiation",
    sections: [
      {
        id: "matterAndForm",
        heading: "Matter and form",
        content: { kind: "pairs", pairs: [{ label: "Matter", value: "Natural water" }] },
      },
      {
        id: "effects",
        heading: "Effects",
        content: { kind: "list", ordered: false, items: ["Forgiveness of sins"] },
      },
    ],
  },
};

const SAINT = {
  id: "s1",
  type: "saint",
  slug: "saint-catherine-laboure",
  title: "Saint Catherine Labouré",
  subtitle: "Religious, patron of the elderly · Feast November 28",
  url: "https://etviafidei.com/saints/saint-catherine-laboure",
  body: {
    facts: [
      { label: "Patron of", value: "the elderly" },
      { label: "Feast day", value: "November 28" },
    ],
    sections: [
      {
        id: "biography",
        heading: null,
        content: {
          kind: "blocks",
          blocks: [{ kind: "text", text: "A Daughter of Charity in Paris." }],
        },
      },
    ],
  },
  credit: null,
};

const PARISH_ROW = {
  id: "pa1",
  type: "parish",
  slug: "blessed-trinity-catholic-church-jacksonville",
  title: "Blessed Trinity Catholic Church",
  designationLabel: "Parish",
  place: "Jacksonville, Florida",
  country: "United States",
  countryCode: "US",
  url: "https://etviafidei.com/parishes/blessed-trinity-catholic-church-jacksonville",
};

const PARISH = {
  id: "pa1",
  type: "parish",
  slug: "blessed-trinity-catholic-church-jacksonville",
  title: "Blessed Trinity Catholic Church",
  url: "https://etviafidei.com/parishes/blessed-trinity-catholic-church-jacksonville",
  body: {
    name: "Blessed Trinity Catholic Church",
    designationLabel: "Parish",
    addressLines: ["10472 Beach Boulevard", "Jacksonville, Florida 32246", "United States"],
    directions: {
      query: "30.28,-81.54",
      appleMapsUrl: "https://maps.apple.com/?ll=30.28,-81.54",
      googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=30.28%2C-81.54",
    },
    attribution: {
      text: "Map data © OpenStreetMap contributors",
      url: "https://www.openstreetmap.org/copyright",
    },
  },
};

type Q = Record<string, unknown>;
const page = (n: number, total: number, size = 30) => ({
  number: n,
  size,
  total,
  count: Math.ceil(total / size),
});
const source = (key: string, title: string, extra: Record<string, unknown> = {}) => ({
  key,
  title,
  titleLang: null,
  author: null,
  edition: null,
  publisher: null,
  year: null,
  url: `https://${key}.example.org/`,
  licence: {
    key: "copyright-linked",
    label: "Copyright of its publisher; linked, not reproduced",
    url: null,
  },
  credit: null,
  note: null,
  ...extra,
});

const FIXTURES: Record<string, (q: Q) => unknown> = {
  "/sources": (q) =>
    Number(q.page ?? 1) === 2
      ? {
          letter: null,
          page: 2,
          pages: 2,
          total: 3,
          letters: [],
          items: [source("vatican-va", "The Holy See")],
        }
      : {
          letter: null,
          page: 1,
          pages: 2,
          total: 3,
          letters: [{ letter: "A", count: 1 }],
          items: [
            source("aleteia", "Aleteia"),
            source("catechism", "Catechism of the Catholic Church", {
              edition: "Second edition",
              publisher: "Libreria Editrice Vaticana",
              year: "1997",
              licence: {
                key: "public-domain",
                label: "Public domain",
                url: "https://creativecommons.org/publicdomain/mark/1.0/",
              },
            }),
          ],
        },
  "/items/by-id/cmphailmary0001/sources": () => ({
    id: "cmphailmary0001",
    uses: [
      {
        role: "facts",
        roleLabel: "Facts and references.",
        source: source("catechism", "Catechism of the Catholic Church", {
          edition: "Second edition",
        }),
        pages: ["https://www.vatican.va/archive/ENG0015/__P9.HTM"],
        article: null,
      },
      {
        role: "adapted",
        roleLabel: "Text adapted.",
        source: source("wikipedia", "Wikipedia", {
          licence: {
            key: "cc-by-sa-4",
            label: "CC BY-SA 4.0",
            url: "https://creativecommons.org/licenses/by-sa/4.0/",
          },
        }),
        pages: ["https://en.wikipedia.org/wiki/Hail_Mary"],
        article: {
          title: "Hail Mary",
          url: "https://en.wikipedia.org/wiki/Hail_Mary",
          historyUrl: "https://en.wikipedia.org/w/index.php?title=Hail_Mary&action=history",
        },
      },
    ],
  }),
  "/today": (q) =>
    q.church && q.church !== "roman"
      ? {
          date: (q.date as string) ?? ROMAN_DAY.date,
          calendar: {
            church: q.church,
            available: false,
            id: null,
            name: null,
            message: "The calendar of this Church is not yet available in Via Fidei.",
          },
          day: null,
          readings: null,
          saints: [],
          prayerOfTheDay: ROMAN_DAY.prayerOfTheDay,
        }
      : { ...ROMAN_DAY, date: (q.date as string) ?? ROMAN_DAY.date },
  "/catalog": () => CATALOG,
  // The week strip's colours (§4.14): every day green, the fourth day white.
  "/readings/week": (q) => ({
    start: q.start,
    calendar: ROMAN_DAY.calendar,
    days: weekDates(q.start as string).map((date, i) => ({
      date,
      day: { ...ROMAN_DAY.day, date, color: i === 3 ? "white" : "green" },
      readings: null,
    })),
    complete: true,
  }),
  "/sections/prayers/items": (q) => ({
    section: "prayers",
    filter: q.filter ?? null,
    q: q.q ?? "",
    items:
      Number(q.page ?? 1) === 1
        ? [
            {
              id: "p1",
              type: "prayer",
              slug: "hail-mary",
              title: "Hail Mary",
              // As the API sends it: the stored subtitle, and the website's category as meta.
              subtitle: "Marian prayer · Latin text",
              meta: ["Marian"],
              url: "",
            },
          ]
        : [{ id: "p2", type: "prayer", slug: "our-father", title: "Our Father", url: "" }],
    page: page(Number(q.page ?? 1), 31),
  }),
  "/sections/novenas/items": () => ({
    section: "novenas",
    items: [
      {
        id: "n1",
        type: "novena",
        slug: "divine-mercy-novena",
        title: "Divine Mercy Novena",
        excerpt: "Nine days before Divine Mercy Sunday.",
        url: "",
      },
    ],
    page: page(1, 1),
  }),
  // Out of the Catechism's order on purpose: the page sets them in its three groups.
  "/sections/sacraments/items": () => ({
    section: "sacraments",
    items: [
      ["s7", "matrimony", "Matrimony"],
      ["s2", "holy-eucharist", "The Holy Eucharist"],
      ["s5", "anointing-of-the-sick", "Anointing of the Sick"],
      ["s1", "baptism", "Baptism"],
      ["s6", "holy-orders", "Holy Orders"],
      ["s4", "reconciliation", "Reconciliation"],
      ["s3", "confirmation", "Confirmation"],
    ].map(([id, slug, title]) => ({
      id,
      type: "sacrament",
      slug,
      title,
      subtitle: "Sacrament of Christian Initiation",
      url: "",
    })),
    page: page(1, 7),
  }),
  "/history/events": () => ({
    theme: "all",
    era: null,
    items: [
      {
        slug: "pentecost",
        type: "history-event",
        title: "Pentecost",
        year: 33,
        dateLabel: "c. 33",
        kindLabel: "Event",
        location: "Jerusalem",
        context: "The Holy Spirit descends on the Apostles.",
        links: [
          {
            label: "Saint Peter the Apostle",
            url: "https://etviafidei.com/saints/saint-peter",
            external: false,
          },
        ],
        url: "",
      },
    ],
    page: page(1, 1, 60),
  }),
  "/items/prayer/hail-mary": () => ({
    id: "cmphailmary0001",
    type: "prayer",
    slug: "hail-mary",
    title: "Hail Mary",
    subtitle: "Marian prayer",
    url: "https://etviafidei.com/prayers/hail-mary",
    body: { prayerType: "marian", prayer: HAIL_MARY },
    language: { requested: "en", shown: "en", machineTranslated: false },
    prayAlong: { kind: "prayer", slug: "hail-mary" },
  }),
  "/items/guide/how-to-pray-the-rosary": () => GUIDE,
  "/items/novena/divine-mercy-novena": () => NOVENA,
  "/items/sacrament/baptism": () => SACRAMENT,
  "/items/saint/saint-catherine-laboure": () => SAINT,
  "/items/parish/blessed-trinity-catholic-church-jacksonville": () => PARISH,
  // Withdrawn on official evidence, nothing in its place (§4.4).
  "/items/parish/saint-gone-chapel": () => {
    throw new ApiError("withdrawn", 410, { reason: "closed" });
  },
  // An old address the server answers with 308 to the parish that took its place (the
  // phone's fetch follows it; what comes back is the parish kept).
  "/items/parish/old-saint-anne": () => ({
    ...PARISH,
    id: "pa2",
    slug: "saint-anne-and-saint-joachim",
    title: "Saint Anne and Saint Joachim",
    url: "https://etviafidei.com/parishes/saint-anne-and-saint-joachim",
  }),
  "/parishes": () => ({ items: [PARISH_ROW], page: page(1, 1) }),
  "/search": () => ({
    q: "rosary",
    items: [
      {
        id: "g1",
        type: "guide",
        slug: "how-to-pray-the-rosary",
        title: "Rosary",
        typeLabel: "Guide",
        tier: 0,
        url: "",
      },
      {
        id: "pa2",
        type: "parish",
        slug: "rosary-chapel-paducah",
        title: "Rosary Chapel",
        typeLabel: "Parish",
        place: "Paducah, KY",
        tier: 1,
        url: "",
      },
    ],
    page: page(1, 2),
  }),
};

const calls: { path: string; query: Q }[] = [];
/** The network switch, and what this "phone" has saved (as the real client keeps it). */
const mockNet = { offline: false, saved: new Map<string, unknown>() };
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const get = async (p: string, opts: { query?: Q } = {}) => {
    calls.push({ path: p, query: opts.query ?? {} });
    const k = `${p}|${JSON.stringify(opts.query ?? {})}`;
    if (mockNet.offline) {
      if (mockNet.saved.has(k)) return { data: mockNet.saved.get(k), source: "cache", stale: true };
      throw new ApiError("offline", 0);
    }
    const f = FIXTURES[p];
    if (f) {
      const data = f(opts.query ?? {});
      mockNet.saved.set(k, data);
      return { data, source: "network", stale: false };
    }
    throw new ApiError("not_found", 404);
  };
  return {
    getApiClient: () => ({
      cached: async () => null,
      get,
      store: async () => undefined,
      keep: async () => undefined,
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

/**
 * Round 4: `mockNet.offline` is the website not answering while the phone tells of its network
 * (expo-network, jest.setup.js): Via Fidei is not answering, never "You're offline".
 */
const NOT_SAVED_NO_ANSWER =
  "Via Fidei isn't answering right now, and this hasn't been saved on this device yet.";
const SAVED_NO_ANSWER =
  "Via Fidei isn't answering right now. Showing what was saved on this device.";

type HostNode = {
  type?: unknown;
  props: { contentContainerStyle?: unknown };
  children?: unknown[];
};
/** The first scroller inside the screen with this test id (screens under it are mounted too). */
function scrollerIn(testID: string): HostNode {
  const find = (n: HostNode): HostNode | null => {
    if (n.type === "RCTScrollView") return n;
    for (const c of n.children ?? []) {
      const hit = typeof c === "object" && c ? find(c as HostNode) : null;
      if (hit) return hit;
    }
    return null;
  };
  const hit = find(screen.getByTestId(testID) as unknown as HostNode);
  if (!hit) throw new Error(`no scroller in ${testID}`);
  return hit;
}

/** React Native's test window (750 x 1334 at text size 2), as each test starts. */
const DEFAULT_WINDOW = { width: 750, height: 1334, scale: 2, fontScale: 2 };

/** A window for one test (reset before the next); set before anything is drawn. */
function windowOf(width: number, fontScale = 1) {
  const window = { width, height: 1000, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

beforeEach(async () => {
  Dimensions.set({ window: DEFAULT_WINDOW, screen: DEFAULT_WINDOW });
  calls.length = 0;
  mockNet.offline = false;
  mockNet.saved.clear();
  await act(async () => {
    useSettings.setState({
      appearance: "light",
      locale: null,
      church: "roman",
      myParish: null,
      prayerLanguage: null,
    });
    useFavorites.setState({ items: [] });
    useLists.setState({ lists: {} });
    useSettings.setState({ parishNotice: null });
    useAccount.setState({ user: null, syncedUserId: null });
    // 1.2's sign-in wall: every page here is the signed-in app's (signed out: the landing).
    signedInForTests();
  });
  resetParishChecks();
});

// 1.2: Today's page is gone (the Explore tab opens on the website's home page); what it showed
// of a day lives on in the Calendar's day, and these tests follow it there.
describe("Calendar day (Today's parts)", () => {
  it("opens as the website's calendar: The Church's Year, Liturgical Calendar, its sentence", async () => {
    await openInApp("/calendar");
    const heading = await screen.findByRole("header", { name: "Liturgical Calendar" });
    expect(heading.props.testID).toBe("screen-title");
    expect(screen.getByText("The Church's Year")).toBeTruthy();
    expect(
      screen.getByText("The annual cycle of seasons and days observed in Christian tradition."),
    ).toBeTruthy();
  });

  it("names the day, its season, rank and colour in words, then the readings, saints and prayer", async () => {
    await openInApp("/calendar");
    expect(
      await screen.findByRole("header", { name: "Saturday of the 34th Week in Ordinary Time" }),
    ).toBeTruthy();
    expect(screen.getByText("Ordinary Time")).toBeTruthy();
    expect(screen.getByLabelText("Rank: Weekday")).toBeTruthy();
    expect(screen.getByLabelText("Liturgical color: Green")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Readings" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "First Reading" })).toBeTruthy();
    expect(screen.getByText("And he showed me a river of water of life")).toBeTruthy();
    // A reading without verified text says so and links to the source.
    expect(screen.getByRole("link", { name: "Read it at USCCB" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Saturday Mass" })).toBeSelected();
    expect(screen.getByRole("header", { name: "Saints of the day" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Saint Catherine Labouré. Religious, Feast November 28" }),
    ).toBeTruthy();
    expect(screen.getByRole("header", { name: "Prayer of the Day" })).toBeTruthy();
    const call = calls.find((c) => c.path === "/today" && c.query.date === todayHere());
    expect(call?.query.church).toBe("roman");
    expect(call?.query.tz).toBeTruthy();
  });

  it("the calendar is the website's panel: Choose a date and Church, then the season, the celebration, the date, the facts, the readings' title", async () => {
    await openInApp("/calendar");
    const title = await screen.findByTestId("celebration");
    const panel = screen.getByTestId("calendar-panel");
    // The controls first, as the website's (.vf-calendar-controls), each one stop.
    const controls = within(screen.getByTestId("calendar-controls")).getAllByRole("button");
    expect(controls.map((c) => c.props.accessibilityLabel)).toEqual([
      expect.stringMatching(/^Choose a date, \w+day, \w+ \d+, \d{4}$/),
      "Church, Roman (Latin)",
    ]);
    // The day: the season beside its colour's swatch, the celebration as the panel's heading
    // (the website's, left-aligned), the whole date under it.
    expect(within(panel).getByTestId("day-season")).toHaveTextContent("Ordinary Time");
    expect(within(panel).getByTestId("day-swatch", { includeHiddenElements: true })).toBeTruthy();
    expect(title.props.accessibilityRole).toBe("header");
    const words = within(title).getByText(title.props.accessibilityLabel as string);
    expect(StyleSheet.flatten(words.props.style).textAlign).toBeUndefined();
    expect(screen.getByTestId("day-date")).toHaveTextContent(/^\w+day, \w+ \d+, \d{4}$/);
    // Rank, Liturgical color, Sunday cycle, Weekday cycle, in the website's order.
    const facts = within(screen.getByTestId("facts"))
      .getAllByLabelText(/: /)
      .map((f) => f.props.accessibilityLabel);
    expect(facts).toEqual([
      "Rank: Weekday",
      "Liturgical color: Green",
      "Sunday cycle: Year A",
      "Weekday cycle: Year II",
    ]);
    expect(screen.getByTestId("day-calendar")).toHaveTextContent(
      "Roman Calendar for the United States",
    );
    // The readings under the Mass they belong to, as the website's calendar names it.
    expect(within(panel).getByTestId("readings-title")).toHaveTextContent(
      "Saturday of the 34th Week in Ordinary Time",
    );
    // The saints and the prayer of the day come after the panel.
    expect(within(panel).queryByTestId("day-saints")).toBeNull();
    expect(screen.getByTestId("day-saints")).toBeTruthy();
  });

  it("the readings' title line carries the Lectionary number, as the website's", async () => {
    const plain = FIXTURES["/today"]!;
    FIXTURES["/today"] = (q) => {
      const d = plain(q) as { readings?: Record<string, unknown> | null };
      return d.readings ? { ...d, readings: { ...d.readings, lectionaryNumber: "508" } } : d;
    };
    try {
      await openInApp("/calendar");
      const line = await screen.findByTestId("readings-title");
      expect(line).toHaveTextContent("Saturday of the 34th Week in Ordinary Time · Lectionary 508");
      expect(line.props.accessibilityLabel).toBe(
        "Saturday of the 34th Week in Ordinary Time, Lectionary 508",
      );
    } finally {
      FIXTURES["/today"] = plain;
    }
  });

  it("a holy day of obligation is said beside its rank (the website's Rank fact)", () => {
    const t = Object.assign(
      (k: string, v?: Record<string, string | number>) => translate("en", k as never, v),
      {
        locale: "en" as const,
        speechLanguage: "en-US",
      },
    );
    expect(
      calendarFacts(t as never, {
        date: "2026-12-08",
        celebration: "The Immaculate Conception",
        rank: "SOLEMNITY",
        rankLabel: "Solemnity",
        color: "white",
        sundayCycle: "A",
        weekdayCycle: "II",
        holyDayOfObligation: true,
        obligationLabel: "Holy day of obligation",
      }).map((f) => `${f.label}: ${f.value}`),
    ).toEqual([
      "Rank: Solemnity · Holy day of obligation",
      "Liturgical color: White",
      "Sunday cycle: Year A",
      "Weekday cycle: Year II",
    ]);
  });

  it("jump chips move the screen reader to their section's heading", async () => {
    const spy = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    try {
      await openInApp("/calendar");
      const chips = await screen.findByTestId("jump-chips");
      const names = within(chips)
        .getAllByRole("button")
        .map((b) => b.props.accessibilityLabel);
      expect(names).toEqual(["Readings", "Saints", "Prayer"]);
      const saints = within(chips).getByRole("button", { name: "Saints" });
      expect(saints.props.accessibilityHint).toBe("Moves to the section.");
      await named();
      spy.mockClear();
      await fireEvent.press(saints);
      // renderRouter runs on fake timers: the jump focuses its heading 250 ms later.
      await act(async () => jest.advanceTimersByTime(300));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0]![1]).toBe("focus");
    } finally {
      spy.mockRestore();
    }
  });

  it("the prayer of the day offers Pray along in the website's boxes, without leaving the day", async () => {
    await openInApp("/calendar");
    const pray = await screen.findByRole("button", { name: "Pray along: Hail Mary" });
    // The round megaphone: its name is only spoken.
    expect(pray).not.toHaveTextContent("Pray along");
    expect(screen.getByRole("button", { name: "Voice and speed, 1×" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Hail Mary. Marian" })).toBeTruthy();
  });

  it("on an expanded window the month is on the left and the whole day on the right", async () => {
    windowOf(1180);
    await openInApp("/calendar");
    await screen.findByTestId("day-readings");
    const left = screen.getByTestId("column-left");
    const right = screen.getByTestId("column-right");
    expect(within(left).getByTestId("calendar-month-pane")).toBeTruthy();
    expect(within(right).getByTestId("day-readings")).toBeTruthy();
    expect(within(right).getByTestId("day-saints")).toBeTruthy();
    expect(within(right).getByTestId("day-prayer")).toBeTruthy();
  });

  it("after a Church change offline, the day never shows the Roman day under it", async () => {
    await openInApp("/calendar");
    expect(
      await screen.findByRole("header", { name: "Saturday of the 34th Week in Ordinary Time" }),
    ).toBeTruthy();
    mockNet.offline = true;
    await act(async () => useSettings.getState().setChurch("byzantine"));
    expect(await screen.findByText(NOT_SAVED_NO_ANSWER)).toBeTruthy();
    expect(screen.queryAllByText("Saturday of the 34th Week in Ordinary Time")).toEqual([]);
    expect(screen.queryByText("Roman Calendar for the United States")).toBeNull();
    mockNet.offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("The calendar of this Church is not yet available in Via Fidei."),
    ).toBeTruthy();
  });

  it("a link may ask for a day: /calendar?date= opens on that day, never first on today", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    const before = calls.length;
    await act(async () => router.push("/calendar?date=2026-12-25"));
    const asked = () => calls.slice(before).filter((c) => c.path === "/today");
    await waitFor(() => expect(asked().length).toBeGreaterThan(0));
    expect(asked().map((c) => c.query.date)).toEqual(asked().map(() => "2026-12-25"));
  });

  it("a link to the readings (?part=readings) scrolls to them and puts the screen reader on them", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await openInApp("/calendar?date=2026-11-28&part=readings");
    await screen.findByTestId("anchor-day-readings");
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    const node = focus.mock.calls.at(-1)?.[0] as { props?: { testID?: string } } | undefined;
    expect(node?.props?.testID).toBe("anchor-day-readings");
    focus.mockRestore();
  });

  it("an anticipated Mass's link (?mass=vigil) opens the calendar with that Mass chosen", async () => {
    await openInApp("/calendar?date=2026-11-28&mass=vigil&part=readings");
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/readings" && c.query.mass === "vigil")).toBe(true),
    );
  });

  it("Save beside the day's readings keeps them in Saved › Saved Readings: state spoken, said, asked before it goes (1.3)", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await act(async () => forgetSavedReadings());
    try {
      await openInApp("/calendar?date=2026-11-28&part=readings");
      const box = await screen.findByRole("togglebutton", { name: "Save" });
      expect(stands(box)).toMatchObject({ checked: false });
      expect(box.props.accessibilityHint).toBe("Keeps these readings in Saved Readings, in Saved.");
      await named();
      // Under the readings' title line, before the readings themselves.
      const readings = within(screen.getByTestId("readings"));
      expect(readings.getByTestId("readings-title")).toBeTruthy();
      await fireEvent.press(box);
      expect(useSavedReadings.getState().items).toEqual([
        expect.objectContaining({
          date: "2026-11-28",
          church: "roman",
          mass: null,
          variant: null,
          title: "Saturday of the 34th Week in Ordinary Time",
        }),
      ]);
      expect(useSavedReadings.getState().owner).toBe("test-member");
      expect(useSavedReadings.getState().pending).toEqual([
        expect.objectContaining({ op: "put", title: "Saturday of the 34th Week in Ordinary Time" }),
      ]);
      await spoken();
      expect(said).toHaveBeenCalledWith(
        "Saturday of the 34th Week in Ordinary Time added to Saved Readings.",
        { queue: true },
      );
      const on = screen.getByRole("togglebutton", { name: "Saved" });
      expect(stands(on)).toMatchObject({ checked: true });
      expect(on.props.accessibilityHint).toBe(
        "They are in Saved Readings. Removes them, after asking.",
      );
      // Saved by a double press: its second half does not ask to remove what its first one saved.
      await fireEvent.press(on);
      expect(alert).not.toHaveBeenCalled();
      await named();
      await fireEvent.press(on);
      const [title, , buttons] = alert.mock.calls[0]! as [string, string, AlertButton[]];
      expect(title).toBe("Remove these readings from Saved Readings?");
      expect(useSavedReadings.getState().items).toHaveLength(1);
      await act(async () => buttons.find((b) => b.style === "destructive")!.onPress!());
      expect(useSavedReadings.getState().items).toEqual([]);
      expect(useSavedReadings.getState().pending).toEqual([
        expect.objectContaining({ op: "delete" }),
      ]);
      await spoken();
      expect(said).toHaveBeenCalledWith(
        "Saturday of the 34th Week in Ordinary Time removed from Saved Readings.",
        { queue: true },
      );
      expect(stands(screen.getByRole("togglebutton", { name: "Save" }))).toMatchObject({
        checked: false,
      });
    } finally {
      // Later tests spy on the same functions and read their first call.
      alert.mockRestore();
      said.mockRestore();
      await act(async () => forgetSavedReadings());
    }
  });

  it("a link may name the Church (?church=): the page shows it, the member's setting stays until they choose (1.3)", async () => {
    await openInApp("/calendar?date=2026-11-28&part=readings&church=byzantine");
    expect(await screen.findByRole("button", { name: "Church, Byzantine" })).toBeTruthy();
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.path === "/today" && c.query.date === "2026-11-28" && c.query.church === "byzantine",
        ),
      ).toBe(true),
    );
    expect(useSettings.getState().church).toBe("roman");
    // Choosing a Church here is the member's own choice again.
    await fireEvent.press(screen.getByRole("button", { name: "Church, Byzantine" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Roman (Latin)" }));
    expect(useSettings.getState().church).toBe("roman");
    expect(await screen.findByRole("button", { name: "Church, Roman (Latin)" })).toBeTruthy();
    // An unknown Church in a link is ignored.
    expect(calendarChurchParam("martian")).toBeNull();
    expect(calendarChurchParam("syro-malabar")).toBe("syro-malabar");
    expect(calendarChurchParam(undefined)).toBeNull();
  });

  it("choosing the vigil Mass loads its readings", async () => {
    await openInApp("/calendar");
    await fireEvent.press(
      await screen.findByRole("button", { name: "Sunday Vigil (Saturday evening)" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/readings" && c.query.mass === "vigil")).toBe(true),
    );
  });
});

describe("Section lists", () => {
  it("a list opens as the website's: its label, its title (the heading) and its sentence", async () => {
    await renderRouter(APP, { initialUrl: "/explore/novenas" });
    const heading = await screen.findByRole("header", { name: "Novenas" });
    expect(heading.props.testID).toBe("screen-title");
    expect(screen.getByText("Nine days of prayer")).toBeTruthy();
    expect(screen.getByText(/^A novena is a prayer made over nine days/)).toBeTruthy();
    // No search field of its own: the Explore header's search bar, in the same words as the
    // website's list search, looks in this section.
    expect(screen.getAllByLabelText("Search novenas").map((n) => n.props.testID)).toEqual([
      "header-search",
    ]);
    // Each card is one stop: its title, then its sentence.
    expect(
      await screen.findByRole("link", {
        name: "Divine Mercy Novena. Nine days before Divine Mercy Sunday.",
      }),
    ).toBeTruthy();
  });

  it("the sacraments stand in the Catechism's three groups, in its order, each under its heading", async () => {
    await renderRouter(APP, { initialUrl: "/explore/sacraments" });
    const groups = [
      "Sacraments of Christian Initiation",
      "Sacraments of Healing",
      "Sacraments at the Service of Communion",
    ];
    for (const name of groups) expect(await screen.findByRole("header", { name })).toBeTruthy();
    const order = screen
      .getAllByRole("link")
      .map((n) => n.props.accessibilityLabel as string)
      .filter((name) =>
        /^(Baptism|Confirmation|Holy Communion|Confession|Anointing|Holy Orders|Matrimony)/.test(
          name,
        ),
      );
    // The website's canonical names, not the rows' ("The Holy Eucharist", "Reconciliation"),
    // and nothing else on the card (no subtitle).
    expect(order).toEqual([
      "Baptism",
      "Confirmation",
      "Holy Communion",
      "Confession",
      "Anointing of the Sick",
      "Holy Orders",
      "Matrimony",
    ]);
    expect(screen.queryByText("Sacrament of Christian Initiation")).toBeNull();
    // Each card has the website's gold badge (decoration: not in the accessibility tree).
    for (const badge of ["baptism", "eucharist", "confession", "holy-orders"]) {
      expect(
        screen.getByTestId(`sacrament-badge-${badge}`, { includeHiddenElements: true }),
      ).toBeTruthy();
    }
    // A card still opens the row's own page.
    await fireEvent.press(screen.getByRole("link", { name: "Holy Communion" }));
    await waitFor(() => expect(screen.getByTestId("screen-title")).toBeTruthy());
  });

  it("every list card carries the website's lines, not the API's subtitle", () => {
    const t = translatorFor("en");
    // Prayers: the category alone (no "Marian prayer · Latin text").
    expect(
      sectionCardLines("prayers", { subtitle: "Marian prayer · Latin text", meta: ["Marian"] }, t),
    ).toEqual(["Marian"]);
    expect(sectionCardLines("prayers", { subtitle: "Catholic prayer · Latin text" }, t)).toEqual(
      [],
    );
    // Saints: "Patron of …", then "Feast day: …", as two lines.
    expect(
      sectionCardLines(
        "saints",
        { subtitle: "Virgin, patron of the Americas · Feast January 1" },
        t,
      ),
    ).toEqual(["Patron of the Americas", "Feast day: January\u00a01"]);
    expect(sectionCardLines("saints", { subtitle: "Martyr · Feast November 28" }, t)).toEqual([
      "Feast day: November\u00a028",
    ]);
    // A subtitle in another shape is kept as it is.
    expect(
      sectionCardLines("saints", { subtitle: "Confesor, patrono de la Iglesia universal" }, t),
    ).toEqual(["Confesor, patrono de la Iglesia universal"]);
    // Novenas: no "Nine-day novena · begins …" line; their description and "Open →" follow.
    expect(
      sectionCardLines("novenas", { subtitle: "Nine-day novena · begins 16 December" }, t),
    ).toEqual([]);
    expect(OPEN_ACTION.has("novenas")).toBe(true);
    // Doctors: the epithet; Popes: the reign; Devotions: the kind.
    expect(
      sectionCardLines(
        "doctors",
        { subtitle: "Bishop · Doctor of the Church — Universal Doctor · Feast November 15" },
        t,
      ),
    ).toEqual(["Universal Doctor"]);
    expect(sectionCardLines("doctors", { subtitle: "Bishop · Doctor of the Church" }, t)).toEqual(
      [],
    );
    expect(
      sectionCardLines("popes", { subtitle: "Pope since 2025", meta: ["Since 2025"] }, t),
    ).toEqual(["Since 2025"]);
    expect(sectionCardLines("devotions", { subtitle: "Eucharistic devotion · 20 min" }, t)).toEqual(
      ["Eucharistic devotion"],
    );
  });

  it("on a tablet a card section is a grid of cards (3 to a row when expanded)", async () => {
    windowOf(1180);
    await renderRouter(APP, { initialUrl: "/explore/novenas" });
    expect(
      await screen.findByRole("link", {
        name: "Divine Mercy Novena. Nine days before Divine Mercy Sunday.",
      }),
    ).toBeTruthy();
    const list = scrollerIn("screen-section-novenas");
    expect(StyleSheet.flatten(list.props.contentContainerStyle as never).maxWidth).toBe(1080);
  });

  it("a list has filter chips that say selected, and Show more", async () => {
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    expect(await screen.findByRole("header", { name: "Prayers" })).toBeTruthy();
    // The website's "All" comes first and is the choice when nothing is filtered.
    expect(await screen.findByRole("button", { name: "All" })).toBeSelected();
    const marian = await screen.findByRole("button", { name: "Marian, 103" });
    expect(marian).not.toBeSelected();
    await fireEvent.press(marian);
    expect(await screen.findByRole("button", { name: "Marian, 103" })).toBeSelected();
    expect(useLists.getState().lists.prayers?.filter).toBe("marian");
    // Choosing the chosen radio again keeps it; "All" is the way back.
    await fireEvent.press(screen.getByRole("button", { name: "Marian, 103" }));
    expect(screen.getByRole("button", { name: "Marian, 103" })).toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "All" }));
    expect(await screen.findByRole("button", { name: "All" })).toBeSelected();
    expect(useLists.getState().lists.prayers?.filter).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Marian, 103" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByRole("link", { name: "Our Father" })).toBeTruthy();
    expect(screen.getByText("2 of 31")).toBeTruthy();
  });

  it("the filter survives leaving the list and coming back", async () => {
    await act(async () => useLists.getState().set("prayers", { filter: "marian" }));
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    expect(await screen.findByRole("button", { name: "Marian, 103" })).toBeSelected();
  });

  it("history is a timeline of accordions that say expanded or collapsed", async () => {
    await renderRouter(APP, { initialUrl: "/explore/history" });
    const row = await screen.findByRole("button", { name: "c. 33: Pentecost" });
    expect(stands(row)).toEqual({ expanded: false });
    // VoiceOver: "c. 33: Pentecost, collapsed, button. Opens here, on this page."
    expect(row.props.accessibilityValue).toMatchObject({ text: "collapsed" });
    expect(row.props.accessibilityHint).toBe("Opens here, on this page.");
    await fireEvent.press(row);
    expect(stands(screen.getByRole("button", { name: "c. 33: Pentecost" }))).toEqual({
      expanded: true,
    });
    expect(screen.getByRole("link", { name: "Saint Peter the Apostle" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Oldest first" })).toBeSelected();
  });

  it("a link of an event opens the app's page, and one the app has no page for the browser", async () => {
    const opened = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const plain = FIXTURES["/history/events"]!;
    FIXTURES["/history/events"] = (query) => {
      const answer = plain(query) as { items: Record<string, unknown>[] };
      const links = [
        ...(answer.items[0]!.links as object[]),
        {
          label: "The miracle of Lanciano",
          url: "https://etviafidei.com/miracles/lanciano",
          external: false,
        },
      ];
      return { ...answer, items: [{ ...answer.items[0], links }] };
    };
    try {
      const app = await renderRouter(APP, { initialUrl: "/explore/history" });
      await fireEvent.press(await screen.findByRole("button", { name: "c. 33: Pentecost" }));
      const later = screen.getByRole("link", { name: "The miracle of Lanciano" });
      expect(later.props.accessibilityHint).toBe("Opens in your browser.");
      await fireEvent.press(later);
      expect(opened.mock.calls).toEqual([["https://etviafidei.com/miracles/lanciano?app=1"]]);
      const saint = screen.getByRole("link", { name: "Saint Peter the Apostle" });
      expect(saint.props.accessibilityHint).toBeUndefined();
      await fireEvent.press(saint);
      expect(app.getPathname()).toBe("/saints/saint-peter");
      expect(opened).toHaveBeenCalledTimes(1);
    } finally {
      FIXTURES["/history/events"] = plain;
      opened.mockRestore();
    }
  });

  it("History's theme filter is named once, without a doubled colon", async () => {
    const history = CATALOG.sections.find((x) => x.key === "history")!;
    const before = history.filters;
    history.filters = [
      { key: "councils", label: "Councils", count: 69 },
      { key: "popes", label: "Popes", count: 60 },
      { key: "saints", label: "Saints", count: 50 },
      { key: "missions", label: "Missions", count: 40 },
    ];
    try {
      await renderRouter(APP, { initialUrl: "/explore/history" });
      const trigger = await screen.findByTestId("filter-trigger");
      expect(trigger.props.accessibilityLabel).toBe("Filter the timeline by theme: All");
    } finally {
      history.filters = before;
    }
  });

  it("more than three filters fold into one Filter control, as on the website", async () => {
    const prayers = CATALOG.sections[0]!;
    const before = prayers.filters;
    prayers.filters = [
      { key: "marian", label: "Marian", count: 103 },
      { key: "saints", label: "Saints", count: 90 },
      { key: "morning", label: "Morning", count: 12 },
      { key: "evening", label: "Evening", count: 11 },
    ];
    try {
      await renderRouter(APP, { initialUrl: "/explore/prayers" });
      const trigger = await screen.findByRole("button", { name: "Filter Prayers: All" });
      expect(screen.queryByRole("button", { name: "Marian, 103" })).toBeNull();
      await fireEvent.press(trigger);
      const sheet = await screen.findByTestId("filter-sheet");
      expect(choicesIn(within(sheet))).toHaveLength(5);
      expect(within(sheet).getByRole("button", { name: "All" })).toBeSelected();
      await fireEvent.press(within(sheet).getByRole("button", { name: "Saints, 90" }));
      expect(useLists.getState().lists.prayers?.filter).toBe("saints");
      expect(
        await screen.findByRole("button", { name: "Filter Prayers: Saints, 90" }),
      ).toBeTruthy();
    } finally {
      prayers.filters = before;
    }
  });

  it("offline, a new search never lists the previous results under it", async () => {
    const r = await renderRouter(APP, { initialUrl: "/explore/prayers" });
    // A cold-start link waits for the tabs (1.2's sign-in wall), then opens over the main page.
    await waitFor(() => expect(r.getPathname()).toBe("/explore/prayers"));
    expect(await screen.findByRole("link", { name: "Hail Mary. Marian" })).toBeTruthy();
    mockNet.offline = true;
    await fireEvent.press(screen.getByRole("button", { name: "Marian, 103" }));
    expect(await screen.findByText(NOT_SAVED_NO_ANSWER)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Hail Mary. Marian" })).toBeNull();
  });

  it("every section of the ≡ menu's two levels opens the app's own page, its search a magnifier (1.3.1 M2, Q1)", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    const heading = (href: string) =>
      href === "/parishes"
        ? "Parishes"
        : href === "/calendar"
          ? "Liturgical Calendar"
          : translate("en", sectionHero(href.replace("/explore/", "") as never).title);
    const opened: string[] = [];
    for (const type of MENU_TYPES) {
      for (const section of type.sections) {
        await fireEvent.press(await screen.findByRole("button", { name: "Open menu" }));
        await fireEvent.press(await screen.findByTestId(`menu-${type.key}`));
        if (type.sections.length > 1) {
          // The type's own page first, then the section on it.
          await waitFor(() => expect(r.getPathname()).toBe(`/menu/${type.key}`));
          await fireEvent.press(await screen.findByTestId(`menu-section-${section.key}`));
        }
        await waitFor(() => expect(r.getPathname()).toBe(section.href));
        expect(await screen.findByRole("header", { name: heading(section.href) })).toBeTruthy();
        expect(screen.queryByRole("header", { name: "Page not found" })).toBeNull();
        // Q1: the magnifier at the top right, not a full bar, until it is pressed.
        expect(stands(screen.getByTestId("header-search"))).toEqual({
          expanded: false,
        });
        expect(screen.queryByTestId("header-search-input")).toBeNull();
        opened.push(section.href);
      }
    }
    expect(opened).toEqual([
      "/explore/prayers",
      "/explore/litanies",
      "/explore/devotions",
      "/explore/novenas",
      "/explore/saints",
      "/explore/our-lady",
      "/explore/doctors",
      "/explore/popes",
      "/explore/sacraments",
      "/parishes",
      "/explore/spiritual-life",
      "/explore/guides",
      "/explore/liturgy",
      "/calendar",
      "/explore/rites",
      "/explore/history",
      "/explore/church-documents",
    ]);
  });

  it("a website section link opens the app's list", () => {
    expect(routeForIncoming("https://etviafidei.com/litanies")).toBe("/explore/litanies");
    expect(routeForIncoming("https://etviafidei.com/history")).toBe("/explore/history");
    // 1.2: the website's parish list is the app's (Explore, under Sacraments), not My Parish.
    expect(routeForIncoming("https://etviafidei.com/parishes")).toBe("/parishes");
  });
});

describe("Item pages", () => {
  it.each([
    ["/prayers/hail-mary", "Hail Mary"],
    ["/guides/how-to-pray-the-rosary", null],
    ["/novenas/divine-mercy-novena", null],
    ["/sacraments/baptism", null],
    ["/saints/saint-catherine-laboure", null],
    ["/parishes/blessed-trinity-catholic-church-jacksonville", null],
  ])(
    "1.3.1 Q1: %s has the magnifier at the top right, not a full bar, and it opens the field",
    async (url, title) => {
      const r = await renderRouter(APP, { initialUrl: url });
      if (title) expect(await screen.findByRole("header", { name: title })).toBeTruthy();
      await waitFor(() => expect(r.getPathname()).toBe(url));
      const toggle = await screen.findByTestId("header-search");
      expect(toggle.props.accessibilityRole).toBe("button");
      expect(stands(toggle)).toEqual({ expanded: false });
      expect(toggle.props.accessibilityLabel).toMatch(/^Search /);
      expect(screen.queryByTestId("header-search-input")).toBeNull();
      // Back, the lockup, the magnifier, then the menu: the Explore bar.
      expect(screen.getByRole("button", { name: "Open menu" })).toBeTruthy();
      await fireEvent.press(toggle);
      const field = screen.getByTestId("header-search-input");
      expect(field.props.accessibilityLabel).toBe(toggle.props.accessibilityLabel);
      await fireEvent.press(screen.getByRole("button", { name: "Close search" }));
      expect(screen.queryByTestId("header-search-input")).toBeNull();
    },
  );

  it("a prayer is the title, the website's row of boxes, then the prayer with its language boxes", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    expect(await screen.findByRole("header", { name: "Hail Mary" })).toBeTruthy();
    expect(screen.queryByText("Marian prayer")).toBeNull();
    // The website's row under the title; the app's own boxes at the foot, after the prayer.
    const names = (id: string) =>
      within(screen.getByTestId(id))
        .getAllByRole(/button|togglebutton/)
        .map((n) => n.props.accessibilityLabel);
    expect(names("item-actions-row")).toEqual([
      "Pray along: Hail Mary",
      "Voice and speed, 1×",
      "Share Hail Mary",
      "Save",
    ]);
    expect(names("foot-actions-row")).toEqual(["Pray this daily", "Download for offline"]);
    // Read in that order: title, row, the prayer, then the foot.
    const order = screen.getAllByTestId(/^(item-actions-row|prayer-text|foot-actions-row)$/);
    expect([...new Set(order.map((n) => n.props.testID))]).toEqual([
      "item-actions-row",
      "prayer-text",
      "foot-actions-row",
    ]);
    // The vernacular is the prayer as shown; each other language is a toggle, off.
    const group = screen.getByLabelText("Hail Mary language");
    expect(within(group).queryByRole("togglebutton", { name: "English" })).toBeNull();
    const latin = within(group).getByRole("togglebutton", { name: "Latin" });
    expect(stands(latin)).toMatchObject({ checked: false });
    await fireEvent.press(latin);
    expect(screen.getByLabelText("Ave Maria, gratia plena")).toBeTruthy();
    expect(stands(within(group).getByRole("togglebutton", { name: "Latin" }))).toMatchObject({
      checked: true,
    });
    expect(screen.queryByTestId("machine-flag")).toBeNull();
    await fireEvent.press(within(group).getByRole("togglebutton", { name: "Spanish" }));
    expect(screen.getByTestId("machine-flag")).toHaveTextContent("Machine translation");
  });

  it("an item page's heading is never empty: the list's title, or what went wrong", async () => {
    // The list was seen online; the prayer itself was never opened, and now there is no network.
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    const row = await screen.findByRole("link", { name: "Hail Mary. Marian" });
    // On iOS every tab root loads at launch (native tabs), and Today's prayer of the day fetched
    // this same prayer; forget that copy, so the prayer has truly never been saved here.
    mockNet.saved.delete(`/items/prayer/hail-mary|${JSON.stringify({})}`);
    mockNet.offline = true;
    await fireEvent.press(row);
    expect(await screen.findByText(NOT_SAVED_NO_ANSWER)).toBeTruthy();
    expect(screen.getAllByTestId("screen-title").map((n) => n.props.accessibilityLabel)).toContain(
      "Hail Mary",
    );
  });

  it("an item that cannot be opened names its heading by the reason", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/no-such-prayer" });
    await waitFor(() =>
      expect(screen.getByTestId("screen-title").props.accessibilityLabel).toBe("Page not found"),
    );
  });

  it("Save is a toggle that says on or off and is kept on the phone (1.5: Favorite is retired)", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    const save = await screen.findByRole("togglebutton", { name: "Save" });
    expect(stands(save)).toMatchObject({ checked: false });
    expect(save.props.accessibilityHint).toBe("Keeps this page in Saved.");
    expect(within(save).getByText("Save")).toBeTruthy();
    await fireEvent.press(save);
    // Once on it is named by the word it shows ("Saved"), and its hint says what a press does now.
    const on = screen.getByRole("togglebutton", { name: "Saved" });
    expect(stands(on)).toMatchObject({ checked: true });
    expect(within(on).getByText("Saved")).toBeTruthy();
    expect(on.props.accessibilityHint).toBe("It is in Saved. Removes it, after asking.");
    expect(screen.queryByRole("togglebutton", { name: "Save" })).toBeNull();
    expect(screen.queryByText(/favou?rite/i)).toBeNull();
    expect(useFavorites.getState().items[0]).toMatchObject({ type: "prayer", slug: "hail-mary" });
  });

  it("Pray this daily adds the prayer to Saved › Prayers & Devotions with a reminder every day; then it is on", async () => {
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await act(async () => useReminders.setState({ items: hourReminders() }));
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    const box = await screen.findByRole("togglebutton", { name: "Pray this daily" });
    expect(stands(box)).toMatchObject({ checked: false });
    expect(box.props.accessibilityHint).toBe(
      "Adds it to Prayers & Devotions in Saved, with a reminder every day.",
    );
    await named();
    await fireEvent.press(box);
    await waitFor(() =>
      expect(useReminders.getState().items.filter((r) => r.kind !== "hour")).toEqual([
        expect.objectContaining({
          kind: "prayer",
          enabled: true,
          hour: 8,
          minute: 0,
          repeat: { kind: "daily" },
          prayer: expect.objectContaining({ slug: "hail-mary" }),
        }),
      ]),
    );
    const on = screen.getByRole("togglebutton", { name: "Pray this daily" });
    expect(stands(on)).toMatchObject({ checked: true });
    expect(on.props.accessibilityHint).toBe(
      "It is in Prayers & Devotions, in Saved. Opens its reminder: the time, the days, or remove it.",
    );
    await spoken();
    expect(said).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Added to Prayers & Devotions in Saved\. A reminder comes every day at 8:00/,
      ),
      { queue: true },
    );
    said.mockRestore();
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });

  it("a parish page is the website's: name, kind, ruled address, Get directions, Share, Save, then Set as my parish beside Save", async () => {
    await renderRouter(APP, {
      initialUrl: "/parishes/blessed-trinity-catholic-church-jacksonville",
    });
    expect(
      await screen.findByRole("header", { name: "Blessed Trinity Catholic Church" }),
    ).toBeTruthy();
    const header = screen.getByTestId("item-header");
    expect(within(header).getByText("Parish")).toBeTruthy();
    expect(
      within(header).getByLabelText(
        "Address: 10472 Beach Boulevard, Jacksonville, Florida 32246, United States",
      ),
    ).toBeTruthy();
    // The website shows the address alone between its rules: "Address" is spoken, not drawn.
    expect(within(header).queryByText("Address")).toBeNull();
    const row = within(header).getByTestId("item-actions-row");
    expect(
      within(row)
        .getAllByRole(/button|togglebutton/)
        .map((n) => n.props.accessibilityLabel),
    ).toEqual([
      "Get directions to Blessed Trinity Catholic Church",
      "Share Blessed Trinity Catholic Church",
      "Save",
      "Set as my parish",
    ]);
    // The website's words and icons: "Get directions" with its pin, Share with its mark.
    expect(within(row).getByText("Get directions")).toBeTruthy();
    // Get directions is the page's one filled box, as the website's .vf-btn-primary.
    const fills = within(row)
      .getAllByRole(/button|togglebutton/)
      .map((n) => StyleSheet.flatten(n.props.style).backgroundColor);
    expect(fills[0]).not.toBe("transparent");
    expect(fills.slice(1)).toEqual(["transparent", "transparent", "transparent"]);
    // The app's Set as my parish is in the same row, right after Save: a toggle, off.
    expect(
      stands(within(row).getByRole("togglebutton", { name: "Set as my parish" })),
    ).toMatchObject({ checked: false });
    // Nothing is left for the foot (no Download for a parish).
    expect(screen.queryByTestId("foot-actions-row")).toBeNull();
    expect(
      within(header).getByRole("link", { name: "Map data © OpenStreetMap contributors" }),
    ).toBeTruthy();
  });

  it("Set as my parish, once on, is drawn and named My Parish and asks before it is taken away", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => useSettings.getState().setMyParish(PARISH_ROW));
    await renderRouter(APP, {
      initialUrl: "/parishes/blessed-trinity-catholic-church-jacksonville",
    });
    // Named by the words it shows (Voice Control), the state on, the hint saying what a press does.
    const pin = await screen.findByRole("togglebutton", { name: "My Parish" });
    expect(stands(pin)).toMatchObject({ checked: true });
    expect(within(pin).getByText("My Parish")).toBeTruthy();
    expect(pin.props.accessibilityHint).toBe(
      "It is your parish, in the “My Parish” tab. Asks before removing it.",
    );
    expect(screen.queryByRole("togglebutton", { name: "Set as my parish" })).toBeNull();
    await fireEvent.press(pin);
    expect(alert).toHaveBeenCalledWith(
      "Remove this as your parish?",
      undefined,
      expect.any(Array),
      expect.objectContaining({ cancelable: true }),
    );
    expect(useSettings.getState().myParish?.slug).toBe(PARISH_ROW.slug);
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.text === "Remove")!.onPress!());
    expect(useSettings.getState().myParish).toBeNull();
    alert.mockRestore();
  });

  it("Share sends the etviafidei.com address", async () => {
    const spy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    await fireEvent.press(await screen.findByRole("button", { name: "Share Hail Mary" }));
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://etviafidei.com/prayers/hail-mary" }),
    );
    spy.mockRestore();
  });

  it("the Rosary guide: jump links near the top, numbered steps, today's mysteries, prayers in place", async () => {
    // The fixture's sets carry their days (Joyful: Monday & Saturday; Sorrowful: Tuesday &
    // Friday) and the page marks the set of the phone's day, so the clock is a Monday, whatever
    // the real date: on a Tuesday or a Friday the Sorrowful Mysteries were today's and this failed.
    // renderRouter keeps the time it finds; the next tests find theirs again after.
    const before = Date.now();
    jest.useFakeTimers({ now: new Date(2026, 11, 14, 12, 0) });
    try {
      await renderRouter(APP, { initialUrl: "/guides/how-to-pray-the-rosary" });
      expect(await screen.findByRole("header", { name: "How to Pray the Rosary" })).toBeTruthy();
      const jump = screen.getByTestId("jump-links");
      for (const name of ["Steps", "The Mysteries", "Prayers of this guide", "Pray along"]) {
        const link = within(jump).getByRole("link", { name });
        // A whole 44 pt target each way, even for a short word.
        const style = StyleSheet.flatten(link.props.style);
        expect(style.minWidth).toBe(44);
        expect(style.minHeight).toBe(44);
      }
      await fireEvent.press(within(jump).getByRole("link", { name: "The Mysteries" }));
      expect(
        screen.getByRole("header", { name: "Step 1: Make the Sign of the Cross" }),
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: "Joyful Mysteries (today)" })).toBeSelected();
      expect(
        screen.getByLabelText("Mystery 1: The Annunciation. Luke 1:26–38. Fruit: Humility"),
      ).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Sorrowful Mysteries" }));
      expect(
        screen.getByLabelText("Mystery 1: The Agony in the Garden. Fruit: Sorrow for sin"),
      ).toBeTruthy();
      // A prayer the step names opens in place.
      await fireEvent.press(screen.getByRole("link", { name: "Hail Mary" }));
      expect(await screen.findByTestId("prayer-sheet")).toBeTruthy();
      expect(stands(screen.getByRole("button", { name: "Hail Mary" }))).toEqual({
        expanded: false,
      });
      // As on the website, a Rosary's pray-along is at its mysteries and prays the set on show.
      expect(
        within(screen.getByTestId("item-actions-row")).queryByTestId("pray-along-main"),
      ).toBeNull();
      expect(
        screen.getByRole("button", {
          name: "Pray along: How to Pray the Rosary, Sorrowful Mysteries",
        }),
      ).toBeTruthy();
      // Voice and speed live in their own sheet (DESIGN-1.1 §4.7): one clear action on the page.
      expect(screen.queryByTestId("pray-along-speed")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Voice and speed, 1×" }));
      const sheet = await screen.findByTestId("pray-along-sheet");
      expect(within(sheet).getByTestId("pray-along-speed")).toBeTruthy();
      expect(within(sheet).getByTestId("pray-along-voice")).toBeTruthy();
      // The day's own set is the app's to say: no day is asked for, and one copy serves every day.
      expect(calls.find((c) => c.path.startsWith("/items/guide"))?.query).toEqual({});
    } finally {
      jest.setSystemTime(before);
    }
  });

  it("Pray this novena adds its nine days to Saved › Prayers & Devotions; its reminder opens the novena's page (F47)", async () => {
    await act(async () => useReminders.setState({ items: hourReminders() }));
    await renderRouter(APP, { initialUrl: "/novenas/divine-mercy-novena" });
    const box = await screen.findByRole("togglebutton", { name: "Pray this novena" });
    expect(box.props.accessibilityHint).toBe(
      "Adds its nine days to Prayers & Devotions in Saved, with a reminder each day.",
    );
    await fireEvent.press(box);
    // Nine days, today the first: its reminder ends after the ninth.
    const today = todayHere();
    await waitFor(() =>
      expect(useReminders.getState().items.filter((r) => r.kind !== "hour")).toEqual([
        expect.objectContaining({
          kind: "prayer",
          enabled: true,
          repeat: { kind: "daily" },
          until: addDays(today, NOVENA_DAYS - 1),
          // 1.5: with the item's id, so that it finds the novena again if its slug goes.
          prayer: {
            type: "novena",
            slug: "divine-mercy-novena",
            title: "Divine Mercy Novena",
            id: "n1",
          },
        }),
      ]),
    );
    const r = useReminders.getState().items.find((x) => x.kind === "prayer")!;
    // The notification and My Content open the novena itself, as a session, named at once.
    expect(pathFor(r)).toBe("/novenas/divine-mercy-novena");
    expect(sessionHrefFor(r)).toBe(
      `/(tabs)/(content)/novenas/divine-mercy-novena?title=Divine%20Mercy%20Novena&session=${r.id}`,
    );
    expect(stands(screen.getByRole("togglebutton", { name: "Pray this novena" }))).toMatchObject({
      checked: true,
    });
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });

  it("once a novena's nine days are over, its box is off again and begins nine new days (F47)", async () => {
    const today = todayHere();
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await act(async () =>
      useReminders.setState({
        items: [
          ...hourReminders(),
          {
            id: "rem-novena",
            kind: "prayer",
            enabled: true,
            // Its nine days were prayed without a reminder.
            notify: false,
            hour: 7,
            minute: 30,
            repeat: { kind: "daily" },
            until: addDays(today, -2),
            prayer: { type: "novena", slug: "divine-mercy-novena", title: "Divine Mercy Novena" },
          },
        ],
      }),
    );
    await renderRouter(APP, { initialUrl: "/novenas/divine-mercy-novena" });
    const box = await screen.findByRole("togglebutton", { name: "Pray this novena" });
    expect(stands(box)).toMatchObject({ checked: false });
    await fireEvent.press(box);
    await waitFor(() =>
      expect(useReminders.getState().items.find((r) => r.id === "rem-novena")).toEqual(
        expect.objectContaining({ hour: 7, minute: 30, until: addDays(today, NOVENA_DAYS - 1) }),
      ),
    );
    expect(useReminders.getState().items.filter((r) => r.kind === "prayer")).toHaveLength(1);
    // A reminder each day is what it says, and what there is.
    expect(useReminders.getState().items.find((r) => r.id === "rem-novena")?.notify).not.toBe(
      false,
    );
    await waitFor(() =>
      expect(said.mock.calls.at(-1)?.[0]).toMatch(/\breminder\b.* at 7:30\sAM\b/),
    );
    said.mockRestore();
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });

  it("a novena day sets its intention apart from its prayers and links the authorized text", async () => {
    await renderRouter(APP, { initialUrl: "/novenas/divine-mercy-novena" });
    const day = await screen.findByRole("button", {
      name: "Day 1: All mankind, especially sinners",
    });
    expect(screen.getByRole("link", { name: "Authorized text of Day 1" })).toBeTruthy();
    await fireEvent.press(day);
    expect(screen.getByRole("header", { name: "Intention" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Prayers of the day" })).toBeTruthy();
    expect(screen.getByLabelText("Begins: Good Friday")).toBeTruthy();
  });

  it("a saint: name, patronage, feast day, biography; no Title:/Name:/Canonized rows", async () => {
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    expect(await screen.findByRole("header", { name: "Saint Catherine Labouré" })).toBeTruthy();
    expect(screen.getByLabelText("Patron of: the elderly")).toBeTruthy();
    expect(screen.getByLabelText("Feast day: November 28")).toBeTruthy();
    expect(screen.getByText("A Daughter of Charity in Paris.")).toBeTruthy();
    expect(screen.queryByText(/^(Title|Name|Canonized)/)).toBeNull();
    expect(screen.queryByText(/patron of the elderly · Feast/)).toBeNull();
  });

  it("on a tablet a page keeps the 680 pt reading column; facts stand two to a row, in order", async () => {
    windowOf(1180);
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    expect(await screen.findByRole("header", { name: "Saint Catherine Labouré" })).toBeTruthy();
    // The page's own scroller (the tab's first page, the hub, is mounted under it).
    const scroller = scrollerIn("screen-item-saints");
    expect(StyleSheet.flatten(scroller.props.contentContainerStyle as never).maxWidth).toBe(680);
    const row = screen.getByTestId("facts-row-0");
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe("row");
    const [first, second] = within(row).getAllByLabelText(/: /);
    expect(first!.props.accessibilityLabel).toBe("Patron of: the elderly");
    expect(second!.props.accessibilityLabel).toBe("Feast day: November 28");
  });

  it("on a phone the facts stay one ruled block", async () => {
    windowOf(390);
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    expect(await screen.findByLabelText("Patron of: the elderly")).toBeTruthy();
    expect(screen.queryByTestId("facts-row-0")).toBeNull();
  });

  it("a sacrament: matter and form as pairs, effects as a list", async () => {
    await renderRouter(APP, { initialUrl: "/sacraments/baptism" });
    expect(await screen.findByRole("header", { name: "Matter and form" })).toBeTruthy();
    expect(screen.getByLabelText("Matter: Natural water")).toBeTruthy();
    expect(screen.getByLabelText("Forgiveness of sins")).toBeTruthy();
  });
});

/** The page has been named: what is said now is said at once. */
const named = () => act(async () => jest.advanceTimersByTime(1500));
/** What was just asked for has been said (the voice waits a tick for a move that comes with it). */
const spoken = () => act(async () => jest.advanceTimersByTime(1));

/** Opens a page from inside the app (an outside link passes the shell's own filter first). */

async function openInApp(url: string) {
  await renderRouter(APP, { initialUrl: "/" });
  await act(async () => router.push(url as never));
}

describe("Parishes", () => {
  afterEach(() => {
    delete FIXTURES["/parishes/near"];
  });

  it("the page opens as the website's: Find a parish, Parishes, its sentence; the directory as cards", async () => {
    await openInApp("/parishes");
    const heading = await screen.findByRole("header", { name: "Parishes" });
    expect(heading.props.testID).toBe("screen-title");
    expect(screen.getByText("Find a parish")).toBeTruthy();
    expect(
      screen.getByText(/^Catholic parishes, chapels, shrines, cathedrals, and basilicas/),
    ).toBeTruthy();
    // A card is one stop: its name, its kind, where it is.
    expect(
      await screen.findByRole("link", {
        name: "Blessed Trinity Catholic Church. Parish. Jacksonville, Florida, United States",
      }),
    ).toBeTruthy();
    // As the website's .vf-address: a block of its own, one line per part, never cut.
    const address = screen.getByTestId(`parish-card-${PARISH_ROW.slug}-address`);
    expect(address.props.numberOfLines).toBeUndefined();
    expect(address.props.children).toBe("Jacksonville, Florida\nUnited States");
    expect(screen.getByRole("button", { name: "Use my location" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Map data © OpenStreetMap contributors" }),
    ).toBeTruthy();
  });

  it("each card carries Set as my parish (E7), naming its parish; it sets it and opens My Parish", async () => {
    const r = await renderRouter(APP, { initialUrl: "/" });
    await act(async () => router.push("/parishes"));
    const card = await screen.findByTestId(`parish-card-${PARISH_ROW.slug}`);
    // The card's boxes: the website's maps button (here Look it up in Maps: no point), then
    // the app's own.
    const pin = within(card).getByRole("togglebutton", {
      name: "Set as my parish: Blessed Trinity Catholic Church",
    });
    expect(stands(pin)).toMatchObject({ checked: false });
    expect(within(pin).getByText("Set as my parish")).toBeTruthy();
    await fireEvent.press(pin);
    expect(useSettings.getState().myParish).toEqual({
      id: PARISH_ROW.id,
      slug: PARISH_ROW.slug,
      title: PARISH_ROW.title,
      designationLabel: "Parish",
      place: "Jacksonville, Florida",
      country: "United States",
      url: PARISH_ROW.url,
    });
    await waitFor(() => expect(r.getPathname()).toBe("/parish"));
  });

  it("a card's Set as my parish is drawn and named My Parish once it is the phone's parish", async () => {
    await act(async () => useSettings.getState().setMyParish(PARISH_ROW));
    await openInApp("/parishes");
    const card = await screen.findByTestId(`parish-card-${PARISH_ROW.slug}`);
    const pin = within(card).getByRole("togglebutton", { name: "My Parish" });
    expect(stands(pin)).toMatchObject({ checked: true });
    expect(within(pin).getByText("My Parish")).toBeTruthy();
  });

  it("Parishes from the menu (/explore/parishes) is this page", async () => {
    await openInApp("/explore/parishes");
    expect(await screen.findByTestId("screen-parishes")).toBeTruthy();
  });

  it("Use my location, refused for good, says so and offers the phone's Settings", async () => {
    await openInApp("/parishes");
    await fireEvent.press(await screen.findByRole("button", { name: "Use my location" }));
    expect(await screen.findByRole("button", { name: "Open Settings" })).toBeTruthy();
    // The name never changes, and the box is never dimmed: a second tap simply asks again.
    expect(
      screen.getByRole("button", { name: "Use my location" }).props.accessibilityState,
    ).toMatchObject({
      disabled: false,
    });
  });

  it("Use my location lists the nearest with how far each is, then the full directory again", async () => {
    const Location = jest.requireMock("expo-location") as {
      requestForegroundPermissionsAsync: jest.Mock;
    };
    Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({
      status: "granted",
      canAskAgain: true,
    });
    FIXTURES["/parishes/near"] = () => ({
      items: [
        {
          ...PARISH_ROW,
          id: "pa9",
          slug: "saint-joseph-jacksonville",
          title: "Saint Joseph",
          location: { lat: 30.2, lon: -81.5 },
          distanceKm: 1.6,
          distanceMiles: 1,
        },
      ],
      total: 1,
      radiusKm: 80,
      widened: false,
    });
    await openInApp("/parishes");
    await fireEvent.press(await screen.findByRole("button", { name: "Use my location" }));
    expect(await screen.findByText("1 parish near you.")).toBeTruthy();
    const card = await screen.findByRole("link", {
      name: /^Saint Joseph\. Parish\. 1(\.6 km| mi) away/,
    });
    expect(card).toBeTruthy();
    // Each card's Get directions box names its parish.
    expect(screen.getByRole("button", { name: "Get directions to Saint Joseph" })).toBeTruthy();
    expect(calls.find((c) => c.path === "/parishes/near")?.query).toMatchObject({
      lat: 30.29,
      lon: -81.54,
    });
    await fireEvent.press(screen.getByRole("button", { name: "Show the full directory" }));
    expect(
      await screen.findByRole("link", { name: /^Blessed Trinity Catholic Church\./ }),
    ).toBeTruthy();
    expect(screen.queryByText("1 parish near you.")).toBeNull();
  });

  it("when none is close by, how far it looked is said in the unit of the list under it", async () => {
    const Location = jest.requireMock("expo-location") as {
      requestForegroundPermissionsAsync: jest.Mock;
    };
    Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({
      status: "granted",
      canAskAgain: true,
    });
    FIXTURES["/parishes/near"] = () => ({
      items: [{ ...PARISH_ROW, distanceKm: 201.2, distanceMiles: 125 }],
      total: 1,
      radiusKm: 240,
      widened: true,
    });
    await openInApp("/parishes");
    await fireEvent.press(await screen.findByRole("button", { name: "Use my location" }));
    expect(
      await screen.findByText(
        "1 parish near you. None were close by, so the search widened to 150 mi.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: /125\smi away/ })).toBeTruthy();
  });
});

describe("Parishes: the website's locator row, count and maps buttons (F18, F21)", () => {
  const catalog = FIXTURES["/catalog"]!;
  const directory = FIXTURES["/parishes"]!;
  afterEach(() => {
    FIXTURES["/catalog"] = catalog;
    FIXTURES["/parishes"] = directory;
  });

  it("a card always prints its kind, even when the name holds it (F38)", async () => {
    FIXTURES["/parishes"] = () => ({
      items: [
        {
          ...PARISH_ROW,
          id: "pa7",
          slug: "cathedral-of-saint-peter",
          title: "Cathedral of Saint Peter",
          designationLabel: "Cathedral",
        },
      ],
      page: page(1, 1),
    });
    await openInApp("/parishes");
    const card = await screen.findByTestId("parish-card-cathedral-of-saint-peter");
    expect(within(card).getByText("Cathedral")).toBeTruthy();
    expect(
      within(card).getByRole("link", {
        name: "Cathedral of Saint Peter. Cathedral. Jacksonville, Florida, United States",
      }),
    ).toBeTruthy();
  });

  it("the filter and Use my location side by side, then the directory's size under them", async () => {
    FIXTURES["/catalog"] = () => ({
      sections: [
        ...CATALOG.sections,
        {
          key: "parishes",
          title: "Parishes",
          url: "",
          types: ["parish"],
          count: 2400,
          filters: [
            { key: "parish", label: "Parish", count: 2100 },
            { key: "cathedral", label: "Cathedral", count: 120 },
            { key: "basilica", label: "Basilica", count: 80 },
            { key: "shrine", label: "Shrine", count: 100 },
          ],
        },
      ],
    });
    FIXTURES["/parishes"] = () => ({ items: [PARISH_ROW], page: page(1, 2400) });
    await openInApp("/parishes");
    const row = await screen.findByTestId("locator-actions");
    await waitFor(() =>
      expect(
        within(row)
          .getAllByRole("button")
          .map((b) => b.props.accessibilityLabel),
      ).toEqual(["Filter by classification: All", "Use my location"]),
    );
    expect(await screen.findByTestId("directory-count")).toHaveTextContent(
      "2,400 parishes in the directory.",
    );
  });

  it("a short directory is counted at a glance: no size line", async () => {
    await openInApp("/parishes");
    expect(await screen.findByTestId(`parish-card-${PARISH_ROW.slug}`)).toBeTruthy();
    expect(screen.queryByTestId("directory-count")).toBeNull();
  });

  it("a listing without a point: Look it up in Maps searches its name and town; with one: Get directions", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    FIXTURES["/parishes"] = () => ({
      items: [
        PARISH_ROW,
        {
          ...PARISH_ROW,
          id: "pa9",
          slug: "saint-joseph-jacksonville",
          title: "Saint Joseph",
          location: { lat: 30.2, lon: -81.5 },
        },
      ],
      page: page(1, 2),
    });
    await openInApp("/parishes");
    const look = await screen.findByRole("button", {
      name: "Look it up in Maps: Blessed Trinity Catholic Church",
    });
    expect(within(look).getByText("Look it up in Maps")).toBeTruthy();
    await fireEvent.press(look);
    expect(open).toHaveBeenLastCalledWith(
      "https://maps.apple.com/?q=Blessed%20Trinity%20Catholic%20Church%2C%20Jacksonville%2C%20Florida%2C%20United%20States",
    );
    const go = screen.getByRole("button", { name: "Get directions to Saint Joseph" });
    expect(within(go).getByText("Get directions")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Look it up in Maps: Saint Joseph" })).toBeNull();
    open.mockRestore();
  });
});

describe("Search", () => {
  it("from a section's page it looks in that section, keyboard up; it can widen to everything", async () => {
    await openInApp("/search?section=novenas&focus=1");
    const heading = await screen.findByRole("header", { name: "Search novenas" });
    expect(heading.props.testID).toBe("screen-title");
    const field = screen.getByTestId("search-field");
    expect(field.props.accessibilityLabel).toBe("Search novenas");
    expect(field.props.autoFocus).toBe(true);
    await fireEvent.changeText(field, "mercy");
    await waitFor(() =>
      expect(
        calls.find((c) => c.path === "/sections/novenas/items" && c.query.q === "mercy"),
      ).toBeTruthy(),
    );
    expect(await screen.findByRole("link", { name: /^Divine Mercy Novena/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Search all of Via Fidei" }));
    expect(await screen.findByRole("header", { name: "Search" })).toBeTruthy();
    await waitFor(() =>
      expect(calls.find((c) => c.path === "/search" && c.query.q === "mercy")).toBeTruthy(),
    );
  });

  it("puts exact matches first under their own heading", async () => {
    await renderRouter(APP, { initialUrl: "/search?q=rosary" });
    expect(await screen.findByRole("header", { name: "Exact matches" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rosary, Guide" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "More results" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rosary Chapel, Parish, Paducah, KY" })).toBeTruthy();
  });

  it("a section's search keeps its list's filter (F13): named, asked with the words, and removable", async () => {
    await act(async () => useLists.getState().set("prayers", { filter: "marian" }));
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await openInApp("/explore/prayers");
    await fireEvent.press(await screen.findByRole("button", { name: "Search prayers" }));
    // The header's field takes the words; submitting opens the section's results with them.
    const header = await screen.findByTestId("header-search-input");
    await fireEvent.changeText(header, "hail");
    await fireEvent(header, "submitEditing");
    const field = await screen.findByTestId("search-field");
    expect(field.props.value).toBe("hail");
    await waitFor(() =>
      expect(
        calls.find(
          (c) =>
            c.path === "/sections/prayers/items" &&
            c.query.q === "hail" &&
            c.query.filter === "marian",
        ),
      ).toBeTruthy(),
    );
    // The results are the section's own cards, and the line names the filter.
    expect(await screen.findByRole("link", { name: "Hail Mary. Marian" })).toBeTruthy();
    expect(screen.getByTestId("search-results-line")).toHaveTextContent(
      "31 results for “hail” · Filter: Marian",
    );
    await waitFor(() =>
      expect(said).toHaveBeenCalledWith("31 results for “hail”. Filter: Marian", { queue: true }),
    );
    // Widened: the whole section, the same words.
    calls.length = 0;
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter" }));
    await waitFor(() =>
      expect(
        calls.find(
          (c) =>
            c.path === "/sections/prayers/items" &&
            c.query.q === "hail" &&
            c.query.filter === undefined,
        ),
      ).toBeTruthy(),
    );
    expect(screen.queryByRole("button", { name: "Remove filter" })).toBeNull();
    // The list page keeps its own filter.
    expect(useLists.getState().lists.prayers?.filter).toBe("marian");
    said.mockRestore();
  });

  it("a search of the parishes shows the directory's cards, with Set as my parish (F9)", async () => {
    await openInApp("/search?section=parishes&focus=1");
    await fireEvent.changeText(await screen.findByTestId("search-field"), "trinity");
    const card = await screen.findByTestId(`parish-card-${PARISH_ROW.slug}`);
    expect(
      within(card).getByRole("togglebutton", {
        name: "Set as my parish: Blessed Trinity Catholic Church",
      }),
    ).toBeTruthy();
    expect(
      within(card).getByRole("button", {
        name: "Look it up in Maps: Blessed Trinity Catholic Church",
      }),
    ).toBeTruthy();
    expect(calls.find((c) => c.path === "/parishes" && c.query.q === "trinity")).toBeTruthy();
  });
});

describe("Calendar", () => {
  const today = todayHere();

  it("steps by week, and a Church without its calendar says so instead of showing Roman days", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    expect(await screen.findByRole("button", { name: "Church, Roman (Latin)" })).toBeTruthy();
    expect(await screen.findByLabelText("Liturgical color: Green")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/today" && c.query.date === addDays(today, 7))).toBe(
        true,
      ),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Church, Roman (Latin)" }));
    const sheet = await screen.findByTestId("church-sheet");
    expect(choicesIn(within(sheet))).toHaveLength(25);
    await fireEvent.press(within(sheet).getByRole("button", { name: "Maronite" }));
    expect(useSettings.getState().church).toBe("maronite");
    expect(
      await screen.findByText("The calendar of this Church is not yet available in Via Fidei."),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Liturgical color: Green")).toBeNull();
    expect(screen.queryByText("Saturday of the 34th Week in Ordinary Time")).toBeNull();
  });

  it("the week strip is a radio group; each day says its date and colour, today and selected", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    const strip = await screen.findByTestId("week-strip");
    const first = startOfWeek(today, 0);
    expect(strip.props.accessibilityRole).toBe("radiogroup");
    expect(strip.props.accessibilityLabel).toMatch(/^Week of \w+ \d+$/);
    const days = within(strip).getAllByRole("button");
    expect(days).toHaveLength(7);
    expect(days[0].props.testID).toBe(`week-day-${first}`);
    // The colours arrive with the week (§4.14).
    await waitFor(() =>
      expect(screen.getByTestId(`week-day-${today}`).props.accessibilityLabel).toMatch(
        /, (Green|White), Today$/,
      ),
    );
    expect(screen.getByTestId(`week-day-${today}`)).toBeSelected();
    expect(screen.getByTestId(`week-day-${addDays(first, 3)}`).props.accessibilityLabel).toMatch(
      /, White(, Today)?$/,
    );
    const other = weekDates(first).find((d) => d !== today)!;
    await fireEvent.press(screen.getByTestId(`week-day-${other}`));
    expect(screen.getByTestId(`week-day-${other}`)).toBeSelected();
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/today" && c.query.date === other)).toBe(true),
    );
  });

  it("offline, another day never shows the previous day's feast; a saved day says it is saved", async () => {
    const r = await renderRouter(APP, { initialUrl: "/calendar" });
    // A cold-start link waits for the tabs (1.2's sign-in wall), then opens over the main page.
    await waitFor(() => expect(r.getPathname()).toBe("/calendar"));
    const feast = { name: "Saturday of the 34th Week in Ordinary Time" };
    expect(await screen.findByRole("header", feast)).toBeTruthy();
    mockNet.offline = true;
    await fireEvent.press(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText(NOT_SAVED_NO_ANSWER)).toBeTruthy();
    expect(screen.queryByRole("header", feast)).toBeNull();
    expect(screen.queryByLabelText("Liturgical color: Green")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Previous week" }));
    expect(await screen.findByText(SAVED_NO_ANSWER)).toBeTruthy();
    expect(screen.getByRole("header", feast)).toBeTruthy();
  });

  it("Go to today stays in place (dimmed on today), and the date is spoken once", async () => {
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    try {
      await renderRouter(APP, { initialUrl: "/calendar" });
      const toToday = await screen.findByRole("button", { name: "Go to today" });
      expect(toToday).toBeDisabled();
      expect(toToday.props.accessibilityHint).toBe("Today is already shown.");
      await named();
      await fireEvent.press(screen.getByRole("button", { name: "Next week" }));
      expect(screen.getByRole("button", { name: "Go to today" })).toBeEnabled();
      await spoken();
      say.mockClear();
      await fireEvent.press(screen.getByRole("button", { name: "Go to today" }));
      expect(screen.getByRole("button", { name: "Go to today" })).toBeDisabled();
      await spoken();
      expect(say).toHaveBeenCalledTimes(1);
      // The range between the arrows says nothing by itself.
      const range = screen.getByTestId("week-range", { includeHiddenElements: true });
      expect(range.props.accessibilityLiveRegion).toBeUndefined();
    } finally {
      say.mockRestore();
    }
  });

  it("the date picker's days say their full date and which is chosen", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    await fireEvent.press(await screen.findByRole("button", { name: /^Choose a date, / }));
    const picker = await screen.findByTestId("date-picker");
    const selected = within(picker)
      .getAllByRole("button")
      .filter((b) => b.props.accessibilityState?.selected);
    expect(selected).toHaveLength(1);
    expect(within(picker).getByRole("button", { name: "Next month" })).toBeTruthy();
  });

  it("an expanded window: the month is one adjustable control, the day beside it", async () => {
    windowOf(1180);
    await renderRouter(APP, { initialUrl: "/calendar" });
    const grid = await screen.findByTestId("month-grid");
    expect(grid.props.accessibilityRole).toBe("adjustable");
    expect(grid.props.accessibilityLabel).toBe("Date");
    await waitFor(() =>
      expect(screen.getByTestId("month-grid").props.accessibilityValue.text).toMatch(
        /, \d{4}, Green$/,
      ),
    );
    expect(screen.queryByTestId("week-strip")).toBeNull();
    // The day cells are hidden from the screen reader: the grid is one stop.
    expect(screen.queryByTestId(`day-${today}`)).toBeNull();
    expect(screen.getByTestId(`day-${today}`, { includeHiddenElements: true })).toBeTruthy();
    await act(async () =>
      screen
        .getByTestId("month-grid")
        .props.onAccessibilityAction({ nativeEvent: { actionName: "increment" } }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/today" && c.query.date === addDays(today, 1))).toBe(
        true,
      ),
    );
    expect(within(screen.getByTestId("column-right")).getByTestId("day-state")).toBeTruthy();
  });
});

describe("pure helpers", () => {
  it("calendarDateParam keeps only real civil dates the calendar covers", () => {
    expect(calendarDateParam("2026-12-25")).toBe("2026-12-25");
    expect(calendarDateParam("2028-02-29")).toBe("2028-02-29");
    for (const bad of [
      "2026-02-30",
      "2026-13-01",
      "1969-12-31",
      "2100-01-01",
      "26-12-25",
      "",
      5,
      undefined,
      ["2026-12-25"],
    ]) {
      expect(calendarDateParam(bad)).toBeNull();
    }
  });

  it("every section opens with its words; an item page searches its own section", () => {
    for (const key of SECTION_KEYS) expect(sectionHero(key).title).toBeTruthy();
    expect(sectionForItem("our-lady", "apparition")).toBe("our-lady");
    expect(sectionForItem("liturgy-history", null)).toBe("liturgy");
    expect(sectionForItem("prayers", "prayer")).toBe("prayers");
    expect(sectionForItem("i", null)).toBeUndefined();
  });

  it("a sacrament is known by its slug or title, as the website matches it", () => {
    expect(matchSacrament("holy-communion", "Holy Communion")).toBe("EUCHARIST");
    expect(matchSacrament("confession", "Confession")).toBe("RECONCILIATION");
    expect(matchSacrament("x", "The Sacrament of Marriage")).toBe("MATRIMONY");
    expect(matchSacrament("rosary", "Rosary")).toBeNull();
    expect(SACRAMENT_GROUPS.flatMap((g) => g.keys)).toHaveLength(7);
  });

  it("a search keeps to a known section; a link with its words shows results, keyboard down", () => {
    expect(searchScope("novenas")).toBe("novenas");
    expect(searchScope("nonsense")).toBeNull();
    expect(searchScope(["novenas"])).toBeNull();
    expect(searchPath(null)).toBe("/search");
    expect(searchPath("parishes")).toBe("/parishes");
    expect(searchPath("history")).toBe("/history/events");
    expect(searchPath("our-lady")).toBe("/sections/our-lady/items");
    expect(searchFocus("1", "rosary")).toBe(true);
    expect(searchFocus(undefined, undefined)).toBe(true);
    expect(searchFocus(undefined, "rosary")).toBe(false);
    expect(searchFocus("0", undefined)).toBe(false);
  });

  it("a section's search carries its list's filter, and asks for it as the list does", () => {
    expect(sectionSearchHref("prayers", "marian")).toBe(
      "/search?section=prayers&filter=marian&focus=1",
    );
    expect(sectionSearchHref("prayers", null)).toBe("/search?section=prayers&focus=1");
    expect(sectionSearchHref("prayers", "a b&c")).toBe("/search?section=prayers&focus=1");
    expect(sectionSearchHref("prayers", "marian", "ave maria")).toBe(
      "/search?section=prayers&filter=marian&q=ave%20maria",
    );
    expect(sectionSearchHref(undefined, "marian")).toBe("/search?focus=1");
    expect(searchFilter("church-fathers")).toBe("church-fathers");
    expect(searchFilter("Marian")).toBeNull();
    expect(searchFilter(["marian"])).toBeNull();
    expect(searchQuery(null, { q: "x", types: "prayer", filter: "marian", pageSize: 30 })).toEqual({
      q: "x",
      types: "prayer",
      pageSize: 30,
    });
    expect(searchQuery("history", { q: "x", filter: "councils", pageSize: 30 })).toEqual({
      q: "x",
      theme: "councils",
      pageSize: 30,
    });
    expect(searchQuery("parishes", { q: "x", filter: "basilica", pageSize: 30 })).toEqual({
      q: "x",
      filter: "basilica",
      pageSize: 30,
    });
    expect(spokenTogether("3 results", "Filter: Marian")).toBe("3 results. Filter: Marian");
    expect(spokenTogether("Nothing here matches “x”.", "Filter: Marian")).toBe(
      "Nothing here matches “x”. Filter: Marian",
    );
    expect(spokenTogether("3 results", null)).toBe("3 results");
    // Whatever closes the first one: no second full stop after it, in any writing.
    expect(spokenTogether("« Rien ici. »", "Filtre : Marie")).toBe("« Rien ici. » Filtre : Marie");
    expect(spokenTogether("He said “No.”", "Filter: Marian")).toBe("He said “No.” Filter: Marian");
    expect(spokenTogether("没有结果。", "筛选：圣母")).toBe("没有结果。筛选：圣母");
    expect(spokenTogether("3条结果", "筛选：圣母")).toBe("3条结果。筛选：圣母");
  });

  it("pull to refresh is named on iOS only (on Android the name would cover the whole page)", () => {
    expect(refreshLabel("Pull to refresh", "ios")).toBe("Pull to refresh");
    expect(refreshLabel("Pull to refresh", "android")).toBeUndefined();
  });

  it("a listing without a point is looked up in Maps by its name and town (the website's)", () => {
    const p = { title: "Saint Anne", place: "Paducah, KY", country: "United States" };
    expect(parishMapsSearchUrl(p, "ios")).toBe(
      "https://maps.apple.com/?q=Saint%20Anne%2C%20Paducah%2C%20KY%2C%20United%20States",
    );
    expect(parishMapsSearchUrl(p, "android")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Saint%20Anne%2C%20Paducah%2C%20KY%2C%20United%20States",
    );
    expect(
      parishMapsSearchUrl({ title: "Saint Anne", place: " ", country: null }, "ios"),
    ).toBeNull();
  });

  it("a parish card says its kind, how far and where; Directions go to its point in the phone's maps", () => {
    const t = (key: string, p?: Record<string, unknown>) =>
      key === "site:parishes.distanceAway"
        ? `${String(p?.distance)} away`
        : key === "parish.km"
          ? `${String(p?.n)} km`
          : `${String(p?.n)} mi`;
    const tr = Object.assign(t, { locale: "en" }) as never;
    expect(
      parishCardLines(
        {
          designationLabel: "Chapel",
          place: " Paducah, KY ",
          country: "",
          distanceKm: 2.4,
          distanceMiles: 1.5,
        },
        tr,
        true,
      ),
    ).toEqual({ kind: "Chapel", distance: "1.5 mi away", address: ["Paducah, KY"] });
    expect(
      parishCardLines({ designationLabel: "", place: null, country: "Kenya" }, tr, false),
    ).toEqual({
      kind: null,
      distance: null,
      address: ["Kenya"],
    });
    expect(parishDirectionsUrl({ lat: 30.2, lon: -81.5 }, "ios")).toBe(
      "https://maps.apple.com/?daddr=30.2%2C-81.5",
    );
    expect(parishDirectionsUrl({ lat: 30.2, lon: -81.5 }, "android")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=30.2%2C-81.5",
    );
    expect(parishDirectionsUrl(null)).toBeNull();
  });

  it("Pray this daily is offered for prayers, novenas, devotions, guides, practices, the Rosary and the Chaplet", () => {
    expect(
      dailyTargetFor(
        { type: "prayer", slug: "hail-mary", title: "Hail Mary" },
        "/prayers/hail-mary",
      ),
    ).toEqual({
      kind: "prayer",
      type: "prayer",
      slug: "hail-mary",
      title: "Hail Mary",
    });
    expect(dailyTargetFor({ type: "novena", slug: "n", title: "N" }, "/novenas/n")).toEqual({
      kind: "prayer",
      type: "novena",
      slug: "n",
      title: "N",
    });
    expect(dailyTargetFor({ type: "devotion", slug: "d", title: "D" }, "/devotions/d")).toEqual({
      kind: "prayer",
      type: "devotion",
      slug: "d",
      title: "D",
    });
    expect(
      dailyTargetFor(
        { type: "guide", slug: "how-to-pray-the-rosary", title: "Rosary" },
        "/guides/how-to-pray-the-rosary",
      ),
    ).toEqual({ kind: "rosary" });
    expect(
      dailyTargetFor(
        { type: "guide", slug: "how-to-pray-the-divine-mercy-chaplet", title: "Chaplet" },
        "/guides/how-to-pray-the-divine-mercy-chaplet",
      ),
    ).toEqual({ kind: "chaplet" });
    // 1.3: any guide or spiritual practice too (the owner's example: the Examination of
    // Conscience prayed each night or week); its reminder opens its page.
    expect(
      dailyTargetFor(
        { type: "guide", slug: "examination-of-conscience", title: "Examination of Conscience" },
        "/guides/examination-of-conscience",
      ),
    ).toEqual({
      kind: "prayer",
      type: "guide",
      slug: "examination-of-conscience",
      title: "Examination of Conscience",
    });
    expect(
      dailyTargetFor(
        { type: "spiritual-practice", slug: "lectio-divina", title: "Lectio Divina" },
        "/spiritual-life/lectio-divina",
      ),
    ).toEqual({
      kind: "prayer",
      type: "spiritual-practice",
      slug: "lectio-divina",
      title: "Lectio Divina",
    });
    // Not things prayed each day: a saint, a sacrament.
    expect(dailyTargetFor({ type: "saint", slug: "s", title: "S" }, "/saints/s")).toBeNull();
    expect(
      dailyTargetFor(
        { type: "sacrament", slug: "baptism", title: "Baptism" },
        "/sacraments/baptism",
      ),
    ).toBeNull();
  });

  it("mentions split at UTF-16 offsets; bad ranges are ignored", () => {
    expect(
      splitMentions("Pray the Hail Mary now.", [{ slug: "hail-mary", start: 9, end: 18 }]),
    ).toEqual([{ text: "Pray the " }, { text: "Hail Mary", slug: "hail-mary" }, { text: " now." }]);
    expect(splitMentions("abc", [{ slug: "x", start: 2, end: 9 }])).toEqual([{ text: "abc" }]);
  });

  it("symbols are drawn but not read aloud", () => {
    expect(
      spokenLine({
        kind: "spoken",
        runs: [
          { text: "✠ ", role: "symbol" },
          { text: "In the name", role: "text" },
        ],
      }),
    ).toBe("In the name");
  });

  it("only web pages open outside the app", () => {
    expect(openExternal("javascript:alert(1)")).toBe(false);
    expect(openExternal("tel:123")).toBe(false);
  });
});

describe("Reminders and the Hours", () => {
  beforeEach(() => {
    resetHoursProbe();
    useHours.setState({ available: false });
  });
  afterEach(() => {
    delete FIXTURES["/hours/morning"];
    delete FIXTURES["/hours/evening"];
    resetHoursProbe();
    useHours.setState({ available: false });
  });

  it("1.1's Reminders page is the Saved tab now: an old link opens it, Prayers & Devotions one tap away (F50)", async () => {
    const r = await renderRouter(APP, { initialUrl: "/reminders" });
    await waitFor(() => expect(r.getPathname()).toBe("/my-content"));
    await fireEvent.press(await screen.findByRole("link", { name: "Prayers & Devotions" }));
    await waitFor(() => expect(r.getPathname()).toBe("/saved/prayers-devotions"));
    expect(await screen.findByRole("button", { name: "Add a prayer" })).toBeTruthy();
  });

  it("until the website serves the Hours, nothing offers an Hour (App Review 2.1)", async () => {
    await openInApp("/saved/prayers-devotions");
    await waitFor(() => expect(calls.some((c) => c.path === "/hours/morning")).toBe(true));
    await fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" }));
    expect(await screen.findByRole("button", { name: "The Rosary" })).toBeTruthy();
    // The probe answered 404: no Hour to choose, and nothing names the Hours.
    expect(screen.queryByTestId("kind-hour")).toBeNull();
    expect(screen.queryByText("Liturgy of the Hours")).toBeNull();
    expect(screen.queryByText(/Evening Prayer/)).toBeNull();
    expect(useHours.getState().available).toBe(false);
  });

  it("an Hour's link opens the Explore tab's first page while the Hours are not served", async () => {
    const r = await renderRouter(APP, { initialUrl: "/hours/evening" });
    await waitFor(() => expect(r.getPathname()).toBe("/"));
    expect(screen.queryByTestId("screen-hour")).toBeNull();
    expect(screen.queryByTestId("hour-header")).toBeNull();
  });

  it("once the website serves them, an Hour may be chosen and an Hour opens its texts", async () => {
    const hour = {
      title: "Evening Prayer",
      parts: [{ heading: "Hymn", body: [{ kind: "text", text: "O Light serene" }] }],
      fullText: { title: "The Liturgy of the Hours", reference: "Volume I", url: null },
    };
    FIXTURES["/hours/morning"] = () => hour;
    FIXTURES["/hours/evening"] = () => hour;
    await openInApp("/saved/prayers-devotions");
    await waitFor(() => expect(useHours.getState().available).toBe(true));
    await fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" }));
    expect(await screen.findByTestId("kind-hour")).toBeTruthy();
    await act(async () => router.push("/hours/evening"));
    // The website's detail look: the label over the Hour's name (the one heading), its parts,
    // the app's Pray this daily at the foot, then the full text's reference.
    const heading = await screen.findByRole("header", { name: "Evening Prayer (Vespers)" });
    expect(heading.props.testID).toBe("screen-title");
    expect(
      within(screen.getByTestId("hour-header")).getByText("Liturgy of the Hours"),
    ).toBeTruthy();
    expect(await screen.findByRole("header", { name: "Hymn" })).toBeTruthy();
    expect(
      screen.getAllByTestId(/^(foot-actions-row|hour-full-text)$/).map((n) => n.props.testID),
    ).toEqual(["foot-actions-row", "hour-full-text"]);
    // Vespers' own reminder is off until Pray this daily turns it on, at its own time.
    const daily = screen.getByRole("togglebutton", { name: "Pray this daily" });
    expect(stands(daily)).toMatchObject({ checked: false });
    await fireEvent.press(daily);
    await waitFor(() =>
      expect(useReminders.getState().items.find((r) => r.id === "hour-evening")).toMatchObject({
        enabled: true,
        hour: 18,
        minute: 0,
        repeat: { kind: "daily" },
      }),
    );
    expect(stands(screen.getByRole("togglebutton", { name: "Pray this daily" }))).toMatchObject({
      checked: true,
    });
    await act(async () => useReminders.setState({ items: hourReminders() }));
  });

  it("once served, today's Hours are on the Calendar's day (Today's page is gone)", async () => {
    FIXTURES["/hours/morning"] = () => ({
      title: "Morning Prayer",
      parts: [{ heading: "Hymn", body: [{ kind: "text", text: "O Light serene" }] }],
    });
    await openInApp("/calendar");
    await waitFor(() => expect(useHours.getState().available).toBe(true));
    const hours = await screen.findByTestId("day-hours");
    expect(within(hours).getByRole("header", { name: "Liturgy of the Hours" })).toBeTruthy();
    expect(within(hours).getByRole("link", { name: /^Evening Prayer \(Vespers\)/ })).toBeTruthy();
    expect(
      within(screen.getByTestId("jump-chips"))
        .getAllByRole("button")
        .map((b) => b.props.accessibilityLabel),
    ).toEqual(["Readings", "Saints", "Prayer", "Hours"]);
  });

  it("every time in Saved › Prayers & Devotions is in one format, the language's own (12 or 24 hours)", async () => {
    await act(async () =>
      useReminders.setState({
        items: [
          ...hourReminders(),
          {
            id: "r1",
            kind: "rosary",
            enabled: true,
            hour: 20,
            minute: 0,
            repeat: { kind: "daily" },
          },
        ],
        readings: { enabled: true, days: [], church: null, unavailable: false },
      }),
    );
    try {
      await openInApp("/saved/prayers-devotions");
      // The readings at 8:00 in the morning, the Rosary at 8:00 in the evening.
      expect(await screen.findByText(/^Daily at 8:00\sAM$/)).toBeTruthy();
      expect(screen.getByText(/^Daily at 8:00\sPM$/)).toBeTruthy();
      // Spanish keeps the 24-hour clock everywhere on the screen (build 3 said "8:00 a. m.").
      await act(async () => useSettings.getState().setLocale("es"));
      expect(await screen.findByText("Cada día a las 8:00")).toBeTruthy();
      expect(screen.getByText("Cada día a las 20:00")).toBeTruthy();
      expect(screen.queryByText(/a\.\s?m\./)).toBeNull();
      // Korean: its own 12-hour clock in both.
      await act(async () => useSettings.getState().setLocale("ko"));
      expect(await screen.findByText("매일 오전 8:00")).toBeTruthy();
      expect(screen.getByText("매일 오후 8:00")).toBeTruthy();
    } finally {
      await act(async () =>
        useReminders.setState({
          items: hourReminders(),
          readings: { enabled: false, days: [], church: null, unavailable: false },
        }),
      );
    }
  });

  it("the reminder editor offers what, how often, the day and an adjustable time", async () => {
    await openInApp("/saved/prayers-devotions");
    await fireEvent.press(await screen.findByRole("button", { name: "Add a prayer" }));
    expect(await screen.findByRole("button", { name: "The Rosary" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Weekly" }));
    expect(screen.getByRole("button", { name: "Sunday" })).toBeTruthy();
    expect(screen.getByTestId("time-hour").props.accessibilityRole).toBe("adjustable");
  });
});

describe("Sources", () => {
  it("one alphabetical list, each source readable in one stop, page numbers at the bottom", async () => {
    await renderRouter(APP, { initialUrl: "/sources" });
    expect(await screen.findByRole("header", { name: "Sources" })).toBeTruthy();
    const cat = await screen.findByRole("link", {
      name: /^Catechism of the Catholic Church\. Second edition, Libreria Editrice Vaticana, 1997\. catechism\.example\.org$/,
    });
    expect(cat.props.accessibilityHint).toBe("Opens in your browser.");
    // The licence is its own stop, a link where the licence has a page.
    const licence = (name: string) => translate("en", "site:sources.licence", { licence: name });
    expect(screen.getByRole("link", { name: licence("Public domain") })).toBeTruthy();
    expect(
      screen.getByText(licence("Copyright of its publisher; linked, not reproduced")),
    ).toBeTruthy();
    // No letter index, no "Page x of y": only the numbers, the shown one selected.
    expect(screen.queryByText(/Page 1 of/)).toBeNull();
    expect(screen.queryByRole("button", { name: "A" })).toBeNull();
    const one = screen.getByRole("button", { name: "Page 1" });
    expect(one.props.accessibilityState).toMatchObject({ selected: true });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Page 2" })));
    expect(await screen.findByRole("link", { name: /^The Holy See/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Page 2" }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(calls.filter((c) => c.path === "/sources").map((c) => c.query.page)).toEqual([1, 2]);
  });

  it("an item page has no Sources link; the sources page opens by its address and lists the sources", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    expect(await screen.findByRole("header", { name: "Hail Mary" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Sources for/ })).toBeNull();
    expect(screen.queryByTestId("sources-link")).toBeNull();
    await act(async () => router.push("/sources/for/cmphailmary0001?title=Hail%20Mary"));
    expect(await screen.findByRole("header", { name: "Sources for Hail Mary" })).toBeTruthy();
    // Each source under its own heading, with what it was used for and the pages read.
    expect(screen.getByRole("header", { name: "Catechism of the Catholic Church" })).toBeTruthy();
    expect(screen.getByText("Facts and references.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "vatican.va/archive/ENG0015/__P9.HTM" })).toBeTruthy();
    // A Wikipedia text: its article and its history are one tap away (CC BY-SA 4.0).
    expect(screen.getByRole("link", { name: "Article: Hail Mary" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Article history and authors" })).toBeTruthy();
    expect(
      screen.getByRole("link", {
        name: translate("en", "site:sources.licence", { licence: "CC BY-SA 4.0" }),
      }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "All sources" })).toBeTruthy();
  });
});

describe("Credit lines at the foot of an item page (1.3 X1)", () => {
  const saint = FIXTURES["/items/saint/saint-catherine-laboure"]!;
  afterEach(() => {
    FIXTURES["/items/saint/saint-catherine-laboure"] = saint;
  });

  it("notices and the credit stand as quiet lines; an address opens in the browser; no Sources button", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    FIXTURES["/items/saint/saint-catherine-laboure"] = () => ({
      ...SAINT,
      credit: { source: "x", text: "Text adapted from Wikipedia, CC BY-SA 4.0." },
      notices: [
        {
          text: "Article: Catherine Labouré, CC BY-SA 4.0",
          url: "https://en.wikipedia.org/wiki/Catherine_Labour%C3%A9",
        },
        { text: "Used by permission of the copyright holder.", url: null },
        { text: "Text adapted from Wikipedia, CC BY-SA 4.0.", url: null },
      ],
    });
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    const lines = await screen.findAllByTestId("credit-line");
    // The credit first, each notice once (a repeated line is drawn once).
    expect(lines.map((l) => l.props.accessibilityLabel)).toEqual([
      "Text adapted from Wikipedia, CC BY-SA 4.0.",
      "Article: Catherine Labouré, CC BY-SA 4.0",
      "Used by permission of the copyright holder.",
    ]);
    expect(lines[1]!.props.accessibilityRole).toBe("link");
    expect(lines[1]!.props.accessibilityHint).toBe("Opens in your browser.");
    expect(lines[2]!.props.accessibilityRole).toBe("text");
    // A line with no address is plain text, not a switched-off button (VoiceOver said "dimmed").
    expect(lines[2]!.props.accessibilityState?.disabled).not.toBe(true);
    expect(lines[2]!.props.onPress).toBeUndefined();
    expect(lines[2]!.props.accessibilityHint).toBeUndefined();
    await act(async () => fireEvent.press(lines[1]!));
    expect(open).toHaveBeenCalledWith("https://en.wikipedia.org/wiki/Catherine_Labour%C3%A9");
    expect(screen.queryByTestId("sources-link")).toBeNull();
  });

  it("a line in another language than the app's is spoken in its own voice", async () => {
    await act(async () => useSettings.setState({ locale: "es" }));
    FIXTURES["/items/saint/saint-catherine-laboure"] = () => ({
      ...SAINT,
      // The credit is always the provider's English; each notice says its language.
      credit: {
        source: "wikipedia",
        text: "Text from Wikipedia (Catherine Labouré), CC BY-SA 4.0",
      },
      notices: [
        { text: "Adaptado de Wikipedia (Catherine Labouré), CC BY-SA 4.0", url: null, lang: "es" },
        {
          text: "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.",
          url: null,
          lang: "en",
        },
      ],
    });
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    const lines = await screen.findAllByTestId("credit-line");
    expect(lines.map((l) => l.props.accessibilityLanguage)).toEqual(["en-US", undefined, "en-US"]);
  });

  it("an older server without notices: nothing extra is drawn", async () => {
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    await screen.findByRole("header", { name: /Catherine/ });
    expect(screen.queryByTestId("credit-line")).toBeNull();
  });

  it("a line that names a licence links the licence too (CC BY-SA asks for it)", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    FIXTURES["/items/saint/saint-catherine-laboure"] = () => ({
      ...SAINT,
      notices: [
        {
          text: "Adapted from Wikipedia (Catherine Labouré), CC BY-SA 4.0",
          url: "https://en.wikipedia.org/wiki/Catherine_Labour%C3%A9",
          licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
          lang: "en",
        },
        { text: "Used by permission of the copyright holder.", url: null, licenseUrl: null },
      ],
    });
    await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    const licence = await screen.findByRole("link", {
      name: translate("en", "site:sources.licence", { licence: "CC BY-SA 4.0" }),
    });
    expect(screen.getAllByTestId("credit-licence")).toHaveLength(1);
    await act(async () => fireEvent.press(licence));
    expect(open).toHaveBeenCalledWith("https://creativecommons.org/licenses/by-sa/4.0/");
    open.mockRestore();
  });

  it("names a Creative Commons licence from its address", () => {
    expect(licenceNameFrom("https://creativecommons.org/licenses/by-sa/4.0/")).toBe("CC BY-SA 4.0");
    expect(licenceNameFrom("https://creativecommons.org/licenses/by/3.0/")).toBe("CC BY 3.0");
    expect(licenceNameFrom("https://creativecommons.org/publicdomain/zero/1.0/")).toBe("CC0 1.0");
    expect(licenceNameFrom("https://example.org/licence")).toBeNull();
    expect(licenceNameFrom(null)).toBeNull();
  });
});

describe("Related items (F45)", () => {
  const saint = FIXTURES["/items/saint/saint-catherine-laboure"]!;
  afterEach(() => {
    FIXTURES["/items/saint/saint-catherine-laboure"] = saint;
  });

  it("as the website's related links: a subheading, then plain link lines, each one stop", async () => {
    FIXTURES["/items/saint/saint-catherine-laboure"] = () => ({
      ...SAINT,
      related: [
        {
          id: "cmphailmary0001",
          type: "prayer",
          slug: "hail-mary",
          title: "Hail Mary",
          url: "https://etviafidei.com/prayers/hail-mary",
        },
        {
          id: "n1",
          type: "novena",
          slug: "divine-mercy-novena",
          title: "Divine Mercy Novena",
          url: "https://etviafidei.com/novenas/divine-mercy-novena",
        },
      ],
    });
    const r = await renderRouter(APP, { initialUrl: "/saints/saint-catherine-laboure" });
    const related = await screen.findByTestId("item-related");
    expect(within(related).getByRole("header", { name: "Related" })).toBeTruthy();
    const links = within(related).getAllByRole("link");
    expect(links.map((l) => l.props.accessibilityLabel)).toEqual([
      "Hail Mary",
      "Divine Mercy Novena",
    ]);
    // A link's words in the link colour, underlined: no rows with arrows.
    expect(StyleSheet.flatten(within(links[0]!).getByText("Hail Mary").props.style)).toEqual(
      expect.objectContaining({ textDecorationLine: "underline" }),
    );
    await act(async () => fireEvent.press(links[0]!));
    await waitFor(() => expect(r.getPathname()).toBe("/prayers/hail-mary"));
  });
});
