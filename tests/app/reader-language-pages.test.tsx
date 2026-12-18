/**
 * @vitest-environment jsdom
 */
/**
 * On a page in another language, English is either put into that language or marked as English.
 *
 * Korean is written in its own letters, so on a Korean page a word in Latin letters that does
 * not say its language (`lang="en"`, `lang="la"`) is one a Korean voice reads by Korean rules:
 * the names of prayers and rites on their cards, the heading "Popes" under the tab title
 * "교황", "Get directions" on every church. Each page is rendered whole, inside the site's own
 * layout, from the site's own entries, none of them translated yet: the least a reader can be
 * given. What a screen reader is told (a control's name, a field's placeholder) is looked at
 * beside what is seen.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import type { PublishedItem, PublishedListItem } from "@/lib/data/published";

const reader = vi.hoisted(() => ({ locale: "ko" as string }));
const published = vi.hoisted(() => new Map<string, unknown>());

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  // React's request-scoped cache exists only in the server runtime Next.js brings.
  cache: <T,>(fn: T) => fn,
}));
vi.mock("next/navigation", () => {
  const leave = (to: string) => () => {
    throw new Error(to);
  };
  return {
    notFound: leave("notFound"),
    redirect: leave("redirect"),
    permanentRedirect: leave("redirect"),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
  };
});
// The reader's language arrives as in production: the `vf_locale` cookie.
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "vf_locale" ? { name, value: reader.locale } : undefined),
    getAll: () => [],
  }),
  headers: async () => new Headers(),
}));
// The server's React remembers a request's language for the components that ask for it; the
// tests' React remembers nothing (src/lib/i18n/request-locale.ts).
vi.mock("@/lib/i18n/request-locale", () => ({
  requestLocale: () => reader.locale,
  rememberRequestLocale: () => {},
}));
vi.mock("@/app/_fonts", () => ({ fontVariables: "" }));
// Two server components of their own, with their own tests.
vi.mock("@/components/layout", () => ({ Header: () => null, Footer: () => null }));
vi.mock("@/components/profile", () => ({
  SaveContentButton: () => null,
  SacramentAddButton: () => null,
}));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => null }));
vi.mock("@/lib/data/published", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/published")>();
  const all = () => [...published.values()] as PublishedItem[];
  const ofType = (type: string) => all().filter((item) => item.contentType === type);
  const projected = (item: PublishedItem): PublishedListItem =>
    ({ ...item, payload: undefined, subtype: null, href: `/x/${item.slug}` }) as never;
  const onePage = <T,>(items: T[]) => ({
    items: items.slice(0, 30),
    total: items.length,
    page: 1,
    pageSize: 30,
    pageCount: Math.ceil(items.length / 30),
  });
  return {
    ...actual,
    buildPublishedMetadata: () => ({}),
    getPublishedBySlug: async (type: string, slug: string) =>
      published.get(`${type}:${slug}`) ?? null,
    listPublished: async (type: string) => ofType(type),
    listPublishedBySlugs: async (type: string, slugs: string[]) =>
      slugs.flatMap((slug) => published.get(`${type}:${slug}`) ?? []),
    listPublishedPage: async (type: string) =>
      onePage(ofType(type).map(({ payload: _payload, ...item }) => projected(item as never))),
    listParishPage: async () =>
      onePage([
        {
          ...projected({ id: "p", contentType: "PARISH", slug: "p", title: "명동대성당" } as never),
          // A church is named in its own country's language, whatever the page's is.
          designation: "minor-basilica",
          city: "서울",
          country: "대한민국",
          countryCode: "KR",
          latitude: 37.56,
          longitude: 126.98,
        },
      ]),
    countPublishedBySubtype: async () => ({ confessor: 3, martyr: 2, parish: 5, shrine: 1 }),
    listSaintCardDetails: async (ids: string[]) => {
      const { saintCardDetails } = await import("@/lib/content-shared/saints");
      return new Map(
        ofType("SAINT")
          .filter((saint) => ids.includes(saint.id))
          .map((saint) => [saint.id, saintCardDetails(saint.payload)]),
      );
    },
    listSaintsForFeast: async () => ofType("SAINT").slice(0, 3),
  };
});
vi.mock("@/lib/data/history-timeline", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/history-timeline")>();
  return {
    ...actual,
    loadHistoryTimeline: async () =>
      actual.timelineFromInputs({
        documents: [],
        publishedSlugs: { popes: [], saints: [], doctors: [], apparitions: [] },
      }),
  };
});

import RootLayout from "@/app/layout";
import ChurchDocumentsPage from "@/app/church-documents/page";
import DevotionsPage from "@/app/devotions/(list)/page";
import DevotionDetailPage from "@/app/devotions/[slug]/page";
import DoctorsPage from "@/app/doctors/(list)/page";
import DoctorDetailPage from "@/app/doctors/[slug]/page";
import GuidesPage from "@/app/guides/(list)/page";
import GuideDetailPage from "@/app/guides/[slug]/page";
import HistoryPage from "@/app/history/page";
import LitaniesPage from "@/app/litanies/page";
import LiturgicalCalendarPage from "@/app/liturgical-calendar/page";
import LiturgyHistoryDetailPage from "@/app/liturgy-history/[slug]/page";
import LiturgyPage from "@/app/liturgy/(list)/page";
import DailyReadingsPage from "@/app/liturgy/readings/page";
import NovenasPage from "@/app/novenas/(list)/page";
import NovenaDetailPage from "@/app/novenas/[slug]/page";
import OurLadyPage from "@/app/our-lady/(list)/page";
import OurLadyDetailPage from "@/app/our-lady/[slug]/page";
import ParishesPage from "@/app/parishes/(list)/page";
import PopesPage from "@/app/popes/(list)/page";
import PopeDetailPage from "@/app/popes/[slug]/page";
import PrayersPage from "@/app/prayers/(list)/page";
import PrayerDetailPage from "@/app/prayers/[slug]/page";
import RitesPage from "@/app/rites/(list)/page";
import RiteDetailPage from "@/app/rites/[slug]/page";
import SacramentsPage from "@/app/sacraments/(list)/page";
import SacramentDetailPage from "@/app/sacraments/[slug]/page";
import SaintsPage from "@/app/saints/(list)/page";
import SaintDetailPage from "@/app/saints/[slug]/page";
import SaintsTodayPage from "@/app/saints/today/page";
import SpiritualLifePage from "@/app/spiritual-life/(list)/page";
import SpiritualLifeDetailPage from "@/app/spiritual-life/[slug]/page";
import { curatedDisplayName } from "@/lib/checklist/checklists/from-curated";
import { ALL_CURATED_ENTRIES } from "@/lib/checklist/knowledge";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { resetTranslationStoreState, setTranslationDb, type Db } from "@/lib/translation/store";

type Params = Record<string, string>;
type Page = (props: never) => Promise<React.ReactElement>;

/** The page as the server sends it, inside the site's layout. */
async function open(page: Page, props: object): Promise<Document> {
  const tree = await RootLayout({ children: await page(props as never) });
  return new DOMParser().parseFromString(renderToStaticMarkup(tree), "text/html");
}

