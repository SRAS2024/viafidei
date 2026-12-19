/**
 * The parishes near the phone, on the My Parish tab and in the directory: the list never ends
 * without a word. It says how many there are in the circle or, where the website does not say it
 * (one from before 1.4: 50 rows at the most, counted as all there are), that these are the
 * nearest; and Show more brings the next ones, after which the screen reader goes on with the
 * first of them.
 */
import { act, fireEvent, screen, within } from "expo-router/testing-library";
import * as Location from "expo-location";
import { AccessibilityInfo } from "react-native";

import { ApiError } from "@/api/errors";
import type { NearPage, ParishSummary } from "@/api/types";
import { SUPPORTED_LOCALES, translate, translatorFor, type Locale } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { signedInForTests } from "@/onboarding/gate";
import { nearLine, nearList, nearProblemWords } from "@/parish/near";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import {
  landedOn,
  listen,
  onDevice,
  openAt,
  press,
  pressOf,
  quiet,
  said,
  settle,
} from "./support/app";

type Query = { lat: number; lon: number; limit?: number; offset?: number };

/** The website: how many parishes there are in the circle that answers, and which version it is. */
const site = {
  count: 0,
  radiusKm: 80 as number | null,
  before14: false,
  asked: [] as Query[],
  fails: null as ApiError | null,
  waits: 0,
};
const parish = (n: number): ParishSummary => ({
  id: `p${n}`,
  type: "parish",
  slug: `parish-${n}`,
  title: `Parish number ${n}`,
  url: `https://etviafidei.com/parishes/parish-${n}`,
  designation: "parish",
  designationLabel: "Parish",
  place: "Chicago, Illinois",
  country: "United States",
  location: null,
  distanceKm: n / 10,
  distanceMiles: n / 16,
});
const some = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => parish(from + i + 1));

/** What the website answers: today's, and the one before it (docs/api-v1.md §4.8). */
function near({ limit = 25, offset = 0 }: Query): NearPage {
  const circle = { requestedRadiusKm: 80, radiusKm: site.radiusKm, widened: site.radiusKm !== 80 };
  if (site.before14) {
    const items = some(0, Math.min(site.count, limit));
    return { items, total: items.length, ...circle };
  }
  const items = some(offset, Math.min(site.count, offset + limit));
  const hasMore = offset + items.length < site.count;
  return { items, total: site.count, offset, hasMore, ...circle };
}
const mockNear = async (query: Query) => {
  site.asked.push(query);
  if (site.waits) await new Promise((r) => setTimeout(r, site.waits));
  if (site.fails) throw site.fails;
  return near(query);
};
jest.mock("@/api/index", () => {
  const { ApiError: Err } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (path: string, options?: { query?: unknown }) => {
        if (path === "/parishes/near") return { data: await mockNear(options?.query as never) };
        if (path === "/parishes") {
          return { data: { items: [], page: { number: 1, size: 30, count: 1, total: 0 } } };
        }
        throw new Err("offline", 0);
      },
      store: async () => undefined,
    }),
    getAccountApi: () => ({ me: async () => null, logout: async () => undefined }),
    getSession: () => ({ signedIn: async () => false, accessToken: async () => null }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});
jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));

jest.setTimeout(60_000);

const LOOKING = "Finding parishes near you…";
/** Both places: the page, its button, and the test id of a parish's own link there. */
const PLACES = [
  ["/parish", "near-me", (slug: string) => `parish-entry-${slug}`],
  ["/parishes", "use-my-location", (slug: string) => `parish-card-${slug}-link`],
] as const;
const CASES = PLACES.flatMap(([url, button, link]) =>
  (["ios", "android"] as const).map((os) => [url, os, button, link] as const),
);

/** The rows of the list that holds `row`, as it was given them (a long one draws only some). */
function dataOf(row: ReturnType<typeof screen.getByTestId>): ParishSummary[] {
  let at: typeof row | null = row;
  while (at && !Array.isArray(at.props.data)) at = at.parent;
  return at!.props.data as ParishSummary[];
}

beforeEach(async () => {
  listen();
  // Android's own call says the same words.
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation((text) =>
      AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true }),
    );
  Object.assign(site, { count: 0, radiusKm: 80, before14: false, asked: [], fails: null });
  site.waits = 0;
  // A moment later, as a phone gives it.
  jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
    await new Promise((r) => setTimeout(r, 80));
    return { status: "granted", canAskAgain: true } as never;
  });
  jest
    .mocked(Location.getCurrentPositionAsync)
    .mockResolvedValue({ coords: { latitude: 41.8781, longitude: -87.6298 } } as never);
  await act(async () => {
    useSettings.setState({ appearance: "light", locale: "en", church: "roman", myParish: null });
    signedInForTests();
  });
});
afterEach(async () => {
  await act(async () => useAccount.setState({ user: null, previous: null }));
  jest.restoreAllMocks();
});

