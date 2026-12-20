/**
 * S2's tests (Profile, Parish; DESIGN-1.1 §5, §6, §10.6), first moved in M0 from
 * screens.test.tsx and shell.test.tsx, then extended for 1.1: Profile's order signed in and
 * out, Delete account (Are you sure?, then the password), Log out and their focus and
 * announcements; the Parish tab's states A–E and D′, the locked web view's wiring, Near me
 * only on a tap, and Make this my parish. The setup is a copy of screens.test.tsx's.
 *
 * 1.2 (stream E): My Parish is the parish's website alone under a slim bar whose back arrow
 * asks "Do you want to change or remove this as your parish?", and Confirm opens the parish as
 * the website's card (Choose another parish, Remove as my parish).
 *
 * 1.4 (D1–D4): Profile is the photo, the name and five centred rows; its settings are on
 * Profile settings, and Delete account is on Account management. How every page under Profile
 * opens and goes back is in profile-pages.test.tsx.
 */
import { Stack } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, within } from "expo-router/testing-library";
import path from "node:path";
import {
  AccessibilityInfo,
  Alert,
  Linking,
  Share,
  StyleSheet,
  type AlertButton,
} from "react-native";

import { ApiError } from "@/api/errors";

import { initialVariant } from "@/components";
import { translate } from "@/i18n";
import { useDownloads, type Download } from "@/offline/downloads";
import { signedInForTests } from "@/onboarding/gate";
import { platformBottom } from "@/parish/ParishWebView";
import { FIRST_LOAD_TIMEOUT_MS } from "@/parish/web/config";
import { useAccount } from "@/store/account";
import { useFavorites } from "@/store/favorites";
import { useLists } from "@/store/lists";
import { useSettings } from "@/store/settings";
import { resetParishChecks } from "@/screens/myParish";
import FavoritesScreen from "../app/(tabs)/(explore,parish,content,profile)/favorites";
import ProfileScreen from "../app/(tabs)/(profile)/profile";
import ProfileSettingsScreen from "../app/(tabs)/(profile)/profile/settings";

import { stands } from "./support/reader";

jest.mock("expo-network", () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));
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
/**
 * The props each screen was last drawn with, by its test id: the 1.2 header contract
 * (`header="stack"`, `backShown`, `onBack`), which stream A's bar draws. The real Screen draws.
 */
const mockScreens = new Map<string, Record<string, unknown>>();
jest.mock("@/components/Screen", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof import("react");
  const actual = jest.requireActual("@/components/Screen") as typeof import("@/components/Screen");
  function Screen(props: Parameters<typeof actual.Screen>[0]) {
    if (props.testID) mockScreens.set(props.testID, props as Record<string, unknown>);
    return React.createElement(actual.Screen, props);
  }
  return { ...actual, Screen };
});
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

/** A parish page as the 1.1 API sends it: `website` only once confirmed (or null). */
function withWebsite(
  slug: string,
  title: string,
  website: { url: string; host: string; secure: boolean } | null,
) {
  return {
    ...PARISH,
    id: `p-${slug}`,
    slug,
    title,
    url: `https://etviafidei.com/parishes/${slug}`,
    body: { ...PARISH.body, name: title, website },
  };
}

/** Kept as My parish (what the parish's page made it). */
const mine = (slug: string, title: string) => ({
  id: `p-${slug}`,
  slug,
  title,
  designationLabel: "Parish",
  place: "Chicago, Illinois",
  country: "United States",
  url: `https://etviafidei.com/parishes/${slug}`,
});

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
  // In the reader's language, as the API answers (Spanish has its title; German shows English).
  "/items/prayer/hail-mary": () => {
    const requested = useSettings.getState().locale ?? "en";
    const shown = requested === "es" ? "es" : "en";
    return {
      id: "cmphailmary0001",
      type: "prayer",
      slug: "hail-mary",
      title: shown === "es" ? "Ave María" : "Hail Mary",
      subtitle: "Marian prayer",
      url: "https://etviafidei.com/prayers/hail-mary",
      body: { prayerType: "marian", prayer: HAIL_MARY },
      language: { requested, shown, machineTranslated: shown === "es" },
      prayAlong: { kind: "prayer", slug: "hail-mary" },
    };
  },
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
  "/items/parish/holy-name-cathedral": () =>
    withWebsite("holy-name-cathedral", "Holy Name Cathedral", {
      url: "https://www.holynamecathedral.org/",
      host: "www.holynamecathedral.org",
      secure: true,
    }),
  "/items/parish/saint-http-parish": () =>
    withWebsite("saint-http-parish", "Saint Http Parish", {
      url: "http://sainthttp.org/",
      host: "sainthttp.org",
      secure: false,
    }),
  "/items/parish/saint-facebook-parish": () =>
    withWebsite("saint-facebook-parish", "Saint Facebook Parish", {
      url: "https://www.facebook.com/SaintFacebookParish",
      host: "www.facebook.com",
      secure: true,
    }),
  "/items/parish/saint-no-site": () => withWebsite("saint-no-site", "Saint No Site", null),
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
/** The account calls Profile and its account screens make. */
const mockAccountApi = {
  agreement: async () => null,
  agreementCheck: async () => ({ doc: null, state: "absent" }),
  me: jest.fn(async () => null),
  logout: jest.fn(async () => undefined),
  deleteAccount: jest.fn(async (_password: string) => undefined),
  resendVerification: jest.fn(async () => ({ email: "emma.dawson@example.com" })),
};
/**
 * The network switch, what this "phone" has saved (as the real client keeps it), and how long an
 * answer takes, by path (none: at once).
 */