/** Names that stand as they are in every language. */
const NAMES = /Via Fidei|Douay-Rheims|USCCB|OpenStreetMap|Wikipedia|CC BY-SA [\d.]+|PDF/g;

/**
 * Everything seen or said in Latin letters that no `lang` sets apart from the page. A
 * sentence in Korean may hold a name ("Hail Mary 공유"): it is spoken in one breath.
 */
function unmarked(doc: Document): string[] {
  const found: string[] = [];
  const isOwn = (element: Element | null) =>
    element?.closest("[lang]")?.getAttribute("lang") === reader.locale;
  const isForeign = (text: string) =>
    !/\p{Script=Hangul}/u.test(text) &&
    /\p{Script=Latin}[\p{Script=Latin}’'-]/u.test(text.replace(NAMES, ""));
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (isForeign(text) && isOwn(node.parentElement)) found.push(text);
  }
  for (const element of doc.body.querySelectorAll("*")) {
    for (const name of ["aria-label", "aria-description", "placeholder", "title", "alt"]) {
      const value = element.getAttribute(name) ?? "";
      if (isForeign(value) && isOwn(element)) found.push(`${name}="${value}"`);
    }
  }
  return found;
}

beforeAll(() => {
  for (const entry of ALL_CURATED_ENTRIES) {
    published.set(`${entry.contentType}:${entry.slug}`, {
      id: entry.slug,
      contentType: entry.contentType,
      slug: entry.slug,
      title: curatedDisplayName(entry),
      subtitle: "",
      authorityLevel: "VATICAN",
      version: 1,
      payload: entry.payload,
      publishedAt: new Date("2026-01-01"),
    });
  }
});
beforeEach(() => {
  reader.locale = "ko";
  resetTranslationStoreState();
  setTranslationDb({ $queryRaw: async () => [], $executeRaw: async () => 1 } as unknown as Db);
});
afterAll(() => setTranslationDb(null));