describe.each(CASES)("%s on %s", (url, os, button, link) => {
  const onPhone = (test: () => Promise<void>) => onDevice({ os, width: 402, height: 874 }, test);
  const look = async () => {
    await openAt(url);
    quiet();
    await press(button);
    await settle();
  };
  const more = () => screen.queryByTestId("show-more");
  const listed = (): string[] => {
    const list = screen.queryByTestId("near-results");
    if (!list) return dataOf(screen.getByTestId(link("parish-1"))).map((p) => link(p.slug));
    const links = within(list).getAllByRole("link");
    return links.map((l) => String(l.props.testID));
  };
  const rows = (to: number) => some(0, to).map((p) => link(p.slug));

  it("says how many there are, shows the nearest 25, and Show more the next ones", () =>
    onPhone(async () => {
      site.count = 90;
      await look();
      expect(said()).toEqual([LOOKING, "90 parishes near you."]);
      expect(screen.getByTestId("near-line")).toHaveTextContent("90 parishes near you.");
      expect(listed()).toEqual(rows(25));
      expect(screen.getByTestId("list-count")).toHaveTextContent("25 of 90");

      quiet();
      await press("show-more");
      await settle();
      // The same place, after the rows that are shown.
      expect(site.asked.at(-1)).toMatchObject({ lat: 41.88, lon: -87.63, offset: 25 });
      expect(listed()).toEqual(rows(75));
      expect(screen.getByTestId("list-count")).toHaveTextContent("75 of 90");
      // The screen reader goes on with the first that came: its name is what it says.
      expect(landedOn()).toBe(link("parish-26"));
      expect(said()).toEqual([]);
    }));

  it("with the last of them Show more goes, and the screen reader still goes on with the first", () =>
    onPhone(async () => {
      site.count = 40;
      await look();
      quiet();
      await press("show-more");
      await settle();
      expect(listed()).toEqual(rows(40));
      expect(screen.getByTestId("list-count")).toHaveTextContent("40 of 40");
      expect(more()).toBeNull();
      expect([landedOn(), said()]).toEqual([link("parish-26"), []]);
    }));

  it("a website from before 1.4: the 25 nearest, then the 50 nearest, and no number it does not know", () =>
    onPhone(async () => {
      site.count = 300;
      site.before14 = true;
      await look();
      expect(said()).toEqual([LOOKING, "The 25 nearest parishes."]);
      expect(screen.getByTestId("near-line")).toHaveTextContent("The 25 nearest parishes.");
      expect(screen.queryByTestId("list-count")).toBeNull();

      await press("show-more");
      await settle();
      expect(listed()).toEqual(rows(50));
      expect(landedOn()).toBe(link("parish-26"));
      expect(screen.getByTestId("near-line")).toHaveTextContent("The 50 nearest parishes.");
      // It sends no more than that.
      expect(more()).toBeNull();
    }));

  it("a website from before 1.4, when Show more brought them all: how many there are", () =>
    onPhone(async () => {
      site.count = 31;
      site.before14 = true;
      await look();
      await press("show-more");
      await settle();
      expect(listed()).toEqual(rows(31));
      expect(screen.getByTestId("near-line")).toHaveTextContent("31 parishes near you.");
      expect(more()).toBeNull();
    }));

  it("a website from before 1.4, when the first 25 were all: that is said then", () =>
    onPhone(async () => {
      site.count = 25;
      site.before14 = true;
      await look();
      expect(said()).toEqual([LOOKING, "The 25 nearest parishes."]);
      quiet();
      await press("show-more");
      await settle();
      // None came: the count is the answer, and has the cursor where the button went.
      expect([landedOn(), said()]).toEqual(["list-count", []]);
      expect(screen.getByTestId("list-count")).toHaveProp("accessibilityLabel", "25 of 25");
      expect(screen.getByTestId("near-line")).toHaveTextContent("25 parishes near you.");
      expect(listed()).toEqual(rows(25));
      expect(more()).toBeNull();
    }));

  it.each([true, false])("a few: how many, and no Show more (before 1.4: %s)", (before14) =>
    onPhone(async () => {
      Object.assign(site, { count: 7, before14 });
      await look();
      expect(said()).toEqual([LOOKING, "7 parishes near you."]);
      expect(listed()).toEqual(rows(7));
      expect(more()).toBeNull();
    }),
  );

  it("none: that is said, and shown", () =>
    onPhone(async () => {
      await look();
      expect(said()).toEqual([LOOKING, "No parishes were found near you."]);
      expect(screen.getByTestId("near-line")).toHaveTextContent("No parishes were found near you.");
      expect(more()).toBeNull();
    }));

  it("none in any circle: the nearest anywhere are not all the parishes on earth", () =>
    onPhone(async () => {
      Object.assign(site, { count: 212_345, radiusKm: null });
      await look();
      const line =
        "The 25 nearest parishes. None were within 500 mi; these are the nearest anywhere.";
      expect(said()).toEqual([LOOKING, line]);
      expect(screen.queryByTestId("list-count")).toBeNull();
      await press("show-more");
      await settle();
      expect(listed()).toEqual(rows(75));
      expect(more()).toBeTruthy();
    }));

  it("the next ones do not come: why, and Show more is there to press again", () =>
    onPhone(async () => {
      site.count = 60;
      await look();
      site.fails = new ApiError("offline", 0);
      quiet();
      await press("show-more");
      await settle();
      // Round 4: the phone is online, and no answer came: Via Fidei is not answering.
      const failed = translate("en", "noAnswer.tryAgain");
      expect(said()).toEqual([failed]);
      expect(screen.getByText(failed)).toBeTruthy();
      expect(listed()).toEqual(rows(25));

      site.fails = null;
      await press("show-more");
      await settle();
      expect(screen.queryByText(failed)).toBeNull();
      expect(listed()).toEqual(rows(60));
    }));

  it("pressed twice at once, Show more asks once", () =>
    onPhone(async () => {
      site.count = 60;
      site.waits = 200;
      await look();
      const run = pressOf(screen.getByTestId("show-more"));
      await act(async () => {
        run();
        run();
      });
      await settle();
      expect(site.asked).toHaveLength(2);
      expect(listed()).toEqual(rows(60));
    }));

  it("asked for again meanwhile: the list is the new one, from its first parish", () =>
    onPhone(async () => {
      site.count = 60;
      site.waits = 400;
      await look();
      await fireEvent.press(screen.getByTestId("show-more"));
      await settle(100);
      quiet();
      await press(button);
      await settle(2000);
      expect(said()).toEqual([LOOKING, "60 parishes near you."]);
      expect(listed()).toEqual(rows(25));
      expect(screen.getByTestId("list-count")).toHaveTextContent("25 of 60");
      // And it goes on from there.
      site.waits = 0;
      await press("show-more");
      await settle();
      expect(listed()).toEqual(rows(60));
    }));

  it.each([
    ["too many requests", new ApiError("rate_limited", 429), "site:auth.error.rateLimited"],
    // Round 4: no answer while the phone is online: Via Fidei is not answering.
    ["no answer", new ApiError("offline", 0), "noAnswer.tryAgain"],
    [
      "the website's trouble",
      new ApiError("server_error", 500),
      "site:parishes.locate.lookupFailed",
    ],
  ] as const)("%s: said and shown, with Try again", (_, error, words) =>
    onPhone(async () => {
      site.fails = error;
      site.count = 3;
      await look();
      expect(said()).toEqual([LOOKING, translate("en", words)]);
      expect(screen.getByText(translate("en", words))).toBeTruthy();
      // The answer takes longer than it takes to say that it is on its way.
      Object.assign(site, { fails: null, waits: 700 });
      quiet();
      await fireEvent.press(
        screen.getByRole("button", { name: translate("en", "site:parishes.locate.tryAgain") }),
      );
      await settle(2000);
      expect(said()).toEqual([LOOKING, "3 parishes near you."]);
    }),
  );

  it("the phone does not know where it is, or cannot even be asked: that is what is said", () =>
    onPhone(async () => {
      const unknown = translate("en", "site:parishes.locate.unavailable");
      jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error("switched off"));
      jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
      await look();
      expect(said()).toEqual([LOOKING, unknown]);
      expect(screen.getByText(unknown)).toBeTruthy();
      jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 80));
        throw new Error("another question is open");
      });
      quiet();
      await press(button);
      await settle();
      expect(said()).toEqual([LOOKING, unknown]);
      expect(site.asked).toEqual([]);
    }));
});