const mockNet = {
  offline: false,
  saved: new Map<string, unknown>(),
  delay: new Map<string, number>(),
};
jest.mock("@/api/index", () => {
  const { ApiError } = jest.requireActual("@/api/errors");
  const get = async (p: string, opts: { query?: Q } = {}) => {
    calls.push({ path: p, query: opts.query ?? {} });
    const slow = mockNet.delay.get(p);
    if (slow) await new Promise((r) => setTimeout(r, slow));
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
    getAccountApi: () => mockAccountApi,
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

const APP = path.join(__dirname, "..", "app");

/**
 * One page alone, outside 1.2's sign-in wall: what it draws signed out, in the moment between a
 * sign-out and the landing taking over (the app itself shows only the landing signed out).
 */
async function outsideTheWall(initialUrl: string, page: string, Page: () => React.ReactNode) {
  const Plain = () => <Stack screenOptions={{ headerShown: false }} />;
  const tab = page.split("/").slice(0, 2).join("/");
  return renderRouter(
    { _layout: Plain, "(tabs)/_layout": Plain, [`${tab}/_layout`]: Plain, [page]: Page },
    { initialUrl },
  );
}

const REACT_ELEMENTS = new Set([
  Symbol.for("react.transitional.element"),
  Symbol.for("react.element"),
]);
/**
 * The drawn tree as text, for order checks. A React element kept in a host prop (the
 * refreshControl of Today's and Calendar's scrollers, mounted with every tab on iOS) points
 * back into React's own tree, so it is left out.
 */
function treeText(): string {
  return JSON.stringify(screen.toJSON(), (_key, value: unknown) =>
    value &&
    typeof value === "object" &&
    REACT_ELEMENTS.has((value as { $$typeof?: symbol }).$$typeof!)
      ? undefined
      : value,
  );
}

beforeEach(async () => {
  calls.length = 0;
  mockNet.offline = false;
  mockNet.saved.clear();
  mockNet.delay.clear();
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

describe("Item pages", () => {
  it("a parish: address, directions, OpenStreetMap credit; Make this my parish goes to the Parish tab", async () => {
    await renderRouter(APP, {
      initialUrl: "/parishes/blessed-trinity-catholic-church-jacksonville",
    });
    expect(
      await screen.findByLabelText(
        "Address: 10472 Beach Boulevard, Jacksonville, Florida 32246, United States",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Get directions to Blessed Trinity Catholic Church" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Map data © OpenStreetMap contributors" }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("togglebutton", { name: "Set as my parish" }));
    expect(useSettings.getState().myParish?.slug).toBe(
      "blessed-trinity-catholic-church-jacksonville",
    );
    // The Parish tab now shows it: the card, with the parish's name as its heading.
    expect(
      await screen.findByRole("header", { name: "Blessed Trinity Catholic Church" }),
    ).toBeTruthy();
    expect(screen.getByTestId("my-parish")).toBeTruthy();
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

  it("a withdrawn parish's page says why; my parish becomes the notice; a saved one can be removed", async () => {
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
    await fireEvent.press(screen.getByRole("button", { name: "Remove from saved content" }));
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
    // Set as my parish already says it is (1.2: a toggle button, on, named My Parish).
    expect(stands(screen.getByRole("togglebutton", { name: "My Parish" }))).toMatchObject({
      checked: true,
    });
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
    expect(choose.props.accessibilityHint).toBe("Goes to “Find a parish”.");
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
    // Choosing stays in front of the person (state A).
    expect(screen.getByRole("header", { name: "Choose your parish" })).toBeTruthy();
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
  const keep = (slug: string, title: string) =>
    act(async () => useSettings.getState().setMyParish(mine(slug, title)));
  // As it is drawn, reached by the screen reader or not (1.5 round 5: on Android the site is
  // covered until its first page is drawn).
  const webview = () => screen.getByTestId("parish-webview", { includeHiddenElements: true });
  /** The page guard's own message (it carries this web view's nonce) from the parish's site. */
  const fromGuard = (data: Record<string, unknown>, url = "https://www.holynamecathedral.org/") => {
    const guard = webview().props.injectedJavaScriptBeforeContentLoaded as string;
    const n = /"nonce":"([a-z0-9]+)"/.exec(guard)?.[1];
    return act(async () =>
      webview().props.onMessage({ nativeEvent: { url, data: JSON.stringify({ ...data, n }) } }),
    );
  };
  const wait = (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });
  const cantShow = () => screen.queryByText("This parish's website can't be shown in the app.");
  /** 1.5: a site that did not answer is not given up (W), never "can't show" (D). */
  const NOT_ANSWERING =
    "This parish's website isn't answering right now. The app will try again by itself.";
  // The quiet tries ask the site itself (src/parish/web/probe.ts): here it never answers.
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("A: no parish chosen: Choose your parish; Near me runs only when tapped; a refusal is graceful", async () => {
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(await screen.findByRole("header", { name: "Choose your parish" })).toBeTruthy();
    expect(screen.getByText("Your parish's page and website, right here.")).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Parishes near me" }));
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
    expect(await screen.findByText(/can't see your location/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Settings" })).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Search by name, city or postal code"),
      "blessed trinity",
    );
    await waitFor(() => expect(calls.some((c) => c.path === "/parishes")).toBe(true), {
      timeout: 2000,
    });
    expect(
      await screen.findByRole("link", { name: /^Blessed Trinity Catholic Church/ }),
    ).toBeTruthy();
  });

  it("A: when none is close by, how far Near me looked is said in the unit of the list under it", async () => {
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
    await renderRouter(APP, { initialUrl: "/parish" });
    await fireEvent.press(await screen.findByRole("button", { name: "Parishes near me" }));
    expect(
      await screen.findByText(
        "1 parish near you. None were close by, so the search widened to 150 mi.",
      ),
    ).toBeTruthy();
    expect(within(screen.getByTestId("near-results")).getByText(/125\smi away/)).toBeTruthy();
    // The search stands before what was found, never at the end of a list that grows.
    const ids = screen
      .getAllByTestId(/^(near-me|parish-search|near-results)$/)
      .map((e) => e.props.testID);
    expect(ids).toEqual(["near-me", "parish-search", "near-results"]);
    // A search takes the near ones' place; asking for them again clears it.
    const field = () => screen.getByLabelText("Search by name, city or postal code");
    await fireEvent.changeText(field(), "blessed trinity");
    await waitFor(() => expect(screen.queryByTestId("near-results")).toBeNull(), { timeout: 2000 });
    await fireEvent.press(screen.getByRole("button", { name: "Parishes near me" }));
    expect(field().props.value).toBe("");
    expect(await screen.findByTestId("near-results")).toBeTruthy();
    delete FIXTURES["/parishes/near"];
  });

  it("B: only the website under the slim bar: the name is the heading (its site said after it), the old toolbar its actions", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    const heading = await screen.findByRole("header", { name: "Holy Name Cathedral" });
    expect(heading.props.testID).toBe("parish-web-heading");
    expect(heading.props.accessibilityValue).toEqual({ text: "holynamecathedral.org" });
    // Not "Back": the bar's back arrow asks about the parish; these move within its site.
    expect(heading.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Stop loading",
      "Open in browser",
      "Change or remove parish",
    ]);
    // The 1.2 bar (stream A draws it): the back arrow on the tab's first page, which asks;
    // the name at the top centre; the site fills the rest.
    const bar = mockScreens.get("screen-parish")!;
    expect(bar).toMatchObject({
      header: "stack",
      backShown: true,
      title: "Holy Name Cathedral",
      titleHidden: true,
      scroll: "fill",
    });
    expect(typeof bar.onBack).toBe("function");
    // Nothing else around the site: no card, no host line, no toolbar.
    for (const id of ["my-parish", "my-parish-title", "parish-host-line", "parish-toolbar"]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    const w = webview();
    expect(w.props.source).toEqual({ uri: "https://www.holynamecathedral.org/" });
    // No label of its own: the screen reader enters the site's own headings and links.
    expect(w.props.accessibilityLabel).toBeUndefined();
    expect(w.props).toMatchObject({
      originWhitelist: ["*"],
      setSupportMultipleWindows: false,
      javaScriptCanOpenWindowsAutomatically: false,
      allowFileAccess: false,
      mixedContentMode: "never",
      geolocationEnabled: false,
      sharedCookiesEnabled: false,
      thirdPartyCookiesEnabled: false,
      // An array, the native prop's type: Android's props parser crashed on the string.
      dataDetectorTypes: ["none"],
      // iOS: the site's own back and forward swipes, and pull to reload (the toolbar is gone).
      allowsBackForwardNavigationGestures: true,
      pullToRefreshEnabled: true,
    });
    expect(w.props.injectedJavaScriptBeforeContentLoaded).toContain("__vfGuard");
    // iOS pulls with the web view's own: no holder of the app's around the site.
    expect(screen.queryByTestId("parish-web-pull")).toBeNull();
    // The heading is read first, then the site.
    const order = treeText();
    expect(order.indexOf("parish-web-heading")).toBeLessThan(order.indexOf("parish-webview"));
  });

  it("B: the site's pages load in place; another site, a giving page and mail open outside only when tapped", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    const decide = (url: string, extra: Record<string, unknown> = {}) =>
      webview().props.onShouldStartLoadWithRequest({
        url,
        isTopFrame: true,
        navigationType: "other",
        ...extra,
      }) as boolean;
    expect(decide("https://www.holynamecathedral.org/mass-times")).toBe(true);
    expect(decide("https://media.holynamecathedral.org/bulletin.pdf")).toBe(true);
    // Before the first page has loaded, an untapped load elsewhere is the site's own redirect
    // (to its diocese's page, say): the site it lands on is taken in.
    expect(decide("https://dioceseofchicago.example/holy-name")).toBe(true);
    await act(async () =>
      webview().props.onLoadEnd({
        nativeEvent: { url: "https://dioceseofchicago.example/holy-name", title: "Holy Name" },
      }),
    );
    // After it: nobody tapped, nothing opens by itself, and nothing loads in the app.
    expect(decide("https://ads.example/")).toBe(false);
    expect(open).not.toHaveBeenCalled();
    // Tapped: outside the app.
    expect(decide("https://www.holynamecathedral.org/give", { navigationType: "click" })).toBe(
      false,
    );
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith("https://www.holynamecathedral.org/give"),
    );
    open.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(decide("mailto:office@holynamecathedral.org", { navigationType: "click" })).toBe(false);
    await waitFor(() => expect(open).toHaveBeenCalledWith("mailto:office@holynamecathedral.org"));
    // A frame inside the page (a livestream) loads in place.
    expect(decide("https://www.youtube.com/embed/live", { isTopFrame: false })).toBe(true);
    open.mockRestore();
  });

  it("B → W: a first page that fails is tried once more; failing again says the site is not answering, with Open website and Try again", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    const preventDefault = jest.fn();
    const fail = {
      url: "https://www.holynamecathedral.org/",
      code: -1004,
      domain: "NSURLErrorDomain",
    };
    await act(async () => webview().props.onError({ preventDefault, nativeEvent: fail }));
    // Never the library's own English error page.
    expect(preventDefault).toHaveBeenCalled();
    expect(screen.queryByText(/can't be shown/)).toBeNull();
    expect(webview()).toBeTruthy();
    // A load replaced by another (-999) is no failure at all.
    await act(async () =>
      webview().props.onError({ nativeEvent: { ...fail, code: -999 }, preventDefault }),
    );
    expect(screen.queryByText(/can't be shown/)).toBeNull();
    await act(async () => webview().props.onError({ nativeEvent: fail, preventDefault }));
    expect(await screen.findByText(NOT_ANSWERING)).toBeTruthy();
    expect(cantShow()).toBeNull();
    expect(screen.getByRole("button", { name: "Open website" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("parish-webview")).toBeTruthy();
  });

  it("B: Android reports a failed first page's end before its error: no 'loaded', and it is tried again", async () => {
    const said = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    const url = "https://www.holynamecathedral.org/";
    await act(async () => {
      webview().props.onLoadEnd({ nativeEvent: { url, title: "Webpage not available" } });
      webview().props.onError({
        nativeEvent: { url, code: -2, description: "net::ERR_NAME_NOT_RESOLVED" },
      });
      jest.advanceTimersByTime(500);
    });
    expect(said.mock.calls.map(([text]) => text)).not.toContain("Webpage not available loaded");
    expect(screen.queryByText(/can't be shown/)).toBeNull();
    // Still the first page: a second failure is "not answering" (and never "can't show").
    await act(async () =>
      webview().props.onError({ nativeEvent: { url, code: -2, description: "again" } }),
    );
    expect(await screen.findByText(NOT_ANSWERING)).toBeTruthy();
    expect(cantShow()).toBeNull();
    said.mockRestore();
  });

  it("B: once the first page is on screen, a refused load, an error or a 5xx keeps the site; nothing widens", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    // On screen (its page drawn, the guard says), not yet ended.
    await fromGuard({ shown: 1 });
    const decide = (url: string) =>
      webview().props.onShouldStartLoadWithRequest({
        url,
        isTopFrame: true,
        navigationType: "other",
      }) as boolean;
    // An ad's redirect nobody tapped: refused, and the site it went to is not taken in.
    expect(decide("https://ads.example/track")).toBe(false);
    expect(decide("https://ads.example/track")).toBe(false);
    expect(decide("about:blank")).toBe(false);
    await act(async () =>
      webview().props.onError({ nativeEvent: { url: "https://x/", code: -1009 } }),
    );
    await act(async () =>
      webview().props.onHttpError({ nativeEvent: { url: "https://x/", statusCode: 503 } }),
    );
    expect(screen.queryByText(/can't be shown/)).toBeNull();
    expect(webview()).toBeTruthy();
  });

  it("B: only the guard's own messages from the parish's site are heard (not a frame's)", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    const guard = webview().props.injectedJavaScriptBeforeContentLoaded as string;
    const nonce = /"nonce":"([a-z0-9]+)"/.exec(guard)?.[1];
    expect(nonce).toHaveLength(24);
    const message = (url: string, data: Record<string, unknown>) =>
      act(async () =>
        webview().props.onMessage({ nativeEvent: { url, data: JSON.stringify(data) } }),
      );
    // An ad frame fakes a tap and an "open outside": nothing opens (Android sends its origin).
    await message("https://ads.example", { gesture: 1, n: nonce });
    await message("https://ads.example", {
      open: "https://evil.example/",
      outside: true,
      n: nonce,
    });
    // The parish's own page without the nonce (a frame of the site cannot know it either).
    await message("https://www.holynamecathedral.org/", { gesture: 1 });
    await message("https://www.holynamecathedral.org/", {
      open: "https://evil.example/",
      outside: true,
    });
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(open).not.toHaveBeenCalled();
    // The guard's own: a tap, then a form that leaves the site opens outside.
    await message("https://www.holynamecathedral.org/mass", { gesture: 1, n: nonce });
    await message("https://www.holynamecathedral.org/mass", {
      open: "https://diocese.example/form?x=1",
      outside: true,
      n: nonce,
    });
    await waitFor(() => expect(open).toHaveBeenCalledWith("https://diocese.example/form?x=1"));
    open.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    // Never a script address, even from the guard right after a tap.
    await message("https://www.holynamecathedral.org/mass", { gesture: 1, n: nonce });
    await message("https://www.holynamecathedral.org/mass", {
      open: "javascript:alert(1)",
      outside: true,
      n: nonce,
    });
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("B: a file the page starts by itself opens nothing; one from a tapped link (or its redirect) opens outside", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    await act(async () =>
      webview().props.onLoadEnd({
        nativeEvent: { url: "https://www.holynamecathedral.org/", title: "Holy Name" },
      }),
    );
    const load = (url: string, navigationType = "other") =>
      webview().props.onShouldStartLoadWithRequest({ url, isTopFrame: true, navigationType });
    const file = (downloadUrl: string) =>
      act(async () => webview().props.onFileDownload({ nativeEvent: { downloadUrl } }));
    // A tapped page, which the server redirects and answers with a file.
    expect(load("https://www.holynamecathedral.org/bulletin?week=2", "click")).toBe(true);
    expect(load("https://files.holynamecathedral.org/b/week-2")).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await file("https://files.holynamecathedral.org/b/week-2");
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith("https://files.holynamecathedral.org/b/week-2"),
    );
    open.mockClear();
    // That page ended; later the page sends itself to a file nobody asked for.
    await act(async () => {
      webview().props.onLoadEnd({
        nativeEvent: { url: "https://www.holynamecathedral.org/events", title: "Events" },
      });
      jest.advanceTimersByTime(3000);
    });
    expect(load("https://www.holynamecathedral.org/events.ics")).toBe(false);
    await file("https://www.holynamecathedral.org/calendar/feed?format=ics");
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("B: Android's Back steps back through the site while it has a page to go back to", async () => {
    const { BackHandler, Platform } = jest.requireActual(
      "react-native",
    ) as typeof import("react-native");
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const added = jest.spyOn(BackHandler, "addEventListener");
    try {
      await keep("holy-name-cathedral", "Holy Name Cathedral");
      await renderRouter(APP, { initialUrl: "/parish" });
      // 1.5 round 5: on Android the site is covered (out of sight and reach) until its first page
      // is drawn, the guard's word: no error page of the browser's is ever seen or reached.
      await screen.findByTestId("parish-webview", { includeHiddenElements: true });
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      await fromGuard({ shown: 1 });
      await screen.findByTestId("parish-webview");
      // Nothing to go back to yet: the site adds no Back of its own.
      const before = added.mock.calls.length;
      await act(async () => undefined);
      expect(added.mock.calls.length).toBe(before);
      await act(async () =>
        webview().props.onNavigationStateChange({
          url: "https://www.holynamecathedral.org/mass",
          canGoBack: true,
          canGoForward: false,
          loading: false,
        }),
      );
      expect(added.mock.calls.length).toBe(before + 1);
      expect(added.mock.calls.at(-1)![0]).toBe("hardwareBackPress");
      const handler = added.mock.calls.at(-1)![1] as () => boolean;
      expect(handler()).toBe(true);
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      added.mockRestore();
    }
  });

  it("B on Android: pulled down to reload only at the site's very top (its guard says when); the circle turns until it has loaded", async () => {
    const { Platform } = jest.requireActual("react-native") as typeof import("react-native");
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    try {
      await keep("holy-name-cathedral", "Holy Name Cathedral");
      await renderRouter(APP, { initialUrl: "/parish" });
      // 1.5 round 5: on Android the site is covered (out of sight and reach) until its first page
      // is drawn, the guard's word: no error page of the browser's is ever seen or reached.
      await screen.findByTestId("parish-webview", { includeHiddenElements: true });
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      await fromGuard({ shown: 1 });
      await screen.findByTestId("parish-webview");
      const holder = () => screen.getByTestId("parish-web-pull");
      const pull = () =>
        holder().props.refreshControl.props as {
          enabled: boolean;
          refreshing: boolean;
          onRefresh: () => void;
        };
      // A holder that never scrolls holds the whole site (the site scrolls itself): no toolbar.
      expect(holder().props.scrollEnabled).toBe(false);
      expect(holder().props.contentContainerStyle).toEqual({ flex: 1 });
      expect(within(holder()).getByTestId("parish-webview")).toBeTruthy();
      expect(screen.queryByTestId("parish-toolbar")).toBeNull();
      // Not until the page's own guard says the site is at its very top.
      expect(pull().enabled).toBe(false);
      await fromGuard({ top: 1 });
      expect(pull().enabled).toBe(true);
      // Scrolled away: a drag down scrolls the site back up, never a reload.
      await fromGuard({ top: 0 });
      expect(pull().enabled).toBe(false);
      // A frame of another site cannot turn it on.
      await fromGuard({ top: 1 }, "https://ads.example/");
      expect(pull().enabled).toBe(false);
      await fromGuard({ top: 1 });
      const reload = webview().props.handle.reload as jest.Mock;
      await act(async () => pull().onRefresh());
      expect(reload).toHaveBeenCalledTimes(1);
      expect(pull().refreshing).toBe(true);
      const url = "https://www.holynamecathedral.org/";
      await act(async () => webview().props.onLoadStart({ nativeEvent: { url } }));
      expect(pull().refreshing).toBe(true);
      await act(async () =>
        webview().props.onLoadEnd({ nativeEvent: { url, title: "Holy Name Cathedral" } }),
      );
      expect(pull().refreshing).toBe(false);
      // The new page is pulled once its own guard says it is at its top.
      expect(pull().enabled).toBe(false);
      await fromGuard({ top: 1 });
      expect(pull().enabled).toBe(true);
      // A reload that never ends stops turning after ten seconds (the site stays usable).
      await act(async () => pull().onRefresh());
      expect(pull().refreshing).toBe(true);
      await wait(10_000);
      expect(pull().refreshing).toBe(false);
      expect(reload).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });

  it("B: a slow first page is never cut off: no progress needed; its page drawn or its load end settles it", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    // Holy Name Cathedral (Sucuri): about 5 s to the first byte and 10 s for the page; a cold
    // web view reported little progress for longer than 20 s.
    await act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: 0.1 } }));
    await wait(20_000);
    expect(cantShow()).toBeNull();
    await act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: 0.2 } }));
    await wait(25_000);
    expect(cantShow()).toBeNull();
    // Its page is drawn (the guard says so once the document is read): it stays, however long
    // its pictures and its livestream take.
    await fromGuard({ shown: 1 });
    await wait(300_000);
    expect(cantShow()).toBeNull();
    expect(webview()).toBeTruthy();
    // The same with the web view's own load end and no word from the guard.
    await act(async () => useSettings.getState().setMyParish(null));
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await screen.findByTestId("parish-webview");
    await wait(50_000);
    await act(async () =>
      webview().props.onLoadEnd({
        nativeEvent: { url: "https://www.holynamecathedral.org/", title: "Holy Name Cathedral" },
      }),
    );
    await wait(300_000);
    expect(cantShow()).toBeNull();
  });

  it("B: only a site that sends nothing at all in a minute on screen is W (not answering), never D", async () => {
    expect(FIRST_LOAD_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    await act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: 0.9 } }));
    await wait(FIRST_LOAD_TIMEOUT_MS - 1000);
    expect(screen.queryByText(NOT_ANSWERING)).toBeNull();
    await wait(1000);
    expect(await screen.findByText(NOT_ANSWERING)).toBeTruthy();
    expect(cantShow()).toBeNull();
  });

  it("B: loaded is the web view's load end: the progress bar goes and Reload is offered, though Android's finish still says loading", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    const bar = () => screen.queryByTestId("parish-web-progress", { includeHiddenElements: true });
    const tools = () =>
      (
        screen.getByTestId("parish-web-heading").props.accessibilityActions as { label: string }[]
      ).map((a) => a.label);
    expect(bar()).toBeTruthy();
    // Android: the finish event carries `loading: true` while its progress is under 100, and
    // its navigation state follows the load end (the French tablet's bar never went away).
    const end = {
      url: "https://www.stpaultheapostle.org/",
      title: "St. Paul the Apostle",
      loading: true,
      canGoBack: false,
      canGoForward: false,
    };
    await act(async () => {
      webview().props.onLoadEnd({ nativeEvent: end });
      webview().props.onNavigationStateChange(end);
    });
    expect(bar()).toBeNull();
    expect(tools()).toEqual(["Reload", "Open in browser", "Change or remove parish"]);
    // A page the person opens next shows its progress again, until its own end.
    const next = { ...end, url: "https://www.stpaultheapostle.org/mass-times", canGoBack: true };
    await act(async () => webview().props.onNavigationStateChange(next));
    expect(bar()).toBeTruthy();
    expect(tools()).toContain("Stop loading");
    expect(tools()).toContain("Previous page");
    await act(async () => webview().props.onLoadProgress({ nativeEvent: { progress: 1 } }));
    expect(bar()).toBeNull();
  });

  it("B: the site starts only once the My Parish tab is shown; its minute runs only while the tab is shown", async () => {
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/" });
    await screen.findByRole("tab", { name: "My Parish" });
    // iOS keeps every tab mounted from launch: the parish's site is not loaded behind Explore.
    expect(screen.queryByTestId("parish-webview", { includeHiddenElements: true })).toBeNull();
    await wait(120_000);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    expect(await screen.findByTestId("parish-webview")).toBeTruthy();
    await wait(40_000);
    // Away from the tab (or the app), the first load waits as long as it takes.
    await fireEvent.press(screen.getByRole("tab", { name: "Explore" }));
    await wait(300_000);
    await fireEvent.press(screen.getByRole("tab", { name: "My Parish" }));
    expect(cantShow()).toBeNull();
    expect(webview()).toBeTruthy();
    // Shown again: a minute more with nothing at all from the site is "not answering".
    await wait(FIRST_LOAD_TIMEOUT_MS);
    expect(await screen.findByText(NOT_ANSWERING)).toBeTruthy();
    expect(cantShow()).toBeNull();
  });

  it("B at the largest text: the site fills the screen under the bar, with no scroller around it; the name is said whole", async () => {
    // The tests' window is 750 x 1334 at 2x text (React Native's own test device).
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    type Node = { type?: unknown; props?: { testID?: string }; children?: unknown[] };
    const within_ = (n: Node, id: string): boolean =>
      n.props?.testID === id ||
      (n.children ?? []).some((c) => typeof c === "object" && c !== null && within_(c as Node, id));
    const scroller = (n: Node): Node | null => {
      if (n.type === "RCTScrollView") return n;
      for (const c of n.children ?? []) {
        const hit = typeof c === "object" && c ? scroller(c as Node) : null;
        if (hit) return hit;
      }
      return null;
    };
    // The site scrolls itself: no scroller of the page's around it to cut it off.
    const page = scroller(screen.getByTestId("screen-parish") as unknown as Node);
    expect(page !== null && within_(page, "parish-webview-box")).toBe(false);
    expect(screen.getByTestId("parish-webview-box").props.style).toMatchObject({ flex: 1 });
    // The bar draws the name whole, top and centre (two lines if it must); the heading says it.
    const heading = screen.getByTestId("parish-web-heading");
    expect(heading.props.accessibilityLabel).toBe("Holy Name Cathedral");
    expect(heading.props.accessibilityRole).toBe("header");
  });

  it("the site ends above the tab bar: iOS keeps the tab's safe area under it; Android's bar is below", () => {
    expect(platformBottom("ios", 83)).toBe(83);
    expect(platformBottom("android", 24)).toBe(0);
  });

  it("C: no website listed: the card, the sentence and Change parish", async () => {
    await keep("saint-no-site", "Saint No Site");
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(await screen.findByText("No website is listed for this parish yet.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Saint No Site" })).toBeTruthy();
    expect(screen.queryByTestId("parish-webview")).toBeNull();
    // No website, no bar's question: the card's own Choose another parish and Remove.
    expect(mockScreens.get("screen-parish")?.header ?? "tab").toBe("tab");
    expect(screen.getByRole("button", { name: "Choose another parish" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove as my parish" })).toBeTruthy();
  });

  it("C without the field (a server from before websites): the card alone, no sentence", async () => {
    await keep("blessed-trinity-catholic-church-jacksonville", "Blessed Trinity Catholic Church");
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByLabelText(
        "Address: 10472 Beach Boulevard, Jacksonville, Florida 32246, United States",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/No website is listed/)).toBeNull();
    expect(screen.queryByText(/can't be shown/)).toBeNull();
    expect(screen.queryByTestId("parish-webview")).toBeNull();
  });

  it("D: an http-only site is never shown in the app: Open website", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await keep("saint-http-parish", "Saint Http Parish");
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByText("This parish's website can't be shown in the app."),
    ).toBeTruthy();
    expect(screen.queryByTestId("parish-webview")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Open website" }));
    await waitFor(() => expect(open).toHaveBeenCalledWith("http://sainthttp.org/"));
    open.mockRestore();
  });

  it("D′: a Facebook page as the website opens in the browser, never in the app", async () => {
    await keep("saint-facebook-parish", "Saint Facebook Parish");
    await renderRouter(APP, { initialUrl: "/parish" });
    expect(
      await screen.findByText(
        "This parish's website is on facebook.com, which opens in your browser.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByTestId("parish-webview")).toBeNull();
  });

  it("E: the phone's word that it is offline never stops the site; tried with no connection, the card and the offline notice with Try again", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Network = require("expo-network") as { getNetworkStateAsync: jest.Mock };
    Network.getNetworkStateAsync.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    try {
      await keep("holy-name-cathedral", "Holy Name Cathedral");
      await renderRouter(APP, { initialUrl: "/parish" });
      // 1.5: the site is tried all the same (some networks make the phone say so wrongly).
      expect(await screen.findByTestId("parish-webview")).toBeTruthy();
      const fail = { url: "https://www.holynamecathedral.org/", code: -1009 };
      for (let i = 0; i < 2; i++) {
        await act(async () =>
          webview().props.onError({ nativeEvent: { ...fail, domain: "NSURLErrorDomain" } }),
        );
      }
      expect(
        await screen.findByText("You're offline. Connect to the internet and try again."),
      ).toBeTruthy();
      expect(screen.getByRole("header", { name: "Holy Name Cathedral" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
      expect(screen.queryByTestId("parish-webview")).toBeNull();
    } finally {
      Network.getNetworkStateAsync.mockResolvedValue({
        isConnected: true,
        isInternetReachable: true,
      });
    }
  });

  it("the back arrow asks 'Do you want to change or remove this as your parish?': Cancel keeps the site, Confirm opens its card", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    // The screen reader hears what Back does before it is pressed (F48).
    expect(mockScreens.get("screen-parish")!.backHint).toBe(
      "Asks whether to change or remove this as your parish.",
    );
    await act(async () => (mockScreens.get("screen-parish")!.onBack as () => void)());
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons, options] = alert.mock.calls[0]!;
    expect(title).toBe("Do you want to change or remove this as your parish?");
    expect(body).toBeUndefined();
    expect((buttons as AlertButton[]).map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Confirm", undefined],
    ]);
    expect(options).toMatchObject({ cancelable: true });
    // Cancel: the site stays as it was.
    const cancel = () =>
      act(async () => (alert.mock.lastCall![2] as AlertButton[])[0]!.onPress?.());
    await cancel();
    expect(screen.getByTestId("parish-webview")).toBeTruthy();
    expect(screen.queryByTestId("screen-parish-manage")).toBeNull();
    // The same question from the heading's actions, and from VoiceOver's escape on the site
    // while it has no page to go back to.
    await act(async () =>
      fireEvent(screen.getByTestId("parish-web-heading"), "accessibilityAction", {
        nativeEvent: { actionName: "manage" },
      }),
    );
    expect(alert).toHaveBeenCalledTimes(2);
    await cancel();
    await act(async () =>
      fireEvent(screen.getByTestId("parish-webview-box"), "accessibilityEscape"),
    );
    expect(alert).toHaveBeenCalledTimes(3);
    // With a page to go back to, VoiceOver's escape goes back in the site instead.
    await act(async () =>
      webview().props.onNavigationStateChange({
        url: "https://www.holynamecathedral.org/mass",
        canGoBack: true,
        canGoForward: false,
        loading: false,
      }),
    );
    await act(async () =>
      fireEvent(screen.getByTestId("parish-webview-box"), "accessibilityEscape"),
    );
    expect(alert).toHaveBeenCalledTimes(3);
    // Confirm: the parish as the website's parish card, over the site.
    await act(async () => (alert.mock.calls[0]![2] as AlertButton[])[1]!.onPress?.());
    const card = await screen.findByTestId("screen-parish-manage");
    expect(mockScreens.get("screen-parish-manage")).toMatchObject({ header: "stack" });
    const name = within(card).getByRole("header", { name: "Holy Name Cathedral" });
    expect(name.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      "Parish page",
      "Get directions",
      "Choose another parish",
      "Remove as my parish",
      "Open website in browser",
    ]);
    expect(within(card).getByText("My Parish")).toBeTruthy();
    expect(within(card).getByTestId("my-parish-kind")).toHaveTextContent("Parish");
    expect(
      within(card).getByLabelText(
        "Address: 10472 Beach Boulevard, Jacksonville, Florida 32246, United States",
      ),
    ).toBeTruthy();
    for (const label of [
      "Get directions",
      "Parish page",
      "Choose another parish",
      "Remove as my parish",
      "Open website in browser",
    ]) {
      expect(within(card).getByRole("button", { name: label })).toBeTruthy();
    }
    const ids = [
      "my-parish-title",
      "my-parish-address",
      "card-directions",
      "card-page",
      "card-choose",
      "card-remove",
      "card-website",
    ];
    const text = treeText();
    expect([...ids].sort((a, b) => text.indexOf(`"${a}"`) - text.indexOf(`"${b}"`))).toEqual(ids);
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await fireEvent.press(within(card).getByRole("button", { name: "Open website in browser" }));
    expect(open).toHaveBeenCalledWith("https://www.holynamecathedral.org/");
    open.mockRestore();
    alert.mockRestore();
  });

  it("the drawn back arrow at the top left (stream A's bar) is the one that asks; it never leaves the site", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    const r = await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    // On the tab's first page the arrow is drawn all the same (backShown), the name beside it
    // (drawn only: the screen reader hears the name from the site's heading).
    const bar = within(screen.getByTestId("app-bar"));
    expect(bar.getByTestId("app-bar-title", { includeHiddenElements: true })).toHaveTextContent(
      "Holy Name Cathedral",
    );
    await fireEvent.press(bar.getByRole("button", { name: "Back" }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![0]).toBe("Do you want to change or remove this as your parish?");
    await act(async () => (alert.mock.calls[0]![2] as AlertButton[])[0]!.onPress?.());
    expect(r.getPathname()).toBe("/parish");
    expect(screen.getByTestId("parish-webview")).toBeTruthy();
    alert.mockRestore();
  });

  it("the card's Choose another parish: the chooser, with Keep my parish back to the site", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    await act(async () => (mockScreens.get("screen-parish")!.onBack as () => void)());
    await act(async () => (alert.mock.calls[0]![2] as AlertButton[])[1]!.onPress?.());
    await fireEvent.press(await screen.findByRole("button", { name: "Choose another parish" }));
    expect(await screen.findByRole("header", { name: "Choose your parish" })).toBeTruthy();
    expect(screen.queryByTestId("screen-parish-manage")).toBeNull();
    expect(screen.getByRole("button", { name: "Parishes near me" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Keep my parish" }));
    expect(await screen.findByTestId("parish-webview")).toBeTruthy();
    expect(useSettings.getState().myParish?.slug).toBe("holy-name-cathedral");
    alert.mockRestore();
  });

  it("the card's Remove as my parish: no parish, the chooser, then '… is no longer your parish.' is said", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => undefined);
    await keep("holy-name-cathedral", "Holy Name Cathedral");
    await renderRouter(APP, { initialUrl: "/parish" });
    await screen.findByTestId("parish-webview");
    await act(async () => (mockScreens.get("screen-parish")!.onBack as () => void)());
    await act(async () => (alert.mock.calls[0]![2] as AlertButton[])[1]!.onPress?.());
    await fireEvent.press(await screen.findByRole("button", { name: "Remove as my parish" }));
    expect(await screen.findByRole("header", { name: "Choose your parish" })).toBeTruthy();
    expect(useSettings.getState().myParish).toBeNull();
    expect(screen.queryByTestId("screen-parish-manage")).toBeNull();
    expect(screen.queryByRole("button", { name: "Keep my parish" })).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(said.mock.calls.map((c) => c[0])).toContain(
      "Holy Name Cathedral is no longer your parish.",
    );
    said.mockRestore();
    alert.mockRestore();
  });

  it("Make this my parish: the Parish tab focuses the parish's name, then says it is now yours", async () => {
    const log: string[] = [];
    const focus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation((node) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (id) log.push(`focus:${id}`);
      });
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation((text) => void log.push(`said:${text}`));
    await renderRouter(APP, { initialUrl: "/parishes/holy-name-cathedral" });
    await fireEvent.press(await screen.findByRole("togglebutton", { name: "Set as my parish" }));
    expect(await screen.findByRole("header", { name: "Holy Name Cathedral" })).toBeTruthy();
    // 1.5 round 6: its first page there (the page is named once it is).
    await fromGuard({ shown: 1 });
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    const at = (entry: string) => log.indexOf(entry);
    // A parish with a website: the website's heading (the bar says the name at the top).
    expect(at("focus:parish-web-heading")).toBeGreaterThanOrEqual(0);
    expect(at("said:Holy Name Cathedral is now your parish.")).toBeGreaterThan(
      at("focus:parish-web-heading"),
    );
    focus.mockRestore();
    said.mockRestore();
  });

  // 1.5 round 4 (Pixel F8): iOS is named as any page is, HEADING_FOCUS_MS after it comes.
  it("Make this my parish on iOS: the parish's name is focused as any page's is (450 ms), not sooner", async () => {
    const log: string[] = [];
    const focus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation((node) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (id) log.push(`focus:${id}`);
      });
    try {
      await renderRouter(APP, { initialUrl: "/parishes/holy-name-cathedral" });
      await act(async () => {
        jest.advanceTimersByTime(900);
      });
      await fireEvent.press(await screen.findByRole("togglebutton", { name: "Set as my parish" }));
      const before = log.length;
      // 1.5 round 6: its first page there at once (the page is named once it is).
      await fromGuard({ shown: 1 });
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(log.slice(before)).toEqual([]);
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(log.slice(before)).toEqual(["focus:parish-web-heading"]);
      // The same page, come back to (not a new one made for it).
      expect(
        screen.getAllByTestId("parish-web-heading", { includeHiddenElements: true }),
      ).toHaveLength(1);
    } finally {
      focus.mockRestore();
    }
  });

  // 1.5 round 4 (Pixel F8, par-02): TalkBack lost the box it stood on, put itself on the web view
  // that had just come and said "Webview" before the name took it. The site is out of its reach
  // until the name has the screen reader; and out of its reach, TalkBack took the header's Back
  // about 300 ms after the box had gone (device check of 763473d4), so the name comes sooner.
  it("Make this my parish on Android: nothing of the site can be stood on until the parish's name has the screen reader", async () => {
    const { Platform } = jest.requireActual("react-native") as typeof import("react-native");
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const log: string[] = [];
    const focus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation((node) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (id) log.push(`focus:${id}`);
      });
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation((text) => void log.push(`said:${text}`));
    try {
      await renderRouter(APP, { initialUrl: "/parishes/holy-name-cathedral" });
      await fireEvent.press(await screen.findByRole("togglebutton", { name: "Set as my parish" }));
      await screen.findByTestId("parish-webview", { includeHiddenElements: true });
      const box = () => screen.getByTestId("parish-webview-box", { includeHiddenElements: true });
      expect(box().props.importantForAccessibility).toBe("no-hide-descendants");
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      const before = log.length;
      // 1.5 round 6: its first page there at once (the page is named once it is); still out of
      // TalkBack's reach until the name.
      await fromGuard({ shown: 1 });
      expect(screen.queryByTestId("parish-webview")).toBeNull();
      // The name before TalkBack takes anything itself: NAMED_AT_ONCE_MS (150 ms), not 450 ms.
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      expect(log.slice(before)).toEqual(["focus:parish-web-heading"]);
      // What was done, as long after the name as on iOS (450 ms in all, not 750 ms): before what
      // a page that loads at once would say of itself.
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(log.slice(before)).toEqual([
        "focus:parish-web-heading",
        "said:Holy Name Cathedral is now your parish.",
      ]);
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      // The name first; then the site is in reach, and what was done is said.
      expect(log.slice(before)[0]).toBe("focus:parish-web-heading");
      expect(log.slice(before).filter((e) => e.startsWith("focus:"))).toEqual([
        "focus:parish-web-heading",
      ]);
      expect(box().props.importantForAccessibility).toBeUndefined();
      // 1.5 round 5: and drawn (on Android it is covered until its first page is).
      await fromGuard({ shown: 1 });
      expect(screen.getByTestId("parish-webview")).toBeTruthy();
      expect(log.slice(before)).toContain("said:Holy Name Cathedral is now your parish.");
    } finally {
      focus.mockRestore();
      said.mockRestore();
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });

  // Round 3 (verify r4-polish r2): the at-once naming is for the page that came with the press. Left
  // and come back to (by its tab: TalkBack stays on the tab meanwhile), it is named as any page is.
  it("Make this my parish on Android, then the tab left and come back to: named as any page is (450 ms), not at once again", async () => {
    const { Platform } = jest.requireActual("react-native") as typeof import("react-native");
    const os = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const log: string[] = [];
    const focus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation((node) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (id) log.push(`focus:${id}`);
      });
    try {
      await renderRouter(APP, { initialUrl: "/parishes/holy-name-cathedral" });
      await fireEvent.press(await screen.findByRole("togglebutton", { name: "Set as my parish" }));
      await screen.findByTestId("parish-webview", { includeHiddenElements: true });
      // 1.5 round 6: its first page there at once (the page is named once it is).
      await fromGuard({ shown: 1 });
      await act(async () => {
        jest.advanceTimersByTime(900);
      });
      expect(log.filter((e) => e === "focus:parish-web-heading")).toHaveLength(1);
      await fireEvent.press(screen.getByTestId("tab-my-content"));
      await act(async () => {
        jest.advanceTimersByTime(900);
      });
      const before = log.length;
      await fireEvent.press(screen.getByTestId("tab-parish"));
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(log.slice(before)).toEqual([]);
      await act(async () => {
        jest.advanceTimersByTime(150);
      });
      expect(log.slice(before)).toEqual(["focus:parish-web-heading"]);
    } finally {
      focus.mockRestore();
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    }
  });

  // 1.5 round 4, round 2 (verify r4-polish r1: item 4, new problems 1 and 2). Set as my parish on a
  // card of the directory or a search, whose parish's details this phone never had: while they
  // came, the tab stood with a stand-in heading, which the at-once naming put the reader on; the
  // site's own heading took its place a moment later, and the name was lost (Holy Name Cathedral)
  // or said twice (Cathedral of Saint Joseph). And a parish with no website was never named at
  // once: the screen that stood while its details came had spent the press.
  describe("Set as my parish while its parish's details come", () => {
    const { Platform } = jest.requireActual("react-native") as typeof import("react-native");
    /** The host the site's heading says after the name (the address's, without www). */
    const HOST = "holynamecathedral.org";
    const directory = FIXTURES["/parishes"]!;
    const undo: (() => void)[] = [];
    let os: string;
    beforeEach(() => {
      os = Platform.OS;
    });
    afterEach(() => {
      for (const one of undo.splice(0)) one();
      FIXTURES["/parishes"] = directory;
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    });
    const on = (system: "ios" | "android") =>
      Object.defineProperty(Platform, "OS", { value: system, configurable: true });
    /**
     * From the press on, every 25 ms for 4 s: each move of the screen reader (the site's heading
     * says its host after the name; the stand-in has none) and each sentence, with when it came.
     */
    const pressAndListen = async (
      box: Parameters<typeof fireEvent.press>[0],
      onFocus?: () => void,
      every?: (ms: number) => void,
    ) => {
      const log: string[] = [];
      let from = 0;
      const when = () => Date.now() - from;
      const focus = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation((node) => {
          const props = (node as unknown as { props?: Record<string, unknown> })?.props ?? {};
          const host = (props.accessibilityValue as { text?: string } | undefined)?.text;
          log.push(`${when()} focus:${String(props.testID)}${host ? ` (${host})` : ""}`);
          onFocus?.();
        });
      const ios = jest
        .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
        .mockImplementation((text) => void log.push(`${when()} said:${text}`));
      const android = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation((text) => void log.push(`${when()} said:${text}`));
      undo.push(() => {
        focus.mockRestore();
        ios.mockRestore();
        android.mockRestore();
      });
      from = Date.now();
      await fireEvent.press(box);
      let drawn = false;
      for (let t = 0; t < 4000; t += 25) {
        await act(async () => {
          jest.advanceTimersByTime(25);
        });
        every?.(when());
        // 1.5 round 6: a site that answers at once, its first page there as its web view comes
        // (the page is named once it is: Screen `settling`).
        if (!drawn && screen.queryByTestId("parish-webview", { includeHiddenElements: true })) {
          drawn = true;
          await fromGuard({ shown: 1 });
        }
      }
      return log;
    };
    /** Set as my parish on the parish's card in Explore › Parishes, its details `ms` away. */
    const onCard = async (
      slug: string,
      title: string,
      ms: number,
      onFocus?: () => void,
      every?: (ms: number) => void,
    ) => {
      FIXTURES["/parishes"] = () => ({
        items: [
          {
            ...PARISH_ROW,
            id: `p-${slug}`,
            slug,
            title,
            url: `https://etviafidei.com/parishes/${slug}`,
          },
        ],
        page: page(1, 1),
      });
      mockNet.delay.set(`/items/parish/${slug}`, ms);
      await renderRouter(APP, { initialUrl: "/parishes" });
      const box = await screen.findByTestId(`pin-parish-${slug}`);
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      return pressAndListen(box, onFocus, every);
    };
    const moves = (log: string[]) => log.filter((e) => e.includes(" focus:"));
    const at = (entry: string | undefined) => Number(entry?.split(" ")[0]);
    /** One move, on `target`, in [from, to] ms after the press; what was done said once, after it. */
    const namedOnce = (log: string[], target: string, from: number, to: number, said: string) => {
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual([target]);
      expect(at(moves(log)[0])).toBeGreaterThanOrEqual(from);
      expect(at(moves(log)[0])).toBeLessThanOrEqual(to);
      const sentences = log.filter((e) => e.endsWith(said));
      expect(sentences).toHaveLength(1);
      expect(log.indexOf(sentences[0]!)).toBeGreaterThan(log.indexOf(moves(log)[0]!));
    };

    it("Android, a site whose details come in 300 ms: one move, on the site's heading, never on the stand-in", async () => {
      on("android");
      // The preset's own mock (a spy would be the same one): TalkBack on, and off again after.
      const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
      reader.mockResolvedValue(true);
      undo.push(() => reader.mockResolvedValue(false));
      const site = () => screen.getByTestId("parish-webview-box", { includeHiddenElements: true });
      /** How the site stood as the screen reader was put on its heading. */
      const asNamed: unknown[] = [];
      const log = await onCard("holy-name-cathedral", "Holy Name Cathedral", 300, () => {
        const box = screen.queryByTestId("parish-webview-box", { includeHiddenElements: true });
        asNamed.push(
          box
            ? [box.props.importantForAccessibility, StyleSheet.flatten(box.props.style).opacity]
            : "no site yet",
        );
      });
      namedOnce(
        log,
        `focus:parish-web-heading (${HOST})`,
        300,
        449,
        "Holy Name Cathedral is now your parish.",
      );
      // Out of TalkBack's reach and transparent until then (round 2: TalkBack goes to nothing that
      // is not visible); in reach once named, and drawn.
      expect(asNamed).toEqual([["no-hide-descendants", 0]]);
      expect(site().props.importantForAccessibility).toBeUndefined();
      expect(StyleSheet.flatten(site().props.style).opacity ?? 1).toBe(1);
    });

    it("Android, the same from the parish's own page while its details come again: the site's heading, once", async () => {
      on("android");
      await renderRouter(APP, { initialUrl: "/parishes/holy-name-cathedral" });
      const box = await screen.findByRole("togglebutton", { name: "Set as my parish" });
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      mockNet.delay.set("/items/parish/holy-name-cathedral", 300);
      const log = await pressAndListen(box);
      namedOnce(
        log,
        `focus:parish-web-heading (${HOST})`,
        300,
        449,
        "Holy Name Cathedral is now your parish.",
      );
    });

    it.each(["android", "ios"] as const)(
      "%s, details in 600 ms: the site's heading as it comes (once), not the stand-in before it",
      async (system) => {
        on(system);
        const log = await onCard("holy-name-cathedral", "Holy Name Cathedral", 600);
        namedOnce(
          log,
          `focus:parish-web-heading (${HOST})`,
          600,
          750,
          "Holy Name Cathedral is now your parish.",
        );
      },
    );

    // Round 3 (verify r4-polish r2): what was done is said once the parish's own page has been
    // named, never while the stand-in stands alone.
    it("details that take 3 s: the stand-in after 1.5 s, the site's heading as it comes, then what was done", async () => {
      on("android");
      const log = await onCard("holy-name-cathedral", "Holy Name Cathedral", 3000);
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual([
        "focus:parish-web-heading",
        `focus:parish-web-heading (${HOST})`,
      ]);
      expect(at(moves(log)[0])).toBe(1500);
      expect(at(moves(log)[1])).toBeGreaterThanOrEqual(3000);
      expect(at(moves(log)[1])).toBeLessThanOrEqual(3150);
      const said = log.filter((e) => e.endsWith("Holy Name Cathedral is now your parish."));
      expect(said).toHaveLength(1);
      expect(log.indexOf(said[0]!)).toBeGreaterThan(log.indexOf(moves(log)[1]!));
    });

    it("Android, no website: the card's name at once (by 200 ms), the only move", async () => {
      on("android");
      const log = await onCard("saint-no-site", "Saint No Site", 0);
      namedOnce(log, "focus:my-parish-title", 100, 200, "Saint No Site is now your parish.");
    });

    it("Android, no website, its details 300 ms away: the card's name at once as it comes, the only move", async () => {
      on("android");
      const log = await onCard("saint-no-site", "Saint No Site", 300);
      namedOnce(log, "focus:my-parish-title", 300, 499, "Saint No Site is now your parish.");
    });

    // Round 3 (verify r4-polish r2): no website, and details slower than HEADING_WAIT_MAX_MS. The
    // card that takes the stand-in's place was named the usual way (HEADING_FOCUS_MS after it came),
    // and what was done was said while the stand-in stood alone (2 s): the card is named at once,
    // and what was done after it.
    it.each([1600, 2000])(
      "Android, no website, its details %i ms away: the stand-in at 1.5 s, the card's name at once as it comes, then what was done",
      async (ms) => {
        on("android");
        const log = await onCard("saint-no-site", "Saint No Site", ms);
        expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual([
          "focus:parish-web-heading",
          "focus:my-parish-title",
        ]);
        expect(at(moves(log)[0])).toBe(1500);
        expect(at(moves(log)[1])).toBeGreaterThanOrEqual(ms);
        expect(at(moves(log)[1])).toBeLessThanOrEqual(ms + 200);
        const said = log.filter((e) => e.endsWith("Saint No Site is now your parish."));
        expect(said).toHaveLength(1);
        expect(log.indexOf(said[0]!)).toBeGreaterThan(log.indexOf(moves(log)[1]!));
      },
    );

    // Round 3 (verify r4-polish r2): the page Set was pressed on has gone with TalkBack's cursor,
    // and TalkBack stood on the first thing it found while the tab waited for its heading. Nothing of
    // the app is in its reach meanwhile; all of it again as the heading is named.
    it("Android: nothing of the app in TalkBack's reach while the tab waits for its heading; all of it as the heading is named", async () => {
      on("android");
      // TalkBack on (round 5: with no screen reader nothing is out of reach; r5-layout.test.tsx).
      const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
      reader.mockResolvedValue(true);
      undo.push(() => reader.mockResolvedValue(false));
      const reach = () =>
        screen.getByTestId("app-in-reach", { includeHiddenElements: true }).props
          .importantForAccessibility as string;
      const during: string[] = [];
      const asNamed: string[] = [];
      const log = await onCard(
        "holy-name-cathedral",
        "Holy Name Cathedral",
        600,
        () => void asNamed.push(reach()),
        (ms) => {
          if (ms >= 100 && ms <= 550) during.push(reach());
        },
      );
      namedOnce(
        log,
        `focus:parish-web-heading (${HOST})`,
        600,
        750,
        "Holy Name Cathedral is now your parish.",
      );
      expect(new Set(during)).toEqual(new Set(["no-hide-descendants"]));
      expect(asNamed).toEqual(["auto"]);
      expect(reach()).toBe("auto");
    });

    // Round 3: the at-once naming is for the page as it comes after the press. Left while it waits
    // (TalkBack on Saved's tab), and come back to by its tab once the details have come, it is named
    // as any page is.
    it("Android: the tab left while it waits (the stand-in named), come back to once its details have come: named as any page is (450 ms), not at once", async () => {
      on("android");
      const reader = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;
      reader.mockResolvedValue(true);
      undo.push(() => reader.mockResolvedValue(false));
      const slug = "holy-name-cathedral";
      FIXTURES["/parishes"] = () => ({
        items: [
          {
            ...PARISH_ROW,
            id: `p-${slug}`,
            slug,
            title: "Holy Name Cathedral",
            url: `https://etviafidei.com/parishes/${slug}`,
          },
        ],
        page: page(1, 1),
      });
      mockNet.delay.set(`/items/parish/${slug}`, 2500);
      await renderRouter(APP, { initialUrl: "/parishes" });
      const box = await screen.findByTestId(`pin-parish-${slug}`);
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      const log: string[] = [];
      const focus = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation((node) => {
          const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
          log.push(`focus:${String(id)}`);
        });
      const said = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation((text) => void log.push(`said:${text}`));
      undo.push(() => {
        focus.mockRestore();
        said.mockRestore();
      });
      const reach = () =>
        screen.getByTestId("app-in-reach", { includeHiddenElements: true }).props
          .importantForAccessibility as string;
      await fireEvent.press(box);
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect([log, reach()]).toEqual([[], "no-hide-descendants"]);
      // The stand-in named after 1.5 s, everything in reach again: Saved, before the details come.
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect([log, reach()]).toEqual([["focus:parish-web-heading"], "auto"]);
      // Nothing said over the stand-in either (what is said is in the same log).
      await fireEvent.press(screen.getByTestId("tab-my-content"));
      for (let t = 0; t < 3000; t += 25) {
        await act(async () => {
          jest.advanceTimersByTime(25);
        });
      }
      expect(
        screen.queryByTestId("parish-webview", { includeHiddenElements: true }),
      ).not.toBeNull();
      // 1.5 round 6: its first page came meanwhile (a page still coming is named once it is).
      await fromGuard({ shown: 1 });
      log.splice(0);
      await fireEvent.press(screen.getByTestId("tab-parish"));
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(log).toEqual([]);
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      expect(log).toEqual(["focus:parish-web-heading"]);
      // The same page, come back to (not a new one made for it).
      expect(
        screen.getAllByTestId("parish-web-heading", { includeHiddenElements: true }),
      ).toHaveLength(1);
      // What was done was not said before the tab was left, and is not said long after: it was
      // said for the press, as when the tab is left before its time comes.
      for (let t = 0; t < 3000; t += 25) {
        await act(async () => {
          jest.advanceTimersByTime(25);
        });
      }
      expect(log.filter((e) => e.includes("is now your parish"))).toEqual([]);
    });

    // 1.5 round 5 (the round-4 polish verifier's nit): round 3 made what was done wait for the
    // parish's own page on iPhone and iPad too, untested there. Kept on purpose: said while the
    // stand-in stood alone (round 2: 1.8 s), the site's heading that came at 3.1 s cut it off.
    it("iOS, details that take 3 s: the stand-in after 1.5 s, the site's heading as it comes, then what was done, once and whole", async () => {
      on("ios");
      const log = await onCard("holy-name-cathedral", "Holy Name Cathedral", 3000);
      expect(moves(log).map((e) => e.replace(/^\d+ /, ""))).toEqual([
        "focus:parish-web-heading",
        `focus:parish-web-heading (${HOST})`,
      ]);
      expect(at(moves(log)[0])).toBe(1500);
      expect(at(moves(log)[1])).toBeGreaterThanOrEqual(3000);
      expect(at(moves(log)[1])).toBeLessThanOrEqual(3150);
      const said = log.filter((e) => e.endsWith("Holy Name Cathedral is now your parish."));
      expect(said).toHaveLength(1);
      expect(log.indexOf(said[0]!)).toBeGreaterThan(log.indexOf(moves(log)[1]!));
      // Nothing moves the reader after it (it is heard whole).
      expect(at(said[0])).toBeGreaterThanOrEqual(at(moves(log).at(-1)));
    });

    it("iOS: the tab left while it waits, come back once its details have come: named as any page is (450 ms), and what was done is never said then", async () => {
      on("ios");
      const slug = "holy-name-cathedral";
      FIXTURES["/parishes"] = () => ({
        items: [
          {
            ...PARISH_ROW,
            id: `p-${slug}`,
            slug,
            title: "Holy Name Cathedral",
            url: `https://etviafidei.com/parishes/${slug}`,
          },
        ],
        page: page(1, 1),
      });
      mockNet.delay.set(`/items/parish/${slug}`, 2500);
      await renderRouter(APP, { initialUrl: "/parishes" });
      const box = await screen.findByTestId(`pin-parish-${slug}`);
      await act(async () => {
        jest.advanceTimersByTime(1500);
      });
      const log: string[] = [];
      const focus = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation((node) => {
          const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
          log.push(`focus:${String(id)}`);
        });
      const said = jest
        .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
        .mockImplementation((text) => void log.push(`said:${text}`));
      undo.push(() => {
        focus.mockRestore();
        said.mockRestore();
      });
      await fireEvent.press(box);
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      await fireEvent.press(screen.getByTestId("tab-my-content"));
      for (let t = 0; t < 3000; t += 25) {
        await act(async () => {
          jest.advanceTimersByTime(25);
        });
      }
      // 1.5 round 6: its first page came meanwhile (a page still coming is named once it is).
      await fromGuard({ shown: 1 });
      log.splice(0);
      await fireEvent.press(screen.getByTestId("tab-parish"));
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      expect(log).toEqual([]);
      await act(async () => {
        jest.advanceTimersByTime(100);
      });
      expect(log).toEqual(["focus:parish-web-heading"]);
      for (let t = 0; t < 3000; t += 25) {
        await act(async () => {
          jest.advanceTimersByTime(25);
        });
      }
      expect(log.filter((e) => e.includes("is now your parish"))).toEqual([]);
    });

    it("iOS: never out of reach (VoiceOver says nothing of its own meanwhile)", async () => {
      on("ios");
      const seen = new Set<string>();
      await onCard("holy-name-cathedral", "Holy Name Cathedral", 600, undefined, () => {
        seen.add(
          screen.getByTestId("app-in-reach", { includeHiddenElements: true }).props
            .importantForAccessibility as string,
        );
      });
      expect(seen).toEqual(new Set(["auto"]));
    });

    it.each([
      [
        "a site",
        "holy-name-cathedral",
        "Holy Name Cathedral",
        `focus:parish-web-heading (${HOST})`,
      ],
      ["a card", "saint-no-site", "Saint No Site", "focus:my-parish-title"],
    ])(
      "iOS is named as any page is: %s whose details are here, at 450 ms",
      async (_, slug, title, target) => {
        on("ios");
        const log = await onCard(slug, title, 0);
        namedOnce(log, target, 450, 450, `${title} is now your parish.`);
      },
    );
  });
});

describe("Profile", () => {
  const EMMA = {
    id: "u1",
    email: "emma.dawson@example.com",
    firstName: "Emma",
    lastName: "Dawson",
    emailVerified: true,
    photoUrl: null,
  };
  const signIn = () =>
    act(async () => useAccount.setState({ user: EMMA, syncedUserId: "u1", settingsUserId: "u1" }));
  /** The test ids drawn in a page, in the order they are drawn (and read) in. */
  const idsIn = (element: unknown): string[] => {
    if (typeof element === "string") return [];
    const e = element as { props?: { testID?: string }; children?: unknown[] };
    const own = e.props?.testID;
    return [...(own ? [own] : []), ...(e.children ?? []).flatMap(idsIn)];
  };
  /** Which of `ids` a page draws, in its own order. */
  const order = (page: string, ids: string[]) =>
    idsIn(screen.getByTestId(page)).filter((id) => ids.includes(id));
  /** Focus and announcements as they happen, in one list. */
  const listen = () => {
    const log: string[] = [];
    const focus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation((node) => {
        const id = (node as unknown as { props?: { testID?: string } })?.props?.testID;
        if (id) log.push(`focus:${id}`);
      });
    const said = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation((text) => void log.push(`said:${text}`));
    return {
      log,
      restore: () => {
        focus.mockRestore();
        said.mockRestore();
      },
    };
  };

  /** Every word drawn in an element, top to bottom (a page's bar too). */
  const wordsIn = (element: unknown): string[] =>
    typeof element === "string"
      ? [element]
      : ((element as { children?: unknown[] }).children ?? []).flatMap(wordsIn);
  /** Opens Profile, then the page its row opens (as a member does). */
  const openFromProfile = async (row: string, pathname: string) => {
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    await fireEvent.press(await screen.findByRole("link", { name: row }));
    await waitFor(() => expect(r.getPathname()).toBe(pathname));
    return r;
  };
  const openSettings = () => openFromProfile("Profile settings", "/profile/settings");
  const openAccount = () => openFromProfile("Account management", "/profile/account");

  beforeEach(() => {
    mockAccountApi.logout.mockClear();
    mockAccountApi.resendVerification.mockClear();
    mockAccountApi.deleteAccount.mockReset();
    mockAccountApi.deleteAccount.mockResolvedValue(undefined);
  });

  it("1.4 (D1), 1.5: the photo, the name, then six centred rows, and nothing else", async () => {
    await signIn();
    await renderRouter(APP, { initialUrl: "/profile" });
    // The name is the page's one heading.
    const page = within(await screen.findByTestId("screen-profile"));
    expect(page.getAllByRole("header").map((h) => h.props.accessibilityLabel)).toEqual([
      "Emma Dawson",
    ]);
    const avatar = screen.getByRole("button", { name: "Profile photo" });
    expect(avatar.props.accessibilityValue).toEqual({ text: "none" });
    // The owner's order, Sources before Log out (1.5), Log out last: a button, where the five
    // above open a page.
    const ids = [
      "avatar",
      "profile-name",
      "profile-goals",
      "profile-milestones",
      "profile-settings",
      "profile-account",
      "profile-sources",
      "account-sign-out",
    ];
    expect(order("screen-profile", ids)).toEqual(ids);
    expect(
      ids.slice(2).map((id) => {
        const row = screen.getByTestId(id).props;
        return [row.accessibilityRole, row.accessibilityLabel, row.accessibilityHint];
      }),
    ).toEqual([
      ["link", "Goals", undefined],
      ["link", "Milestones", undefined],
      ["link", "Profile settings", undefined],
      ["link", "Account management", undefined],
      ["link", "Sources", undefined],
      ["button", "Log out", undefined],
    ]);
    // Every word on the page: no email, no counts, no notice, no version, no sentence, one Log
    // out, nothing of what the member saved (the Saved tab has it), no cathedral. (The bar draws
    // its mark alone at the tests' large text, and the photo's initials are the circle's.)
    expect(wordsIn(screen.getByTestId("screen-profile"))).toEqual([
      "ED",
      "Emma Dawson",
      "Goals",
      "Milestones",
      "Profile settings",
      "Account management",
      "Sources",
      "Log out",
    ]);
    expect(screen.queryByTestId("cathedral", { includeHiddenElements: true })).toBeNull();
    // No row is the website's: nothing here leaves the app (Sources is the app's own page).
    expect(page.queryByTestId(/external/)).toBeNull();
  });

  it("a name left empty: the email stands for it (the page always has a heading)", async () => {
    await act(async () =>
      useAccount.setState({
        user: { ...EMMA, firstName: "", lastName: "" },
        syncedUserId: "u1",
        settingsUserId: "u1",
      }),
    );
    await renderRouter(APP, { initialUrl: "/profile" });
    expect(await screen.findByRole("header", { name: "emma.dawson@example.com" })).toBeTruthy();
  });

  it("signed out (a moment, before the landing takes over): the 'Profile' heading, no cathedral, Log in and Create account, nothing of an account's", async () => {
    await act(async () => useAccount.setState({ user: null }));
    await outsideTheWall("/profile", "(tabs)/(profile)/profile", ProfileScreen);
    expect(await screen.findByRole("header", { name: "Profile" })).toBeTruthy();
    // The cathedral is the landing's (stream B), never Profile's.
    expect(screen.queryByTestId("cathedral", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByRole("button", { name: "Log in" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();
    expect(screen.getByTestId("sync-note")).toHaveTextContent(
      "With an account, your saved content, settings and “My Parish” follow you on your other devices and on the website.",
    );
    // No photo, none of the five rows, no Log out.
    expect(screen.queryByTestId("avatar")).toBeNull();
    for (const name of ["Goals", "Milestones", "Profile settings", "Account management"]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
    expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
  });

  it("Profile settings signed out (that same moment): what works without an account, and nothing of an account's", async () => {
    const spy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    await act(async () => useAccount.setState({ user: null }));
    await outsideTheWall(
      "/profile/settings",
      "(tabs)/(profile)/profile/settings/index",
      ProfileSettingsScreen,
    );
    expect(await screen.findByRole("header", { name: "Profile settings" })).toBeTruthy();
    expect(screen.queryByTestId("profile-notices")).toBeNull();
    expect(screen.queryByTestId("group-details")).toBeNull();
    expect(await screen.findByRole("button", { name: "Light" })).toBeSelected();
    expect(screen.getByRole("button", { name: /^Prayer language/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Female" })).toBeSelected();
    await fireEvent.press(screen.getByRole("button", { name: "1.25×" }));
    expect(useSettings.getState().rate).toBe(1.25);
    await fireEvent.press(screen.getByRole("button", { name: "Male" }));
    expect(useSettings.getState().voice).toBe("male");
    const ids = [
      "group-language",
      "group-settings",
      "group-audio",
      "group-church",
      "group-downloads",
      "group-help",
      "version",
    ];
    expect(order("screen-profile-settings", ids)).toEqual(ids);
    // 1.4: the terms are under Account management, in the app; no row here is the website's.
    expect(screen.queryByTestId("agreement-row")).toBeNull();
    expect(screen.queryByText("The Via Fidei Agreement")).toBeNull();
    for (const row of screen.getAllByRole(/^(link|button)$/)) {
      expect(row.props.accessibilityHint).not.toBe("Opens in your browser.");
    }
    // Share names no store (App Review 2.3.10); Sources is there; no giving anywhere.
    expect(
      screen.getByRole("button", { name: "Share Via Fidei, A link to download Via Fidei" }),
    ).toBeTruthy();
    expect(screen.queryByText(/Google Play|App Store/)).toBeNull();
    expect(screen.getByRole("link", { name: "Sources" })).toBeTruthy();
    expect(screen.queryByText(/Give|Donat/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Share Via Fidei/ }));
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://etviafidei.com/download" }),
    );
    spy.mockRestore();
  });

  it("Profile settings (D3): the panels in the design's order, over the app's name and version", async () => {
    await signIn();
    await openSettings();
    const ids = [
      "screen-title",
      "group-language",
      "language-row",
      "prayer-language-row",
      "group-settings",
      "group-audio",
      "group-church",
      "church-row",
      "group-details",
      "name-row",
      "email-row",
      "password-row",
      "log-out-everywhere-row",
      "group-downloads",
      "downloads-row",
      "group-help",
      "support-row",
      "share-app",
      "sources-row",
      "app-name",
      "version",
    ];
    expect(order("screen-profile-settings", ids)).toEqual(ids);
    const page = within(screen.getByTestId("screen-profile-settings"));
    // The page is named, and each panel is one of its headings, as on the website.
    expect(page.getAllByRole("header").map((h) => wordsIn(h).join(" "))).toEqual([
      "Profile settings",
      "Language",
      "Appearance",
      "Audio",
      "Your Church",
      "Your details",
      "Downloads",
      "Help & about",
    ]);
    // Downloads for offline, with their count.
    expect(page.getByRole("link", { name: "Downloads for offline, 0" })).toBeTruthy();
    // The member's own details: the email with its state (nothing to do once it is verified),
    // and every login at once, which asks first. Deleting is under Account management.
    expect(page.getByTestId("name-row").props.accessibilityLabel).toBe("Name, Emma Dawson");
    expect(page.getByTestId("email-row").props.accessibilityLabel).toBe(
      "Email, emma.dawson@example.com, Verified",
    );
    expect(page.queryByRole("link", { name: /^Email/ })).toBeNull();
    expect(page.getByRole("link", { name: "Change password" })).toBeTruthy();
    expect(page.getByRole("button", { name: "Log out of every device" })).toBeTruthy();
    expect(page.queryByTestId("agreement-row")).toBeNull();
    expect(page.queryByTestId("delete-row")).toBeNull();
    expect(page.queryByText("Delete account")).toBeNull();
    // 1.3 (R1): what the member saved, and the prayers' reminders, are in the Saved tab.
    for (const name of [/^Saved content/, /^Journal/, /^Favorite/, /^Reminders/]) {
      expect(page.queryByRole("link", { name })).toBeNull();
    }
    // Log out is Profile's last row, and only there.
    expect(page.queryByRole("button", { name: "Log out" })).toBeNull();
    // The app's name as the stores show it in this language, then its version.
    expect(page.getByTestId("app-name")).toHaveTextContent("Via Fidei - The Way of Faith");
    expect(page.getByTestId("version")).toHaveTextContent(/^Version/);
  });

  it("an unverified email: Profile says nothing of it; Profile settings opens with the notice, Enter the 6-digit code and Resend side by side", async () => {
    await act(async () =>
      useAccount.setState({ user: { ...EMMA, emailVerified: false }, syncedUserId: "u1" }),
    );
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    // D1: no notices on the main page.
    expect(await screen.findByRole("header", { name: "Emma Dawson" })).toBeTruthy();
    expect(screen.queryByTestId("account-unverified")).toBeNull();
    const { log, restore } = listen();
    await fireEvent.press(screen.getByRole("link", { name: "Profile settings" }));
    expect(await screen.findByTestId("account-unverified")).toBeTruthy();
    // Right under the page's heading, as the website's UnverifiedEmailNotice: before the panels.
    const ids = [
      "screen-title",
      "account-unverified",
      "account-verify-email",
      "account-verify-resend",
      "group-language",
    ];
    expect(order("screen-profile-settings", ids)).toEqual(ids);
    // The website's own sentence, whatever it says today.
    expect(
      within(screen.getByTestId("account-unverified")).getByText(
        translate("en", "site:auth.verify.unverifiedNotice"),
      ),
    ).toBeTruthy();
    expect(screen.getByTestId("email-row").props.accessibilityLabel).toBe(
      "Email, emma.dawson@example.com, Not verified",
    );
    // The page is named first; the notice is the next thing the screen reader meets.
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(log.filter((e) => e.startsWith("focus:")).at(-1)).toBe("focus:screen-title");
    // Resend is right here (no screen further in): sent, written under the row and said.
    await fireEvent.press(screen.getByRole("button", { name: "Resend verification email" }));
    expect(mockAccountApi.resendVerification).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("account-verify-resend-sent")).toHaveTextContent(
      "We have sent a new verification email to emma.dawson@example.com.",
    );
    jest.advanceTimersByTime(1);
    expect(log).toContain("said:We have sent a new verification email to emma.dawson@example.com.");
    restore();
    // The code page is a tap away, from the notice and from the Email row: a page of the tab,
    // with Back.
    for (const open of ["account-verify-email", "email-row"]) {
      await fireEvent.press(screen.getByTestId(open));
      await waitFor(() => expect(r.getPathname()).toBe("/profile/settings/email"));
      await fireEvent.press(
        within(await screen.findByTestId("screen-verify-email")).getByTestId("header-back"),
      );
      await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    }
  });

  it("the screen reader starts at the name; a verified email has no notice in Profile settings either", async () => {
    await signIn();
    const { log, restore } = listen();
    await renderRouter(APP, { initialUrl: "/profile" });
    expect(await screen.findByRole("header", { name: "Emma Dawson" })).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(log.find((e) => e.startsWith("focus:"))).toBe("focus:profile-name");
    restore();
    await fireEvent.press(screen.getByRole("link", { name: "Profile settings" }));
    expect(await screen.findByTestId("email-row")).toBeTruthy();
    expect(screen.queryByTestId("profile-notices")).toBeNull();
  });

  it("an Agreement waiting to be accepted is offered in Profile settings (Not now leaves it there), never on Profile", async () => {
    // Nothing of it was loaded (no connection): it waits all the same.
    await act(async () =>
      useAccount.setState({
        user: EMMA,
        syncedUserId: "u1",
        settingsUserId: "u1",
        agreementRequired: true,
      }),
    );
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    expect(await screen.findByRole("header", { name: "Emma Dawson" })).toBeTruthy();
    expect(screen.queryByTestId("account-agreement-held")).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name: "Profile settings" }));
    const open = await screen.findByTestId("account-agreement-held");
    expect(open.props.accessibilityLabel).toBe("Terms & Conditions");
    expect(
      within(screen.getByTestId("account-agreement-notice")).getByText(
        /^Your account's saved content and settings are paused until you/,
      ),
    ).toBeTruthy();
    expect(
      order("screen-profile-settings", ["account-agreement-notice", "group-language"]),
    ).toEqual(["account-agreement-notice", "group-language"]);
    expect(screen.queryByTestId("account-unverified")).toBeNull();
    await fireEvent.press(open);
    await waitFor(() => expect(r.getPathname()).toBe("/account/agreement"));
    await act(async () => useAccount.setState({ agreementRequired: false }));
  });

  it("Profile settings is a page of its own: the screen reader lands on its heading, and Back brings it to the row", async () => {
    await signIn();
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    const row = await screen.findByRole("link", { name: "Profile settings" });
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    const { log, restore } = listen();
    await fireEvent.press(row);
    await waitFor(() => expect(r.getPathname()).toBe("/profile/settings"));
    await act(async () => {
      jest.advanceTimersByTime(520);
    });
    expect(log.filter((e) => e.startsWith("focus:"))).toEqual(["focus:screen-title"]);
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(r.getPathname()).toBe("/profile"));
    await act(async () => {
      jest.advanceTimersByTime(520);
    });
    expect(log.filter((e) => e.startsWith("focus:")).at(-1)).toBe("focus:profile-settings");
    restore();
  });

  it("Your Church is the calendar's own choice; Downloads for offline opens Downloads (1.3: no Reminders row)", async () => {
    await signIn();
    await openSettings();
    const church = await screen.findByRole("button", { name: "Church, Roman (Latin)" });
    expect(church.props.accessibilityHint).toBe("Chooses the Church whose calendar is shown.");
    await fireEvent.press(church);
    // 1.2 has no Today tab: the main page and the Calendar follow the Church chosen.
    expect(
      within(await screen.findByTestId("church-sheet")).getByText(
        /^The main page and the Calendar follow the Church you choose\./,
      ),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByRole("button", { name: "Byzantine" }));
    expect(useSettings.getState().church).toBe("byzantine");
    expect(await screen.findByRole("button", { name: "Church, Byzantine" })).toBeTruthy();
    // The prayers and their reminders are in Saved › Prayers & Devotions now (R1).
    expect(screen.queryByRole("link", { name: /^Reminders, \d+$/ })).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name: "Downloads for offline, 0" }));
    expect(await screen.findByTestId("screen-downloads")).toBeTruthy();
  });

  it("Delete account: Are you sure? first, then the password; a wrong one is not announced, the field says it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await signIn();
    const r = await openAccount();
    await fireEvent.press(await screen.findByRole("button", { name: "Delete account" }));
    expect(alert.mock.calls[0]![0]).toBe("Delete your account?");
    expect(alert.mock.calls[0]![1]).toContain("This cannot be undone.");
    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    expect(buttons.map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Delete", "destructive"],
    ]);
    // Nothing is deleted, and no page opens, by the alert itself.
    expect(mockAccountApi.deleteAccount).not.toHaveBeenCalled();
    expect(r.getPathname()).toBe("/profile/account");
    await act(async () => buttons[1]!.onPress?.());
    await waitFor(() => expect(r.getPathname()).toBe("/profile/account/delete"));
    const field = await screen.findByTestId("delete-password");
    expect(field.props.accessibilityLabel).toBe("Type your password to confirm");
    expect(field.props.secureTextEntry).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(800);
    });

    const { log, restore } = listen();
    mockAccountApi.deleteAccount.mockRejectedValueOnce(
      new ApiError("unauthorized", 401, { reason: "wrong_password" }),
    );
    await fireEvent.changeText(field, "wrong one");
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Delete my account" })),
    );
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(mockAccountApi.deleteAccount).toHaveBeenCalledWith("wrong one");
    const after = screen.getByTestId("delete-password");
    expect(after.props.value).toBe("");
    expect(after.props.accessibilityLabel).toBe(
      "Type your password to confirm, That password is not right. Your account was not deleted.",
    );
    expect(log).toContain("focus:delete-password");
    expect(log.filter((e) => e.startsWith("said:") && /not right/.test(e))).toEqual([]);
    expect(useAccount.getState().user).not.toBeNull();
    restore();
    alert.mockRestore();
  });

  it("Delete account with the right password: the landing takes over, and says it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await signIn();
    const r = await openAccount();
    await fireEvent.press(await screen.findByRole("button", { name: "Delete account" }));
    await act(async () => (alert.mock.calls[0]![2] as AlertButton[])[1]!.onPress?.());
    const { log, restore } = listen();
    await fireEvent.changeText(await screen.findByTestId("delete-password"), "correct horse");
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Delete my account" })),
    );
    // 1.2's sign-in wall: signed out, the landing alone (stream B's), never a signed-out Profile.
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(screen.queryByTestId("screen-profile")).toBeNull();
    expect(useAccount.getState().user).toBeNull();
    expect(await screen.findByTestId("landing-farewell", {}, { timeout: 5000 })).toHaveTextContent(
      /^Your account was deleted\./,
    );
    await waitFor(
      () =>
        expect(log).toContain(
          "said:Your account was deleted. Its saved content, parish, reminders and prayer streak were removed from this device too.",
        ),
      { timeout: 3000 },
    );
    restore();
    alert.mockRestore();
  });

  it("Log out: the landing takes over, and says it", async () => {
    await signIn();
    const r = await renderRouter(APP, { initialUrl: "/profile" });
    // The last of Profile's rows, and the only Log out.
    expect(await screen.findAllByRole("button", { name: "Log out" })).toHaveLength(1);
    const logOut = await screen.findByTestId("account-sign-out");
    expect(within(logOut).getByText("Log out", { exact: false })).toBeTruthy();
    const { log, restore } = listen();
    await act(async () => fireEvent.press(logOut));
    // 1.2's sign-in wall: signed out, the landing alone (stream B's), never a signed-out Profile.
    await waitFor(() => expect(r.getPathname()).toBe("/landing"));
    expect(screen.queryByTestId("screen-profile")).toBeNull();
    expect(mockAccountApi.logout).toHaveBeenCalled();
    expect(await screen.findByTestId("landing-farewell", {}, { timeout: 5000 })).toHaveTextContent(
      "You're logged out. Your saved content stays on this device.",
    );
    await waitFor(
      () =>
        expect(log).toContain("said:You're logged out. Your saved content stays on this device."),
      { timeout: 3000 },
    );
    restore();
  });

  it("the prayer language opens prayers in that language where they have it", async () => {
    await openSettings();
    await fireEvent.press(await screen.findByRole("button", { name: /^Prayer language/ }));
    await fireEvent.press(
      within(await screen.findByTestId("prayer-language-sheet")).getByRole("button", {
        name: "Latin",
      }),
    );
    expect(useSettings.getState().prayerLanguage).toBe("la");
    expect(initialVariant(HAIL_MARY as never, "la")).toBe("la");
    expect(initialVariant(HAIL_MARY as never, "el")).toBe("en");
  });

  it("all saved content is listed, newest first, under the words of the row that opens it", async () => {
    await act(async () => {
      useFavorites
        .getState()
        .toggle({ id: "p1", type: "prayer", slug: "hail-mary", title: "Hail Mary" });
      useFavorites
        .getState()
        .toggle({ id: "s1", type: "saint", slug: "saint-agnes", title: "Saint Agnes" });
    });
    const r = await renderRouter(APP, { initialUrl: "/favorites" });
    // A cold-start link waits for the tabs (1.2's sign-in wall), then opens in My Content.
    await waitFor(() => expect(r.getPathname()).toBe("/favorites"));
    const rows = within(await screen.findByTestId("screen-favorites")).getAllByRole("link");
    const names = rows.map((r) => r.props.accessibilityLabel);
    expect(names.indexOf("Saint Agnes")).toBeLessThan(names.indexOf("Hail Mary"));
    // 1.5: the page is named by the row in Saved that opens it ("All saved content (2)"), and
    // its kinds' chips by what they filter; "Favorites" is retired.
    expect(screen.getByRole("header", { name: "All saved content" })).toBeTruthy();
    expect(screen.getByLabelText("Filter saved content by type")).toBeTruthy();
    expect(screen.queryByText(/favorite/i)).toBeNull();
  });

  it("saved content says where it is kept: this device, or the account on every device and the website", async () => {
    await act(async () => useAccount.setState({ user: null }));
    await outsideTheWall("/favorites", "(tabs)/(content)/favorites", FavoritesScreen);
    expect(await screen.findByTestId("favorites-where")).toHaveTextContent(
      "Kept on this device. Log in, and your saved content follows you to your other devices and to the website.",
    );
    expect(screen.queryByText(/When accounts arrive/)).toBeNull();
    await act(async () =>
      useAccount.setState({
        user: { id: "u1", email: "e@x.org", firstName: "Emma", lastName: "D", emailVerified: true },
      }),
    );
    expect(screen.getByTestId("favorites-where")).toHaveTextContent(
      "Kept with your account: your saved content follows you to your other devices and to the website.",
    );
  });

  it("a withdrawn saved page stays, says why, and can be removed", async () => {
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
      screen.getByRole("button", { name: "Remove Saint Gone Chapel from saved content" }),
    );
    expect(useFavorites.getState().items.map((f) => f.slug)).toEqual(["hail-mary"]);
    expect(screen.queryByLabelText(/Saint Gone Chapel/)).toBeNull();
  });
});

