/**
 * The website's sections (docs/api-v1.md §2.2, §4.1, §4.2): each with its filters,
 * its order and its search exactly as its list page has them. The small closed
 * types are read whole and paged here, as their pages do; saints and parishes are
 * paged in SQL, as theirs are.
 */
import type { ChecklistContentType } from "@prisma/client";

import { popePontificate } from "@/app/popes/[slug]/facts";
import { apparitionEyebrow } from "@/lib/content-shared/apparitions";
import {
  DOCUMENT_CATEGORIES,
  documentCategory,
  documentTypeLabel,
  filterDocuments,
} from "@/lib/content-shared/church-documents";
import {
  sortApparitionsForDisplay,
  sortMarianTitlesForDisplay,
  sortPopesForDisplay,
  sortPrayersForDisplay,
} from "@/lib/content-shared/display-order";
import { filterLabel, type FilteredSection } from "@/lib/content-shared/filter-labels";
import { GUIDE_FILTERS, guideEyebrow } from "@/lib/content-shared/guide-categories";
import { LITURGICAL_FILTERS } from "@/lib/content-shared/liturgical-categories";
import { sortLiturgyForDisplay } from "@/lib/content-shared/liturgy-order";
import { publishedSearchFields, rankBySearch } from "@/lib/content-shared/list-search";
import { PARISH_FILTERS } from "@/lib/content-shared/parish";
import { resolvePayloadFilter, type PayloadFilter } from "@/lib/content-shared/payload-filter";
import {
  PRAYER_CATEGORIES,
  categorizePrayer,
  prayerCategoryLabelIn,
  prayerCategorySearchWords,
} from "@/lib/content-shared/prayer-categories";
import { RITE_FILTERS } from "@/lib/content-shared/rite-categories";
import { SAINT_FILTERS, SAINT_FILTER_SUBTYPES } from "@/lib/content-shared/saint-categories";
import { SPIRITUAL_FILTERS } from "@/lib/content-shared/spiritual-categories";
import {
  countPublishedBySubtype,
  listParishPage,
  listPublished,
  listPublishedPage,
  type PublishedItem,
} from "@/lib/data/published";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

import { presentParishSummaries, type ApiParishSummary } from "./present/parish";
import { presentSummaries, type ApiSummary, type SummarySource } from "./present/summary";
import { absoluteUrl, apiTypeOf, type ApiType } from "./types";