describe("the directory", () => {
  it("shown again while the next ones are on their way, it stays", async () => {
    site.count = 60;
    await openAt("/parishes");
    await press("use-my-location");
    await settle();
    site.waits = 400;
    await press("show-more");
    quiet();
    await press("show-directory");
    await settle(2000);
    expect(screen.queryByTestId("near-line")).toBeNull();
    expect(said()).toEqual([]);
    expect(landedOn()).toBe("use-my-location");
  });
});

describe("the list", () => {
  const page = (items: ParishSummary[], now?: Partial<NearPage>): NearPage => ({
    items,
    total: items.length,
    radiusKm: 80,
    widened: false,
    ...now,
  });

  it("a parish that moved between two answers is listed once, and the next ones are after both", () => {
    const first = nearList(null, page(some(0, 25), { total: 80, offset: 0, hasMore: true }), 25);
    const next = nearList(first, page(some(24, 74), { total: 79, offset: 25, hasMore: true }), 50);
    expect(next.items.map((p) => p.id)).toEqual(some(0, 74).map((p) => p.id));
    expect(next.next).toBe(75);
    expect(next.total).toBe(79);
  });

  it("at its end, how many there are is how many are listed", () => {
    const first = nearList(null, page(some(0, 25), { total: 26, offset: 0, hasMore: true }), 25);
    // The last one was taken out of the directory meanwhile.
    const next = nearList(first, page([], { total: 25, offset: 25, hasMore: false }), 50);
    expect(next).toMatchObject({ total: 25, hasMore: false });
    // A website that says there is more and sends nothing is not asked for ever.
    expect(nearList(first, page([], { total: 90, offset: 25, hasMore: true }), 50).hasMore).toBe(
      false,
    );
  });

  it("the website is updated, or put back, between two presses", () => {
    const old = nearList(null, page(some(0, 25)), 25);
    const updated = page(some(25, 75), { total: 90, offset: 25, hasMore: true });
    expect(nearList(old, updated, 50)).toMatchObject({ total: 90, hasMore: true, next: 75 });
    const now = nearList(null, page(some(0, 25), { total: 90, offset: 0, hasMore: true }), 25);
    const back = nearList(now, page(some(0, 50)), 50);
    expect(back.items).toHaveLength(50);
    expect(back).toMatchObject({ total: null, hasMore: false });
  });

  const WORDS: Record<Locale, [string, string]> = {
    en: ["The 25 nearest parishes.", "The 22 nearest parishes."],
    es: ["Las 25 parroquias más cercanas.", "Las 22 parroquias más cercanas."],
    fr: ["Les 25 paroisses les plus proches.", "Les 22 paroisses les plus proches."],
    it: ["Le 25 parrocchie più vicine.", "Le 22 parrocchie più vicine."],
    de: ["Die 25 nächstgelegenen Pfarreien.", "Die 22 nächstgelegenen Pfarreien."],
    pt: ["As 25 paróquias mais próximas.", "As 22 paróquias mais próximas."],
    pl: ["25 najbliższych parafii.", "22 najbliższe parafie."],
    la: ["25 paroeciae proximae.", "22 paroeciae proximae."],
    tl: ["Ang 25 pinakamalapit na parokya.", "Ang 22 pinakamalapit na parokya."],
    vi: ["25 giáo xứ gần nhất.", "22 giáo xứ gần nhất."],
    ko: ["가장 가까운 본당 25곳.", "가장 가까운 본당 22곳."],
    zh: ["最近的 25 个堂区。", "最近的 22 个堂区。"],
  };
  const plain = (text: string) => text.replace(/[  ]/g, " ");

  it.each(SUPPORTED_LOCALES)("%s: the nearest, when nobody knows how many there are", (locale) => {
    const t = translatorFor(locale);
    const line = (count: number) =>
      plain(nearLine(t, { ...nearList(null, page(some(0, count)), count) }, false));
    expect([line(25), line(22)]).toEqual(WORDS[locale]);
    // The true number in the language's own words, where the website gives it.
    const known = nearList(null, page(some(0, 25), { total: 1204, offset: 0, hasMore: true }), 25);
    expect(nearLine(t, known, false)).toContain(formatNumber(1204, locale));
  });

  it("every reason has its own words", () => {
    const t = translatorFor("en");
    const problems = ["denied", "unplaced", "offline", "busy", "failed"] as const;
    expect(new Set(problems.map((p) => nearProblemWords(t, p))).size).toBe(problems.length);
    expect(nearProblemWords(t, "denied-final")).toBe(nearProblemWords(t, "denied"));
  });
});
