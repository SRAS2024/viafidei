import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import { AccessibilityInfo, Linking, Share, StyleSheet } from "react-native";

import { ApiError } from "@/api/errors";

import { initialVariant, splitMentions, spokenLine } from "@/components";
import { resetHoursProbe, useHours } from "@/hours/availability";
import { routeForIncoming, openExternal } from "@/routes/links";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { useSettings } from "@/store/settings";
import { resetParishChecks } from "@/screens/myParish";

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
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Location = require("expo-location") as {
  requestForegroundPermissionsAsync: jest.Mock;
};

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
              subtitle: "Marian prayer",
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
    getApiClient: () => ({ cached: async () => null, get, store: async () => undefined }),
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

beforeEach(async () => {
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
  });
  resetParishChecks();
});

describe("Today", () => {
  it("names the day, its season, rank and colour in words, then the readings, saints and prayer", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    expect(
      await screen.findByRole("header", { name: "Saturday of the 34th Week in Ordinary Time" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("Ordinary Time, Weekday")).toBeTruthy();
    expect(screen.getByLabelText("Liturgical colour: Green")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Readings" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "First Reading" })).toBeTruthy();
    expect(screen.getByText("And he showed me a river of water of life")).toBeTruthy();
    // A reading without verified text says so and links to the source.
    expect(screen.getByRole("link", { name: "Read it at USCCB" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Saturday Mass" })).toBeChecked();
    expect(screen.getByRole("header", { name: "Today's Feast Day Saints" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Saint Catherine Labouré, Religious, Feast November 28" }),
    ).toBeTruthy();
    expect(screen.getByRole("header", { name: "Prayer of the day" })).toBeTruthy();
    const call = calls.find((c) => c.path === "/today");
    expect(call?.query.church).toBe("roman");
    expect(call?.query.tz).toBeTruthy();
  });

  it("after a Church change offline, Today never shows the Roman day under it", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    expect(await screen.findByText("Saturday of the 34th Week in Ordinary Time")).toBeTruthy();
    mockNet.offline = true;
    await act(async () => useSettings.getState().setChurch("byzantine"));
    expect(
      await screen.findByText("You're offline, and this hasn't been saved on this device yet."),
    ).toBeTruthy();
    expect(screen.queryByText("Saturday of the 34th Week in Ordinary Time")).toBeNull();
    expect(screen.queryByText("Roman Calendar for the United States")).toBeNull();
    mockNet.offline = false;
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("The calendar of this Church is not yet available in Via Fidei."),
    ).toBeTruthy();
  });

  it("choosing the vigil Mass loads its readings", async () => {
    await renderRouter(APP, { initialUrl: "/" });
    await fireEvent.press(
      await screen.findByRole("radio", { name: "Sunday Vigil (Saturday evening)" }),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/readings" && c.query.mass === "vigil")).toBe(true),
    );
  });
});

describe("Prayers hub and lists", () => {
  it("lists every section of the website, grouped as its menu, with the featured guides", async () => {
    await renderRouter(APP, { initialUrl: "/prayers" });
    for (const name of [
      "Litanies",
      "Devotions",
      "Novenas",
      "Saints",
      "Our Lady",
      "Doctors of the Church",
      "Popes",
      "Sacraments",
      "Spiritual Life",
      "Liturgy",
      "Rites",
      "History",
      "Church Documents",
    ]) {
      expect(await screen.findByRole("link", { name: new RegExp(`^${name}`) })).toBeTruthy();
    }
    expect(screen.getByRole("link", { name: /^How to pray the Rosary/ })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /^How to pray the Divine Mercy Chaplet/ }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Prayers, 1,028" })).toBeTruthy();
  });

  it("a list has a labelled search, filter chips that say selected, and Show more", async () => {
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    expect(await screen.findByRole("header", { name: "Prayers" })).toBeTruthy();
    expect(screen.getByLabelText("Search prayers")).toBeTruthy();
    // The website's "All" comes first and is the choice when nothing is filtered.
    expect(await screen.findByRole("radio", { name: "All" })).toBeChecked();
    const marian = await screen.findByRole("radio", { name: "Marian, 103" });
    expect(marian).not.toBeChecked();
    await fireEvent.press(marian);
    expect(await screen.findByRole("radio", { name: "Marian, 103" })).toBeChecked();
    expect(useLists.getState().lists.prayers?.filter).toBe("marian");
    // Choosing the chosen radio again keeps it; "All" is the way back.
    await fireEvent.press(screen.getByRole("radio", { name: "Marian, 103" }));
    expect(screen.getByRole("radio", { name: "Marian, 103" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "All" }));
    expect(await screen.findByRole("radio", { name: "All" })).toBeChecked();
    expect(useLists.getState().lists.prayers?.filter).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Marian, 103" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByRole("link", { name: "Our Father" })).toBeTruthy();
    expect(screen.getByText("2 of 31")).toBeTruthy();
  });

  it("the filter survives leaving the list and coming back", async () => {
    await act(async () => useLists.getState().set("prayers", { filter: "marian" }));
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    expect(await screen.findByRole("radio", { name: "Marian, 103" })).toBeChecked();
  });

  it("history is a timeline of accordions that say expanded or collapsed", async () => {
    await renderRouter(APP, { initialUrl: "/explore/history" });
    const row = await screen.findByRole("button", { name: "c. 33: Pentecost" });
    expect(row).toBeCollapsed();
    // VoiceOver: "c. 33: Pentecost, collapsed, button. Opens here, on this page."
    expect(row.props.accessibilityValue).toMatchObject({ text: "collapsed" });
    expect(row.props.accessibilityHint).toBe("Opens here, on this page.");
    await fireEvent.press(row);
    expect(screen.getByRole("button", { name: "c. 33: Pentecost" })).toBeExpanded();
    expect(screen.getByRole("link", { name: "Saint Peter the Apostle" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Oldest first" })).toBeChecked();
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
      expect(screen.queryByRole("radio", { name: "Marian, 103" })).toBeNull();
      await fireEvent.press(trigger);
      const sheet = await screen.findByTestId("filter-sheet");
      expect(within(sheet).getAllByRole("radio")).toHaveLength(5);
      expect(within(sheet).getByRole("radio", { name: "All" })).toBeChecked();
      await fireEvent.press(within(sheet).getByRole("radio", { name: "Saints, 90" }));
      expect(useLists.getState().lists.prayers?.filter).toBe("saints");
      expect(
        await screen.findByRole("button", { name: "Filter Prayers: Saints, 90" }),
      ).toBeTruthy();
    } finally {
      prayers.filters = before;
    }
  });

  it("offline, a new search never lists the previous results under it", async () => {
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    expect(await screen.findByRole("link", { name: "Hail Mary, Marian prayer" })).toBeTruthy();
    mockNet.offline = true;
    await fireEvent.press(screen.getByRole("radio", { name: "Marian, 103" }));
    expect(
      await screen.findByText("You're offline, and this hasn't been saved on this device yet."),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Hail Mary, Marian prayer" })).toBeNull();
  });

  it("a website section link opens the app's list", () => {
    expect(routeForIncoming("https://etviafidei.com/litanies")).toBe("/explore/litanies");
    expect(routeForIncoming("https://etviafidei.com/history")).toBe("/explore/history");
    expect(routeForIncoming("https://etviafidei.com/parishes")).toBe("/parish");
  });
});

describe("Item pages", () => {
  it("a prayer is the title then the prayer, with language chips and a discreet machine flag", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    expect(await screen.findByRole("header", { name: "Hail Mary" })).toBeTruthy();
    expect(screen.queryByText("Marian prayer")).toBeNull();
    const group = screen.getByLabelText("Hail Mary language");
    expect(within(group).getByRole("radio", { name: "English" })).toBeChecked();
    await fireEvent.press(within(group).getByRole("radio", { name: "Latin" }));
    expect(screen.getByLabelText("Ave Maria, gratia plena")).toBeTruthy();
    expect(screen.queryByTestId("machine-flag")).toBeNull();
    await fireEvent.press(within(group).getByRole("radio", { name: "Spanish" }));
    expect(screen.getByTestId("machine-flag")).toHaveTextContent("Machine translation");
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
  });

  it("an item page's heading is never empty: the list's title, or what went wrong", async () => {
    // The list was seen online; the prayer itself was never opened, and now there is no network.
    await renderRouter(APP, { initialUrl: "/explore/prayers" });
    const row = await screen.findByRole("link", { name: "Hail Mary, Marian prayer" });
    mockNet.offline = true;
    await fireEvent.press(row);
    expect(
      await screen.findByText("You're offline, and this hasn't been saved on this device yet."),
    ).toBeTruthy();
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

  it("Favorite is a toggle that says on or off and is kept on the phone", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    const fav = await screen.findByRole("togglebutton", { name: "Favorite" });
    expect(fav.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(fav);
    expect(
      screen.getByRole("togglebutton", { name: "Favorite" }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    });
    expect(useFavorites.getState().items[0]).toMatchObject({ type: "prayer", slug: "hail-mary" });
  });

  it("Share sends the etviafidei.com address", async () => {
    const spy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    await fireEvent.press(await screen.findByRole("button", { name: "Share" }));
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://etviafidei.com/prayers/hail-mary" }),
    );
    spy.mockRestore();
  });

  it("the Rosary guide: jump links near the top, numbered steps, today's mysteries, prayers in place", async () => {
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
    expect(screen.getByRole("header", { name: "Step 1: Make the Sign of the Cross" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Joyful Mysteries (today)" })).toBeChecked();
    expect(
      screen.getByLabelText("Mystery 1: The Annunciation. Luke 1:26–38. Fruit: Humility"),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Sorrowful Mysteries" }));
    expect(
      screen.getByLabelText("Mystery 1: The Agony in the Garden. Fruit: Sorrow for sin"),
    ).toBeTruthy();
    // A prayer the step names opens in place.
    await fireEvent.press(screen.getByRole("link", { name: "Hail Mary" }));
    expect(await screen.findByTestId("prayer-sheet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hail Mary" })).toBeCollapsed();
    expect(screen.getByRole("button", { name: "Pray along: How to Pray the Rosary" })).toBeTruthy();
    expect(screen.getByTestId("pray-along-speed")).toBeTruthy();
    expect(calls.find((c) => c.path.startsWith("/items/guide"))?.query.weekday).toBe(
      new Date().getDay(),
    );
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

  it("a sacrament: matter and form as pairs, effects as a list", async () => {
    await renderRouter(APP, { initialUrl: "/sacraments/baptism" });
    expect(await screen.findByRole("header", { name: "Matter and form" })).toBeTruthy();
    expect(screen.getByLabelText("Matter: Natural water")).toBeTruthy();
    expect(screen.getByLabelText("Forgiveness of sins")).toBeTruthy();
  });

  it("a parish: address, directions, OpenStreetMap credit, and My parish kept on the phone", async () => {
    await renderRouter(APP, {
      initialUrl: "/parishes/blessed-trinity-catholic-church-jacksonville",
    });
    expect(
      await screen.findByLabelText(
        "Address: 10472 Beach Boulevard, Jacksonville, Florida 32246, United States",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Directions" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Map data © OpenStreetMap contributors" }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Make this my parish" }));
    expect(useSettings.getState().myParish?.slug).toBe(
      "blessed-trinity-catholic-church-jacksonville",
    );
    expect(screen.getByRole("button", { name: "Remove as my parish" })).toBeTruthy();
  });
});

describe("Search", () => {
  it("puts exact matches first under their own heading", async () => {
    await renderRouter(APP, { initialUrl: "/search?q=rosary" });
    expect(await screen.findByRole("header", { name: "Exact matches" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rosary, Guide" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "More results" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rosary Chapel, Parish, Paducah, KY" })).toBeTruthy();
  });
});

describe("Calendar", () => {
  it("steps by day, and a Church without its calendar says so instead of showing Roman days", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    expect(await screen.findByRole("button", { name: "Church, Roman (Latin)" })).toBeTruthy();
    expect(await screen.findByLabelText("Liturgical colour: Green")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Next day" }));
    await waitFor(() => expect(calls.filter((c) => c.path === "/today").length).toBeGreaterThan(1));
    await fireEvent.press(screen.getByRole("button", { name: "Church, Roman (Latin)" }));
    const sheet = await screen.findByTestId("church-sheet");
    expect(within(sheet).getAllByRole("radio")).toHaveLength(25);
    await fireEvent.press(within(sheet).getByRole("radio", { name: "Maronite" }));
    expect(useSettings.getState().church).toBe("maronite");
    expect(
      await screen.findByText("The calendar of this Church is not yet available in Via Fidei."),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Liturgical colour: Green")).toBeNull();
    expect(screen.queryByText("Saturday of the 34th Week in Ordinary Time")).toBeNull();
  });

  it("offline, another day never shows the previous day's feast; a saved day says it is saved", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    expect(await screen.findByText("Saturday of the 34th Week in Ordinary Time")).toBeTruthy();
    mockNet.offline = true;
    await fireEvent.press(screen.getByRole("button", { name: "Next day" }));
    expect(
      await screen.findByText("You're offline, and this hasn't been saved on this device yet."),
    ).toBeTruthy();
    expect(screen.queryByText("Saturday of the 34th Week in Ordinary Time")).toBeNull();
    expect(screen.queryByLabelText("Liturgical colour: Green")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Previous day" }));
    expect(
      await screen.findByText("You're offline. Showing what was saved on this device."),
    ).toBeTruthy();
    expect(screen.getByText("Saturday of the 34th Week in Ordinary Time")).toBeTruthy();
  });

  it("Go to today stays in place (dimmed on today), and the date is spoken once", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    const toToday = await screen.findByRole("button", { name: "Go to today" });
    expect(toToday).toBeDisabled();
    expect(toToday.props.accessibilityHint).toBe("Today is already shown.");
    await fireEvent.press(screen.getByRole("button", { name: "Next day" }));
    expect(screen.getByRole("button", { name: "Go to today" })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: "Go to today" }));
    expect(screen.getByRole("button", { name: "Go to today" })).toBeDisabled();
    expect(screen.getByTestId("calendar-date").props.accessibilityLiveRegion).toBeUndefined();
  });

  it("the date picker's days say their full date and which is chosen", async () => {
    await renderRouter(APP, { initialUrl: "/calendar" });
    await fireEvent.press(await screen.findByRole("button", { name: "Choose a date" }));
    const picker = await screen.findByTestId("date-picker");
    const selected = within(picker)
      .getAllByRole("button")
      .filter((b) => b.props.accessibilityState?.selected);
    expect(selected).toHaveLength(1);
    expect(within(picker).getByRole("button", { name: "Next month" })).toBeTruthy();
  });
});

describe("parishes that were withdrawn or moved", () => {
  const GONE = {
    id: "pg1",
    slug: "saint-gone-chapel",
    title: "Saint Gone Chapel",
    designationLabel: "Chapel",
    place: "Brooklyn, New York",
    country: "United States",
    url: "https://etviafidei.com/parishes/saint-gone-chapel",
  };

  it("a withdrawn parish's page says why; my parish becomes the notice; a favorite can be removed", async () => {
    await act(async () => {
      useSettings.getState().setMyParish(GONE);
      useFavorites
        .getState()
        .toggle({ id: "pg1", type: "parish", slug: GONE.slug, title: GONE.title });
    });
    await renderRouter(APP, { initialUrl: "/parishes/saint-gone-chapel" });
    expect(await screen.findByText("This parish is no longer listed. It has closed.")).toBeTruthy();
    // Named by what the phone kept, never "Page not found".
    expect(screen.getByTestId("screen-title").props.accessibilityLabel).toBe("Saint Gone Chapel");
    expect(useSettings.getState().myParish).toBeNull();
    expect(useSettings.getState().parishNotice).toEqual({
      id: "pg1",
      name: "Saint Gone Chapel",
      nameOriginal: null,
      reason: "closed",
      source: "phone",
    });
    expect(useFavorites.getState().items[0]?.withdrawn).toEqual({ reason: "closed" });
    expect(screen.getByRole("button", { name: "Choose another parish" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove from favorites" }));
    expect(useFavorites.getState().items).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Choose another parish" }));
    expect(
      await screen.findByText(
        "Your parish, Saint Gone Chapel, is no longer listed. It has closed.",
      ),
    ).toBeTruthy();
  });

  it("an old address opens the parish that took its place; My parish and the favorite follow", async () => {
    await act(async () => {
      useSettings
        .getState()
        .setMyParish({ ...GONE, id: "pa-old", slug: "old-saint-anne", title: "Saint Anne" });
      useFavorites
        .getState()
        .toggle({ id: "pa-old", type: "parish", slug: "old-saint-anne", title: "Saint Anne" });
    });
    await renderRouter(APP, { initialUrl: "/parishes/old-saint-anne" });
    expect(
      await screen.findByText("Saint Anne is now listed as Saint Anne and Saint Joachim."),
    ).toBeTruthy();
    await waitFor(() =>
      expect(useSettings.getState().myParish?.slug).toBe("saint-anne-and-saint-joachim"),
    );
    expect(useSettings.getState().myParish?.id).toBe("pa2");
    expect(useFavorites.getState().items.map((f) => [f.id, f.slug, f.title])).toEqual([
      ["pa2", "saint-anne-and-saint-joachim", "Saint Anne and Saint Joachim"],
    ]);
    // Make this my parish already says it is.
    expect(screen.getByRole("button", { name: "Remove as my parish" })).toBeTruthy();
  });

  it("the Parish tab says the account's notice with its reason; Choose goes to the search; Dismiss hides it", async () => {
    const focus = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await act(async () =>
      useSettings.getState().setParishNotice({
        id: "pg1",
        name: "Saint Gone Chapel",
        nameOriginal: null,
        reason: "not_in_communion",
        source: "account",
      }),
    );
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByText(
        "Your parish, Saint Gone Chapel, is no longer listed. It is not in full communion with the Catholic Church.",
      ),
    ).toBeTruthy();
    const choose = screen.getByRole("button", { name: "Choose another parish" });
    expect(choose.props.accessibilityHint).toBe("Goes to Find a parish.");
    focus.mockClear();
    await fireEvent.press(choose);
    // The cursor goes to the search field (and the keyboard opens there for typing).
    const focusedSearch = () =>
      focus.mock.calls.some(
        ([node, event]) =>
          event === "focus" &&
          (node as unknown as { props?: { testID?: string } })?.props?.testID === "parish-search",
      );
    await waitFor(() => expect(focusedSearch()).toBe(true));
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(useSettings.getState().parishNotice).toBeNull();
    expect(screen.queryByTestId("parish-withdrawn")).toBeNull();
    expect(
      screen.getByText("Open a parish and choose Make this my parish to keep it here."),
    ).toBeTruthy();
    focus.mockRestore();
  });

  it("the Parish tab checks the kept parish quietly: a withdrawn one becomes the notice", async () => {
    await act(async () => useSettings.getState().setMyParish(GONE));
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByText(
        "Your parish, Saint Gone Chapel, is no longer listed. It has closed.",
      ),
    ).toBeTruthy();
    expect(useSettings.getState().myParish).toBeNull();
  });
});

describe("Parish tab", () => {
  it("explains location before asking, and a refusal is graceful", async () => {
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(await screen.findByText(/approximate location/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Use my location" }));
    expect(await screen.findByText(/can't see your location/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Settings" })).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
  });

  it("My parish is shown first; search finds parishes by name or place", async () => {
    await act(async () =>
      useSettings.getState().setMyParish({
        id: "pa1",
        slug: PARISH_ROW.slug,
        title: PARISH_ROW.title,
        designationLabel: "Parish",
        place: "Jacksonville, Florida",
        country: "United States",
        url: PARISH_ROW.url,
      }),
    );
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByRole("link", {
        name: "Blessed Trinity Catholic Church, Parish, Jacksonville, Florida, United States",
      }),
    ).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Search by name, city or postal code"),
      "blessed trinity",
    );
    await waitFor(() => expect(calls.some((c) => c.path === "/parishes")).toBe(true), {
      timeout: 2000,
    });
  });
});

describe("Profile", () => {
  it("settings, favorites, the Agreement, Share Via Fidei, and Sources at the foot", async () => {
    const spy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    await renderRouter(APP, { initialUrl: "/profile" });
    expect(await screen.findByRole("radio", { name: "Light" })).toBeChecked();
    expect(screen.getByRole("button", { name: /^Prayer language/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Female" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "1.25×" }));
    expect(useSettings.getState().rate).toBe(1.25);
    await fireEvent.press(screen.getByRole("radio", { name: "Male" }));
    expect(useSettings.getState().voice).toBe("male");
    expect(screen.getByTestId("account-row").props.accessibilityLabel).toMatch(
      /^Sign in or create an account/,
    );
    expect(screen.getByTestId("reminders-row")).toBeTruthy();
    expect(screen.getByTestId("downloads-row")).toBeTruthy();
    expect(screen.getByTestId("support-row")).toBeTruthy();
    // The Agreement could not be loaded here: the row opens the website's page, never
    // "Coming in a later update".
    const agreement = screen.getByTestId("agreement-row");
    expect(agreement.props.accessibilityLabel).toBe("The Via Fidei Agreement");
    expect(agreement.props.accessibilityHint).toBe("Opens in your browser.");
    expect(screen.queryByText(/later update/)).toBeNull();
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await fireEvent.press(agreement);
    expect(open).toHaveBeenCalledWith("https://etviafidei.com/agreement");
    open.mockRestore();
    // Share names no store (App Review 2.3.10): a neutral line in every language.
    expect(
      screen.getByRole("button", { name: "Share Via Fidei, A link to download Via Fidei" }),
    ).toBeTruthy();
    expect(screen.queryByText(/Google Play|App Store/)).toBeNull();
    // Sources: a real row now, the last one on the screen.
    expect(screen.getByRole("link", { name: "Sources" })).toBeTruthy();
    expect(screen.queryByText(/Give|Donat/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Share Via Fidei/ }));
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://etviafidei.com/download" }),
    );
    spy.mockRestore();
  });

  it("the prayer language opens prayers in that language where they have it", async () => {
    await renderRouter(APP, { initialUrl: "/profile" });
    await fireEvent.press(await screen.findByRole("button", { name: /^Prayer language/ }));
    await fireEvent.press(
      within(await screen.findByTestId("prayer-language-sheet")).getByRole("radio", {
        name: "Latin",
      }),
    );
    expect(useSettings.getState().prayerLanguage).toBe("la");
    expect(initialVariant(HAIL_MARY as never, "la")).toBe("la");
    expect(initialVariant(HAIL_MARY as never, "el")).toBe("en");
  });

  it("favorites are listed, newest first", async () => {
    await act(async () => {
      useFavorites
        .getState()
        .toggle({ id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" });
      useFavorites
        .getState()
        .toggle({ id: "s1", type: "saint", slug: "saint-agnes", title: "Saint Agnes" });
    });
    await renderRouter(APP, { initialUrl: "/favorites" });
    const rows = await screen.findAllByRole("link");
    const names = rows.map((r) => r.props.accessibilityLabel);
    expect(names.indexOf("Saint Agnes")).toBeLessThan(names.indexOf("Hail Mary"));
  });

  it("favorites say where they are kept: this device, or the account on every device and the website", async () => {
    await renderRouter(APP, { initialUrl: "/favorites" });
    expect(await screen.findByTestId("favorites-where")).toHaveTextContent(
      "Kept on this device. Sign in, and your favorites follow you to your other devices and to the website.",
    );
    expect(screen.queryByText(/When accounts arrive/)).toBeNull();
    await act(async () =>
      useAccount.setState({
        user: { id: "u1", email: "e@x.org", firstName: "Emma", lastName: "D", emailVerified: true },
      }),
    );
    expect(screen.getByTestId("favorites-where")).toHaveTextContent(
      "Kept with your account: your favorites follow you to your other devices and to the website.",
    );
  });

  it("a withdrawn favorite stays, says why, and can be removed", async () => {
    await act(async () =>
      useFavorites.setState({
        items: [
          {
            id: "pg1",
            type: "parish",
            slug: "saint-gone-chapel",
            title: "Saint Gone Chapel",
            savedAt: "2026-12-01T00:00:00Z",
            withdrawn: { reason: "not_in_communion" },
          },
          {
            id: "p1",
            type: "prayer",
            slug: "hail-mary",
            title: "Hail Mary",
            savedAt: "2026-11-01T00:00:00Z",
          },
        ],
      }),
    );
    await renderRouter(APP, { initialUrl: "/favorites" });
    expect(
      await screen.findByLabelText(
        "Saint Gone Chapel. No longer listed. It is not in full communion with the Catholic Church.",
      ),
    ).toBeTruthy();
    // Not a link to a page that is gone.
    expect(screen.queryByRole("link", { name: /Saint Gone Chapel/ })).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Remove Saint Gone Chapel from favorites" }),
    );
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(screen.queryByLabelText(/Saint Gone Chapel/)).toBeNull();
  });
});

describe("pure helpers", () => {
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

  it("only https pages open outside the app", () => {
    expect(openExternal("javascript:alert(1)")).toBe(false);
    expect(openExternal("tel:123")).toBe(false);
    expect(openExternal("http://example.com")).toBe(false);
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

  it("until the website serves the Hours, Reminders has no Hours section (App Review 2.1)", async () => {
    await renderRouter(APP, { initialUrl: "/reminders" });
    expect(
      await screen.findByRole("switch", {
        name: /^Daily reading reminder, Every day at 8:00 a\.m\./,
      }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add a reminder" })).toBeTruthy();
    await waitFor(() => expect(calls.some((c) => c.path === "/hours/morning")).toBe(true));
    // The probe answered 404: the reading switch is the only switch, and nothing names the Hours.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByText("Liturgy of the Hours")).toBeNull();
    expect(screen.queryByText(/Evening Prayer/)).toBeNull();
    expect(useHours.getState().available).toBe(false);
  });

  it("an Hour's link opens Today while the Hours are not served", async () => {
    await renderRouter(APP, { initialUrl: "/hours/evening" });
    expect(
      await screen.findByRole("header", { name: "Saturday of the 34th Week in Ordinary Time" }),
    ).toBeTruthy();
    expect(screen.queryByTestId("screen-hour")).toBeNull();
  });

  it("once the website serves them, the seven Hours are switches and an Hour opens its texts", async () => {
    const hour = {
      title: "Evening Prayer",
      parts: [{ heading: "Hymn", body: [{ kind: "text", text: "O Light serene" }] }],
      fullText: { title: "The Liturgy of the Hours", reference: "Volume I", url: null },
    };
    FIXTURES["/hours/morning"] = () => hour;
    FIXTURES["/hours/evening"] = () => hour;
    await renderRouter(APP, { initialUrl: "/reminders" });
    await waitFor(() => expect(useHours.getState().available).toBe(true));
    expect(await screen.findByText("Liturgy of the Hours")).toBeTruthy();
    expect(screen.getAllByRole("switch")).toHaveLength(8);
    expect(
      screen.getByRole("switch", { name: /^Evening Prayer \(Vespers\), Daily at 6:00\sPM/ }),
    ).toBeTruthy();
    await act(async () => router.push("/hours/evening"));
    expect(await screen.findByRole("header", { name: "Evening Prayer (Vespers)" })).toBeTruthy();
    expect(await screen.findByRole("header", { name: "Hymn" })).toBeTruthy();
    expect(screen.getByTestId("hour-full-text")).toBeTruthy();
  });

  it("the reminder editor offers what, how often, the day and an adjustable time", async () => {
    await renderRouter(APP, { initialUrl: "/reminders" });
    await fireEvent.press(await screen.findByRole("button", { name: "Add a reminder" }));
    expect(await screen.findByRole("radio", { name: "The Rosary" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Weekly" }));
    expect(screen.getByRole("radio", { name: "Sunday" })).toBeTruthy();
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
    expect(screen.getByRole("link", { name: "Licence: Public domain" })).toBeTruthy();
    expect(
      screen.getByText("Licence: Copyright of its publisher; linked, not reproduced"),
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

  it("each page ends with a small Sources link that names the page; it opens that page's sources", async () => {
    await renderRouter(APP, { initialUrl: "/prayers/hail-mary" });
    const link = await screen.findByRole("link", { name: "Sources for Hail Mary" });
    expect(link).toHaveTextContent("Sources");
    await act(async () => fireEvent.press(link));
    expect(await screen.findByRole("header", { name: "Sources for Hail Mary" })).toBeTruthy();
    // Each source under its own heading, with what it was used for and the pages read.
    expect(screen.getByRole("header", { name: "Catechism of the Catholic Church" })).toBeTruthy();
    expect(screen.getByText("Facts and references.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "vatican.va/archive/ENG0015/__P9.HTM" })).toBeTruthy();
    // A Wikipedia text: its article and its history are one tap away (CC BY-SA 4.0).
    expect(screen.getByRole("link", { name: "Article: Hail Mary" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Article history and authors" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Licence: CC BY-SA 4.0" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All sources" })).toBeTruthy();
  });
});