it("Profile settings changes the look and the language at once, and Profile's rows with it", async () => {
  await renderRouter(APP, { initialUrl: "/profile" });
  await fireEvent.press(await screen.findByRole("link", { name: "Profile settings" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Dark" }));
  expect(useSettings.getState().appearance).toBe("dark");
  await act(async () => useSettings.getState().setLocale("es"));
  // The page's heading and its tab change where they stand; so do the rows under it.
  expect(await screen.findByRole("header", { name: "Ajustes del perfil" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "Perfil" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Atrás" }));
  expect(await screen.findByRole("link", { name: "Ajustes del perfil" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("link", { name: "Ajustes del perfil" }));
  await screen.findByTestId("app-name");
  // The app's name with the website's tagline in Spanish, said in Spanish (no English mark).
  const name = screen.getByTestId("app-name");
  expect(name).toHaveTextContent("Via Fidei - El Camino de la Fe");
  expect(name.props.accessibilityLanguage).toBeUndefined();
  // Filipino keeps the English name (the tagline is too long for the stores): said in English.
  await act(async () => useSettings.getState().setLocale("tl"));
  await waitFor(() =>
    expect(screen.getByTestId("app-name")).toHaveTextContent("Via Fidei - The Way of Faith"),
  );
  expect(screen.getByTestId("app-name").props.accessibilityLanguage).toBe("en-US");
});

describe("Downloads", () => {
  const kept = (title: string): Download => ({
    type: "prayer",
    slug: "hail-mary",
    title,
    savedAt: "2026-12-01T00:00:00Z",
    bytes: 125_000,
    clips: [],
    complete: true,
    voice: "female",
  });
  afterEach(async () => {
    await act(async () => useDownloads.setState({ items: [], busy: [] }));
  });

  it("each page kept is listed by its title in the reader's language, as its page shows it (one downloaded before too)", async () => {
    // Downloaded while the app was in English: 1.0 and 1.1 build 3 kept that title only.
    await act(async () => useDownloads.setState({ items: [kept("Hail Mary")], busy: [] }));
    await act(async () => useSettings.setState({ locale: "es" }));
    await renderRouter(APP, { initialUrl: "/downloads" });
    expect(await screen.findByText("Ave María")).toBeTruthy();
    expect(screen.queryByText("Hail Mary")).toBeNull();
    expect(screen.getByRole("button", { name: "Actualizar Ave María" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quitar Ave María" })).toBeTruthy();
    // Kept with the download, so it is there offline next time.
    expect(useDownloads.getState().items[0]!.titles).toMatchObject({ es: "Ave María" });
    // German: the page shows the English title (no German yet), and so does the list.
    await act(async () => useSettings.getState().setLocale("de"));
    expect(await screen.findByText("Hail Mary")).toBeTruthy();
    // English again.
    await act(async () => useSettings.getState().setLocale("en"));
    expect(await screen.findByText("Hail Mary")).toBeTruthy();
    expect(screen.queryByText("Ave María")).toBeNull();
  });
});