/** Each list and the pages that stand alone, with the dictionary's word for its heading. */
const PAGES: Array<[path: string, page: Page, heading: string | null, params?: Params]> = [
  ["/prayers", PrayersPage, "prayers.title"],
  ["/litanies", LitaniesPage, "litanies.title"],
  ["/saints", SaintsPage, "saints.title"],
  ["/saints/today", SaintsTodayPage, "saints.today.title"],
  ["/our-lady", OurLadyPage, "nav.spiritualGuidance", { filter: "all" }],
  ["/doctors", DoctorsPage, "nav.doctors"],
  ["/popes", PopesPage, "nav.popes"],
  ["/sacraments", SacramentsPage, "sacraments.title"],
  ["/parishes", ParishesPage, "nav.parishes"],
  ["/spiritual-life", SpiritualLifePage, "spiritualLife.title"],
  ["/guides", GuidesPage, "guides.title"],
  ["/liturgy", LiturgyPage, "liturgy.title"],
  ["/rites", RitesPage, "nav.rites"],
  ["/church-documents", ChurchDocumentsPage, "nav.churchDocuments"],
  ["/devotions", DevotionsPage, "nav.devotions"],
  ["/novenas", NovenasPage, "nav.novenas"],
  ["/liturgical-calendar", LiturgicalCalendarPage, "nav.liturgicalCalendar"],
  ["/history", HistoryPage, "history.title"],
  ["/history?year=1545", HistoryPage, "history.title", { year: "1545" }],
  ["/liturgy/readings", DailyReadingsPage, null, { date: "2026-12-13" }],
];

describe("a list on a page in another language", () => {
  it.each(PAGES)("%s leaves no English unmarked", async (_path, page, _heading, params = {}) => {
    const doc = await open(page, { searchParams: Promise.resolve(params) });
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(unmarked(doc)).toEqual([]);
  });

  it.each(PAGES.filter(([, , heading]) => heading))(
    "%s has its heading in every language",
    async (_path, page, heading, params = {}) => {
      for (const locale of ["en", "de", "fr", "pl", "zh"] as const) {
        reader.locale = locale;
        const doc = await open(page, { searchParams: Promise.resolve(params) });
        expect(doc.querySelector("h1")?.textContent, locale).toBe(DICTIONARIES[locale][heading!]);
      }
    },
  );
});

const DETAILS: Array<[type: string, path: string, page: Page]> = [
  ["DEVOTION", "/devotions", DevotionDetailPage],
  ["DOCTOR", "/doctors", DoctorDetailPage],
  ["GUIDE", "/guides", GuideDetailPage],
  ["LITURGICAL", "/liturgy-history", LiturgyHistoryDetailPage],
  ["NOVENA", "/novenas", NovenaDetailPage],
  ["MARIAN_TITLE", "/our-lady", OurLadyDetailPage],
  ["APPARITION", "/our-lady", OurLadyDetailPage],
  ["POPE", "/popes", PopeDetailPage],
  ["PRAYER", "/prayers", PrayerDetailPage],
  ["RITE", "/rites", RiteDetailPage],
  ["SACRAMENT", "/sacraments", SacramentDetailPage],
  ["SAINT", "/saints", SaintDetailPage],
  ["SPIRITUAL_PRACTICE", "/spiritual-life", SpiritualLifeDetailPage],
];

describe("an entry's own page in another language", () => {
  it.each(DETAILS)("%s: leaves no English unmarked", async (type, _path, page) => {
    const slugs = ALL_CURATED_ENTRIES.filter((e) => e.contentType === type).map((e) => e.slug);
    // Every one of them passed when this was written; a dozen spread over the list stay.
    const step = Math.max(1, Math.floor(slugs.length / 12));
    const some = slugs.filter((_, i) => i % step === 0);
    expect(some.length).toBeGreaterThan(5);
    for (const slug of some) {
      const doc = await open(page, { params: Promise.resolve({ slug }) });
      expect(doc.querySelectorAll("h1"), slug).toHaveLength(1);
      expect(unmarked(doc), slug).toEqual([]);
    }
  });

  /** The facts of a page, as label and value, with the value's own language. */
  const facts = (doc: Document) =>
    [...doc.querySelectorAll(".vf-facts dt")].map((dt) => {
      const dd = dt.nextElementSibling!;
      return [dt.textContent, dd.textContent, dd.getAttribute("lang")];
    });

  it("writes a feast's date and a reign in the reader's language, and marks the rest", async () => {
    reader.locale = "de";
    const peter = facts(
      await open(SaintDetailPage, { params: Promise.resolve({ slug: "saint-peter" }) }),
    );
    expect(peter).toContainEqual(["Gedenktag", "29. Juni", null]);
    expect(peter[0]?.[2]).toBe("en");

    reader.locale = "es";
    const leo = facts(
      await open(PopeDetailPage, { params: Promise.resolve({ slug: "pope-leo-xiv" }) }),
    );
    expect(leo).toContainEqual(["Pontificado", "Desde 2025", null]);
    const list = await open(PopesPage, { searchParams: Promise.resolve({ q: "Leo XIV" }) });
    const card = [...list.querySelectorAll("article")].find((a) =>
      /Leo\sXIV/.test(a.textContent ?? ""),
    );
    expect(card?.querySelector("p")?.textContent).toBe("Desde 2025");
  });

  it("the Rosary's guide, with its mysteries", async () => {
    const doc = await open(GuideDetailPage, {
      params: Promise.resolve({ slug: "how-to-pray-the-rosary" }),
    });
    expect(doc.querySelector("#rosary-mysteries")?.getAttribute("lang")).toBe("en");
    expect(unmarked(doc)).toEqual([]);
  });
});