export const SECTION_KEYS = [
  "prayers",
  "litanies",
  "saints",
  "our-lady",
  "doctors",
  "popes",
  "sacraments",
  "parishes",
  "spiritual-life",
  "guides",
  "liturgy",
  "rites",
  "history",
  "church-documents",
  "devotions",
  "novenas",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export function isSectionKey(value: unknown): value is SectionKey {
  return typeof value === "string" && (SECTION_KEYS as readonly string[]).includes(value);
}

export interface ApiFilter {
  key: string;
  label: string;
  count: number;
}

export interface ListRequest {
  filter: string | null;
  q: string;
  page: number;
  pageSize: number;
  locale: Locale;
}

export interface ListResult {
  filter: string | null;
  items: Array<ApiSummary | ApiParishSummary>;
  total: number;
}

interface SectionDef {
  key: SectionKey;
  /** Dictionary key of the section's name. */
  titleKey: string;
  path: string;
  types: ChecklistContentType[];
  defaultFilter: string | null;
  filters(locale: Locale): Promise<ApiFilter[]>;
  count(): Promise<number>;
  list(req: ListRequest): Promise<ListResult>;
}

/** One page of an in-memory list; past the end is an empty page (§1.7). */
function slice<T>(items: readonly T[], page: number, pageSize: number): T[] {
  return items.slice((page - 1) * pageSize, page * pageSize);
}

/**
 * Filter chips over payload filters ("All" first, as on the website, is left out), each in
 * the reader's language, as the website's chips name it.
 */
function payloadFilterCounts(
  section: FilteredSection,
  filters: readonly PayloadFilter[],
  items: readonly PublishedItem[],
  locale: Locale,
) {
  const t = createTranslator(locale);
  return filters
    .filter((f) => f.key !== "all")
    .map((f) => ({
      key: f.key,
      label: filterLabel(t, section, f.key),
      count: items.filter((i) => f.matches(i.payload)).length,
    }))
    .filter((f) => f.count > 0);
}

/** The filter a request names, when the section has it; otherwise none ("all"). */
function pickFilter(filters: readonly PayloadFilter[], key: string | null): PayloadFilter {
  return resolvePayloadFilter(filters, key ?? undefined);
}

/** A section over one small type, read whole, filtered, ordered and searched in memory. */
function smallSection(
  def: {
    titleKey: string;
    path: string;
    type: ChecklistContentType;
    order?: (items: PublishedItem[]) => PublishedItem[];
    extra?: (item: PublishedItem) => Array<string | null | undefined>;
    meta?: (item: SummarySource) => Array<string | null | undefined>;
  } & (
    | { key: SectionKey; filters?: undefined }
    | { key: SectionKey & FilteredSection; filters: readonly PayloadFilter[] }
  ),
): SectionDef {
  const load = async () => {
    const all = await listPublished(def.type);
    return def.order ? def.order(all) : all;
  };
  return {
    key: def.key,
    titleKey: def.titleKey,
    path: def.path,
    types: [def.type],
    defaultFilter: null,
    async filters(locale) {
      return def.filters ? payloadFilterCounts(def.key, def.filters, await load(), locale) : [];
    },
    async count() {
      return (await load()).length;
    },
    async list(req) {
      const all = await load();
      const filter = def.filters ? pickFilter(def.filters, req.filter) : null;
      const inFilter = filter ? all.filter((i) => filter.matches(i.payload)) : all;
      const visible = req.q
        ? rankBySearch(inFilter, req.q, (i) => publishedSearchFields(i, def.extra?.(i) ?? []))
        : inFilter;
      return {
        filter: filter && filter.key !== "all" ? filter.key : null,
        total: visible.length,
        items: await presentSummaries(slice(visible, req.page, req.pageSize), req.locale, def.meta),
      };
    },
  };
}

function prayerCategoryOf(p: { title: string; payload?: Record<string, unknown> }): string {
  const payload = p.payload ?? {};
  return categorizePrayer({
    title: p.title,
    prayerType: payload.prayerType as string | undefined,
    body: payload.body as string | undefined,
    category: payload.category as string | undefined,
  });
}

const prayers: SectionDef = {
  key: "prayers",
  titleKey: "nav.prayers",
  path: "/prayers",
  types: ["PRAYER"],
  defaultFilter: null,
  async filters(locale) {
    const all = await listPublished("PRAYER");
    const counts = new Map<string, number>();
    for (const p of all)
      counts.set(prayerCategoryOf(p), (counts.get(prayerCategoryOf(p)) ?? 0) + 1);
    // Each category in the reader's language, as the website's chips name it.
    const t = createTranslator(locale);
    return PRAYER_CATEGORIES.filter((c) => counts.has(c.value)).map((c) => ({
      key: c.value,
      label: prayerCategoryLabelIn(t, c.value),
      count: counts.get(c.value) ?? 0,
    }));
  },
  async count() {
    return (await listPublished("PRAYER")).length;
  },
  async list(req) {
    const all = sortPrayersForDisplay(await listPublished("PRAYER"));
    const selected =
      req.filter && PRAYER_CATEGORIES.some((c) => c.value === req.filter) ? req.filter : null;
    const inCategory = selected ? all.filter((p) => prayerCategoryOf(p) === selected) : all;
    // A search reads the category as the website's does: in the reader's words and in English.
    const t = createTranslator(req.locale);
    const visible = req.q
      ? rankBySearch(inCategory, req.q, (p) =>
          publishedSearchFields(p, prayerCategorySearchWords(t, prayerCategoryOf(p))),
        )
      : inCategory;
    return {
      filter: selected,
      total: visible.length,
      items: await presentSummaries(slice(visible, req.page, req.pageSize), req.locale, (p) => {
        const category = prayerCategoryOf(p);
        return [category !== "general" ? prayerCategoryLabelIn(t, category) : null];
      }),
    };
  },
};

/** Every litany, from the indexed `subtype` column (a few dozen rows), as the website reads them. */
async function allLitanies() {
  const rows: Awaited<ReturnType<typeof listPublishedPage>>["items"] = [];
  for (let page = 1; ; page += 1) {
    const batch = await listPublishedPage("PRAYER", { page, pageSize: 100, subtype: "litany" });
    rows.push(...batch.items);
    if (page >= batch.pageCount) return rows;
  }
}

const litanies: SectionDef = {
  key: "litanies",
  titleKey: "nav.litanies",
  path: "/litanies",
  types: ["PRAYER"],
  defaultFilter: null,
  async filters() {
    return [];
  },
  async count() {
    return (await countPublishedBySubtype("PRAYER"))["litany"] ?? 0;
  },
  async list(req) {
    // Exactly the website's /litanies: the indexed `subtype` rows, the familiar ones
    // first; a search in SQL within that subtype, best match first.
    if (req.q) {
      const page = await listPublishedPage("PRAYER", {
        page: req.page,
        pageSize: req.pageSize,
        subtype: "litany",
        q: req.q,
      });
      // listPublishedPage shows the last page for a page past the end; the API answers none.
      const past = req.page > page.pageCount;
      return {
        filter: null,
        total: page.total,
        items: past ? [] : await presentSummaries(page.items, req.locale),
      };
    }
    const all = sortPrayersForDisplay(await allLitanies());
    return {
      filter: null,
      total: all.length,
      items: await presentSummaries(slice(all, req.page, req.pageSize), req.locale),
    };
  },
};

const saints: SectionDef = {
  key: "saints",
  titleKey: "nav.saintsTab",
  path: "/saints",
  types: ["SAINT"],
  defaultFilter: null,
  async filters(locale) {
    const counts = await countPublishedBySubtype("SAINT");
    const t = createTranslator(locale);
    return SAINT_FILTERS.filter((f) => f.key !== "all")
      .map((f) => ({
        key: f.key,
        label: filterLabel(t, "saints", f.key),
        count: (SAINT_FILTER_SUBTYPES[f.key] ?? []).reduce((n, s) => n + (counts[s] ?? 0), 0),
      }))
      .filter((f) => f.count > 0);
  },
  async count() {
    return (await listPublishedPage("SAINT", { pageSize: 1, order: "saints" })).total;
  },
  async list(req) {
    const filter = pickFilter(SAINT_FILTERS, req.filter);
    const page = await listPublishedPage("SAINT", {
      page: req.page,
      pageSize: req.pageSize,
      subtype: filter.key === "all" ? null : (SAINT_FILTER_SUBTYPES[filter.key] ?? null),
      order: "saints",
      ...(req.q ? { q: req.q } : {}),
    });
    // listPublishedPage shows the last page for a page past the end; the API answers none.
    const past = req.page > page.pageCount;
    return {
      filter: filter.key === "all" ? null : filter.key,
      total: page.total,
      items: past ? [] : await presentSummaries(page.items, req.locale),
    };
  },
};

const ourLady: SectionDef = {
  key: "our-lady",
  titleKey: "nav.spiritualGuidance",
  path: "/our-lady",
  types: ["MARIAN_TITLE", "APPARITION"],
  defaultFilter: "titles",
  async filters(locale) {
    const [titles, apparitions] = await Promise.all([
      listPublished("MARIAN_TITLE"),
      listPublished("APPARITION"),
    ]);
    const t = createTranslator(locale);
    return [
      { key: "titles", label: t("ourLady.filter.titles"), count: titles.length },
      { key: "apparitions", label: t("ourLady.filter.apparitions"), count: apparitions.length },
      { key: "all", label: t("ourLady.filter.all"), count: titles.length + apparitions.length },
    ];
  },
  async count() {
    const [a, b] = await Promise.all([listPublished("MARIAN_TITLE"), listPublished("APPARITION")]);
    return a.length + b.length;
  },
  async list(req) {
    // The page opens on the titles; a search without a filter looks through both.
    const active =
      req.filter === "apparitions" || req.filter === "all" || req.filter === "titles"
        ? req.filter
        : req.q
          ? "all"
          : "titles";
    const [titles, apparitions] = await Promise.all([
      active === "apparitions"
        ? []
        : listPublished("MARIAN_TITLE").then(sortMarianTitlesForDisplay),
      active === "titles" ? [] : listPublished("APPARITION").then(sortApparitionsForDisplay),
    ]);
    const shownTitles = req.q
      ? rankBySearch(titles, req.q, (m) => publishedSearchFields(m))
      : titles;
    const shownApparitions = req.q
      ? rankBySearch(apparitions, req.q, (a) =>
          publishedSearchFields(a, [apparitionEyebrow(a.payload)]),
        )
      : apparitions;
    const all = [...shownTitles, ...shownApparitions];
    return {
      filter: active,
      total: all.length,
      items: await presentSummaries(slice(all, req.page, req.pageSize), req.locale),
    };
  },
};

const parishSubtypes: Readonly<Record<string, readonly string[]>> = {
  parish: ["parish"],
  cathedral: ["cathedral"],
  basilica: ["major-basilica", "minor-basilica", "basilica"],
  shrine: ["shrine"],
  chapel: ["chapel", "oratory"],
};

export async function listParishes(req: ListRequest): Promise<ListResult> {
  const filter = req.filter && parishSubtypes[req.filter] ? req.filter : null;
  const page = await listParishPage({
    page: req.page,
    pageSize: req.pageSize,
    q: req.q || null,
    class: filter ? parishSubtypes[filter] : null,
  });
  const past = req.page > page.pageCount;
  return {
    filter,
    total: page.total,
    items: past
      ? []
      : await presentParishSummaries(
          page.items.map((p) => ({ ...p, title: p.title })),
          req.locale,
        ),
  };
}

const parishes: SectionDef = {
  key: "parishes",
  titleKey: "nav.parishes",
  path: "/parishes",
  types: ["PARISH"],
  defaultFilter: null,
  async filters(locale) {
    const counts = await countPublishedBySubtype("PARISH");
    const t = createTranslator(locale);
    return PARISH_FILTERS.filter((f) => f.key !== "all")
      .map((f) => ({
        key: f.key,
        label: filterLabel(t, "parishes", f.key),
        count: (parishSubtypes[f.key] ?? []).reduce((n, s) => n + (counts[s] ?? 0), 0),
      }))
      .filter((f) => f.count > 0);
  },
  async count() {
    const counts = await countPublishedBySubtype("PARISH");
    return Object.values(counts).reduce((a, b) => a + b, 0);
  },
  list: listParishes,
};

const SACRAMENT_ORDER = [
  "baptism",
  "confirmation",
  "eucharist",
  "reconciliation",
  "anointing_of_the_sick",
  "holy_orders",
  "matrimony",
];

const churchDocuments: SectionDef = {
  key: "church-documents",
  titleKey: "nav.churchDocuments",
  path: "/church-documents",
  types: ["CHURCH_DOCUMENT"],
  defaultFilter: null,
  async filters(locale) {
    const all = await listPublished("CHURCH_DOCUMENT");
    const t = createTranslator(locale);
    return DOCUMENT_CATEGORIES.filter((c) => c.key !== "all")
      .map((c) => ({
        key: c.key,
        label: filterLabel(t, "church-documents", c.key),
        count: filterDocuments(all, c.key).length,
      }))
      .filter((c) => c.count > 0);
  },
  async count() {
    return (await listPublished("CHURCH_DOCUMENT")).length;
  },
  async list(req) {
    const all = await listPublished("CHURCH_DOCUMENT");
    const category = documentCategory(req.filter ?? undefined);
    const documents = filterDocuments(all, category.key);
    const visible = req.q
      ? rankBySearch(documents, req.q, (doc) =>
          publishedSearchFields(doc, [documentTypeLabel(doc.payload.documentType)]),
        )
      : documents;
    return {
      filter: category.key === "all" ? null : category.key,
      total: visible.length,
      items: await presentSummaries(slice(visible, req.page, req.pageSize), req.locale, (d) => [
        documentTypeLabel(d.payload?.documentType),
      ]),
    };
  },
};

/** The history section's rows come from the timeline (history.ts); this is its catalog entry. */
const history: SectionDef = {
  key: "history",
  titleKey: "nav.history",
  path: "/history",
  types: ["CHURCH_DOCUMENT"],
  defaultFilter: null,
  async filters(locale) {
    const { historyFilters } = await import("./history");
    return historyFilters(locale);
  },
  async count() {
    const { historyCount } = await import("./history");
    return historyCount();
  },
  async list(req) {
    const { listHistory } = await import("./history");
    const result = await listHistory({
      theme: req.filter,
      q: req.q,
      page: req.page,
      pageSize: req.pageSize,
    });
    return { filter: result.theme, total: result.page.total, items: result.items as never };
  },
};

export const SECTIONS: Record<SectionKey, SectionDef> = {
  prayers,
  litanies,
  saints,
  "our-lady": ourLady,
  doctors: smallSection({
    key: "doctors",
    titleKey: "nav.doctors",
    path: "/doctors",
    type: "DOCTOR",
  }),
  popes: smallSection({
    key: "popes",
    titleKey: "nav.popes",
    path: "/popes",
    type: "POPE",
    order: sortPopesForDisplay,
    extra: (p) => [popePontificate(p.payload) ?? ""],
    meta: (p) => [popePontificate(p.payload ?? {}) ?? null],
  }),
  sacraments: smallSection({
    key: "sacraments",
    titleKey: "nav.sacraments",
    path: "/sacraments",
    type: "SACRAMENT",
    order: (items) =>
      [...items].sort(
        (a, b) =>
          SACRAMENT_ORDER.indexOf(String(a.payload.sacramentKey)) -
          SACRAMENT_ORDER.indexOf(String(b.payload.sacramentKey)),
      ),
  }),
  parishes,
  "spiritual-life": smallSection({
    key: "spiritual-life",
    titleKey: "nav.spiritualLife",
    path: "/spiritual-life",
    type: "SPIRITUAL_PRACTICE",
    filters: SPIRITUAL_FILTERS,
  }),
  guides: smallSection({
    key: "guides",
    titleKey: "nav.guides",
    path: "/guides",
    type: "GUIDE",
    filters: GUIDE_FILTERS,
    extra: (g) => [guideEyebrow(g.payload)],
    meta: (g) => [guideEyebrow(g.payload ?? {})],
  }),
  liturgy: smallSection({
    key: "liturgy",
    titleKey: "nav.liturgy",
    path: "/liturgy",
    type: "LITURGICAL",
    filters: LITURGICAL_FILTERS,
    order: sortLiturgyForDisplay,
  }),
  rites: smallSection({
    key: "rites",
    titleKey: "nav.rites",
    path: "/rites",
    type: "RITE",
    filters: RITE_FILTERS,
  }),
  history,
  "church-documents": churchDocuments,
  devotions: smallSection({
    key: "devotions",
    titleKey: "nav.devotions",
    path: "/devotions",
    type: "DEVOTION",
  }),
  novenas: smallSection({
    key: "novenas",
    titleKey: "nav.novenas",
    path: "/novenas",
    type: "NOVENA",
  }),
};

/** The catalog (§4.1): every section with its filters and counts. */
export async function catalog(locale: Locale) {
  const t = createTranslator(locale);
  const sections = await Promise.all(
    SECTION_KEYS.map(async (key) => {
      const def = SECTIONS[key];
      const [filters, count] = await Promise.all([def.filters(locale), def.count()]);
      const title = t(def.titleKey);
      return {
        key,
        title: title === def.titleKey ? key : title,
        url: absoluteUrl(def.path),
        types: key === "history" ? ["history-event", "church-document"] : def.types.map(apiTypeOf),
        count,
        searchable: true,
        defaultFilter: def.defaultFilter,
        filters,
      };
    }),
  );
  return { sections };
}

export type { ApiType };
