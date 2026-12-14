/**
 * Public-facing data access — reads from the PublishedContent table
 * written by the checklist-first worker.
 *
 * Every public page on the site goes through these helpers; there is no
 * other path from the database to the public site.
 */

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ChecklistContentType } from "@prisma/client";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { withoutCutBracket } from "@/lib/content-shared/brackets";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";
import { shownLine } from "@/lib/content-shared/stored-line";
import {
  OLD_TESTAMENT_BEFORE_YEAR,
  OLD_TESTAMENT_SAINTS,
  SAINT_DISPLAY_RANK,
  SAINT_DUPLICATE_OF,
  compareSaintsChronologically,
  saintCardDetails,
  type SaintCardDetails,
} from "@/lib/content-shared/saints";
import { accentBlindPattern, parishDisplayName } from "@/lib/content-shared/parish";
import { confirmedParishFields, publicParishDetails } from "@/lib/content-shared/parish-confirmed";
import { categorizePrayer, prayerCategoryLabel } from "@/lib/content-shared/prayer-categories";
import { MAX_PAGE_NUMBER } from "@/lib/content-shared/list-page";
import {
  MAX_QUERY_WORDS,
  normalizeSearchText,
  parseSearchQuery,
} from "@/lib/content-shared/list-search";
import {
  BLESSED_THINGS,
  givenNameWords,
  holdsWords,
  nameWords,
  titleMatchTier,
  titleOpensWith,
} from "@/lib/content-shared/search-match";
import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { MEMO_TTL, memo } from "@/lib/cache/memo";

import {
  FOLD_FROM,
  FOLD_TO,
  exactTitlePattern,
  FOLD_PAIRS,
  patternWords,
  exactParishPattern,
  phraseTitlePattern,
  startsTitlePattern,
} from "./search-patterns";

export interface PublishedItem {
  id: string;
  checklistItemId: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  /** One-line descriptive subtitle (stored, or generated as a fallback). */
  subtitle: string;
  payload: Record<string, unknown>;
  authorityLevel: string;
  version: number;
  publishedAt: Date | null;
  /**
   * The indexed feast columns, which the lists, the feast-day pages and search read. A
   * page shows the feast from these too, so it cannot disagree with the list that led
   * to it when an older payload still holds another date.
   */
  feastMonth?: number | null;
  feastDayOfMonth?: number | null;
}

/** A row's title as a reader sees it: a church's may hold the raw list of its names. */
function readerTitle(row: { contentType: ChecklistContentType; title: string }): string {
  return row.contentType === "PARISH" ? parishDisplayName(row.title) : row.title;
}

/**
 * The line kept with an entry, as it is read. One derived while a saint's patronages were still
 * cut inside their brackets ("patron of Chastity (warfare against the flesh · Feast April 1")
 * loses the half bracket here; the worker derives the line again in its own time.
 */
function storedLine(subtitle: string): string {
  if (withoutCutBracket(subtitle) === subtitle) return subtitle;
  return subtitle.split(" · ").map(withoutCutBracket).filter(Boolean).join(" · ");
}

function deserialize(
  row: Awaited<ReturnType<typeof prisma.publishedContent.findFirst>>,
): PublishedItem | null {
  if (!row) return null;
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const { subtitle } = row as { subtitle?: string | null };
  return {
    id: row.id,
    checklistItemId: row.checklistItemId,
    contentType: row.contentType,
    slug: row.slug,
    title: readerTitle(row),
    subtitle:
      subtitle != null
        ? storedLine(subtitle)
        : generateContentSubtitle({
            contentType: row.contentType,
            contentSubtype: (payload.contentSubtype as string | null) ?? null,
            title: row.title,
            fields: payload,
          }),
    payload,
    authorityLevel: row.authorityLevel,
    version: row.version,
    publishedAt: row.publishedAt,
    feastMonth: (row as { feastMonth?: number | null }).feastMonth ?? null,
    feastDayOfMonth: (row as { feastDayOfMonth?: number | null }).feastDayOfMonth ?? null,
  };
}

/**
 * Every published row of a content type, payloads included.
 *
 * Correct but unbounded, so it belongs only to the small types (the seven
 * sacraments, the rites, the doctors). Anything that grows — saints, parishes,
 * prayers — must use `listPublishedPage` instead: this one materialises the
 * whole type and its JSON on every request. It is deliberately NOT capped,
 * because silently truncating a listing would hide published content; the
 * callers move to the paged helper instead.
 */
export async function listPublished(contentType: ChecklistContentType): Promise<PublishedItem[]> {
  // Memoised, because thirteen `force-dynamic` list pages call this on EVERY
  // request and none of them was cached: /prayers loaded every published
  // prayer's full body and translations per visitor just to build filter chips
  // and slice one page. The 60 s list TTL is the same tier the sitemap and
  // suggestion paths already use, and the publish path flushes the memo.
  return memo(`published:list:${contentType}`, MEMO_TTL.list, async () => {
    const rows = await prisma.publishedContent.findMany({
      where: { contentType, isPublished: true },
      orderBy: { title: "asc" },
    });
    return rows.map((row) => deserialize(row)!).filter(Boolean);
  });
}

export async function getPublishedBySlug(
  contentType: ChecklistContentType,
  slug: string,
): Promise<PublishedItem | null> {
  const row = await prisma.publishedContent.findFirst({
    where: { contentType, slug, isPublished: true },
  });
  return deserialize(row);
}

/**
 * Several published items of one type, by slug, in ONE query — returned in the
 * order the slugs were given, with unknown or unpublished slugs dropped and
 * duplicates collapsed. The pages that list a set of prayers (a guide's, a
 * novena's, a devotion's) used to issue one query per prayer.
 *
 * Memoised on the list tier: the same handful of sets (the Rosary's prayers,
 * the building-block prayers every prayer page checks) is requested on every
 * view, and the publish path flushes the memo.
 */
export async function listPublishedBySlugs(
  contentType: ChecklistContentType,
  slugs: ReadonlyArray<string>,
): Promise<PublishedItem[]> {
  const wanted = [...new Set(slugs.filter((s) => typeof s === "string" && s.trim()))];
  if (wanted.length === 0) return [];
  const items = await memo(
    `published:by-slugs:${contentType}:${wanted.join(",")}`,
    MEMO_TTL.list,
    async () => {
      const rows = await prisma.publishedContent.findMany({
        where: { contentType, slug: { in: wanted }, isPublished: true },
      });
      return rows.map((row) => deserialize(row)!).filter(Boolean);
    },
  );
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  return wanted.map((slug) => bySlug.get(slug)).filter((i): i is PublishedItem => i != null);
}

/**
 * Resolve a published item by slug across several candidate content types, in
 * order — used by the routes that serve more than one type from one path
 * (Our Lady = Marian title or apparition; Liturgy & History = liturgical entry
 * or church document). Returns the first match, or null.
 */
export async function getAnyPublishedBySlug(
  slug: string,
  contentTypes: ChecklistContentType[],
): Promise<PublishedItem | null> {
  for (const contentType of contentTypes) {
    const item = await getPublishedBySlug(contentType, slug);
    if (item) return item;
  }
  return null;
}

/** Short, human label per content type for the share-card "VIA FIDEI · …" line. */
const CONTENT_TYPE_LABEL: Record<ChecklistContentType, string> = {
  PRAYER: "Prayer",
  SAINT: "Saint",
  APPARITION: "Apparition",
  MARIAN_TITLE: "Our Lady",
  POPE: "Pope",
  DOCTOR: "Doctor of the Church",
  PARISH: "Parish",
  DEVOTION: "Devotion",
  NOVENA: "Novena",
  GUIDE: "Guide",
  SACRAMENT: "Sacrament",
  LITURGICAL: "Liturgy",
  CHURCH_DOCUMENT: "Church Document",
  RITE: "Rite",
  SPIRITUAL_PRACTICE: "Spiritual Life",
};

/**
 * Human label for a content type — the one place raw enum values ("MARIAN_TITLE",
 * "CHURCH_DOCUMENT") are turned into words. Search results, share cards and
 * detail-page eyebrows all read from here so they can never print the enum.
 * `subtype` refines the label where the type alone is not the whole story
 * (a PRAYER whose prayerType is "litany" is a Litany).
 */
export function contentTypeLabel(
  contentType: ChecklistContentType,
  subtype?: string | null,
): string {
  if (contentType === "PRAYER" && subtype === "litany") return "Litany";
  return CONTENT_TYPE_LABEL[contentType] ?? "Via Fidei";
}

/** The label shown on the share image — litanies (PRAYER + prayerType "litany") read "Litany". */
function shareTypeLabel(item: PublishedItem): string {
  return contentTypeLabel(
    item.contentType,
    typeof item.payload.prayerType === "string" ? item.payload.prayerType : null,
  );
}

/**
 * The branded share-image URL for a content card: the Via Fidei crucifix mark
 * with the item's own title rendered in it (see `app/api/og`). Relative so Next
 * resolves it against `metadataBase` (the canonical domain) in the meta tag.
 */
export function shareImageUrl(title: string, typeLabel: string): string {
  const q = new URLSearchParams({ title, type: typeLabel });
  return `/api/og?${q.toString()}`;
}

/**
 * Build per-page share/SEO metadata for a published content card, so that a
 * shared link unfurls with the card's own title and summary, a branded share
 * image (the crucifix mark with the item's title in it), and the site favicon /
 * Open Graph defaults inherited from the root layout — rather than the generic
 * site title and the browser's default page icon. A missing item is the page's
 * not-found state: metadata goes out with the first bytes, so this is what gives the
 * response a not-found title and noindex. The 404 status itself comes from the
 * route's [slug]/layout.tsx (detail-gate.ts), which runs before loading.tsx streams.
 */
export function buildPublishedMetadata(item: PublishedItem | null): Metadata {
  if (!item) notFound();
  const rawSummary =
    typeof item.payload.summary === "string" && item.payload.summary.trim()
      ? item.payload.summary.trim()
      : shownLine(item.subtitle) || item.title;
  const description = rawSummary.length > 200 ? `${rawSummary.slice(0, 197)}…` : rawSummary;
  const image = shareImageUrl(item.title, shareTypeLabel(item));
  return {
    title: item.title,
    description,
    openGraph: {
      title: `${item.title} · Via Fidei`,
      description,
      type: "article",
      images: [{ url: image, width: 1200, height: 630, alt: item.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${item.title} · Via Fidei`,
      description,
      images: [image],
    },
  };
}

export async function listAllPublishedSlugs(contentType: ChecklistContentType): Promise<string[]> {
  const rows = await prisma.publishedContent.findMany({
    where: { contentType, isPublished: true },
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
}

export async function countPublished(): Promise<Record<ChecklistContentType, number>> {
  const rows = await prisma.publishedContent.groupBy({
    by: ["contentType"],
    where: { isPublished: true },
    _count: true,
  });
  const out: Partial<Record<ChecklistContentType, number>> = {};
  for (const row of rows) {
    out[row.contentType] = row._count;
  }
  return out as Record<ChecklistContentType, number>;
}

/** Content type → the header search-suggestion group it appears under. */
const CONTENT_TYPE_TO_SUGGEST_GROUP: Record<ChecklistContentType, string> = {
  PRAYER: "prayers",
  SAINT: "saints",
  APPARITION: "apparitions",
  MARIAN_TITLE: "apparitions",
  POPE: "popes",
  DOCTOR: "doctors",
  PARISH: "parishes",
  DEVOTION: "devotions",
  NOVENA: "novenas",
  GUIDE: "guides",
  SACRAMENT: "sacraments",
  LITURGICAL: "liturgy",
  CHURCH_DOCUMENT: "documents",
  RITE: "rites",
  SPIRITUAL_PRACTICE: "spiritualLife",
};

export interface SearchSuggestion {
  group: string;
  id: string;
  slug: string;
  label: string;
  /** Second line for the dropdown ("Bishop, Doctor of the Church"). */
  subtitle: string;
  /** Human content-type label for the row. */
  typeLabel: string;
  /** Canonical public path, so the dropdown does not rebuild routes itself. */
  href: string;
  /**
   * An exact match of the site's own pages (tier 0): the dropdown shows these first,
   * under one heading of their own, as the /search page does.
   */
  exact: boolean;
}

/* -------------------------------------------------------------------------
 * Paged, projected reads
 *
 * `listPublished` loads an entire content type with full JSON payloads. That
 * is fine for the small types (seven sacraments, sixteen rites) and ruinous
 * for the large ones: /saints, /parishes and the homepage each pulled every
 * row of their type on every request, deserialised it, then showed thirty.
 * The helpers below page and project in SQL instead, using the indexed
 * columns migration 0054 derives from the payload.
 * ---------------------------------------------------------------------- */

/** Projection returned by the list pages — never the payload. */
export interface PublishedListItem {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  subtitle: string;
  /** Indexed classification used by the filter chips (saintType, kind, …). */
  subtype: string | null;
  /** Canonical public path for this row (`/saints/agnes-of-rome`). */
  href: string;
}

export interface PublishedPage<T> {
  items: T[];
  total: number;
  /** 1-based. */
  page: number;
  pageSize: number;
  pageCount: number;
}

/**
 * How a list page is ordered:
 *   - `title`         alphabetical (the historical default)
 *   - `chronological` earliest first via the indexed `sortYear` column
 *   - `feast`         calendar order via the indexed feast columns
 *   - `saints`        the saint list's own order (`orderSqlFor`), one record per person
 */
export type PublishedOrder = "title" | "chronological" | "feast" | "saints";

export const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;

function clampPage(page: number | undefined): number {
  const n = Math.trunc(Number(page ?? 1));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_PAGE_NUMBER) : 1;
}

/**
 * A list read at the page a link asked for, or at its last page when the list ends
 * before it. A stale or hand-made `?page=` then shows the last page, as the lists
 * paged in memory do, and not an empty list saying there is nothing here at all.
 * The second read happens only for a page past the end, so a normal page costs one.
 */
async function readUpToLastPage<T>(
  page: number,
  read: (page: number) => Promise<PublishedPage<T>>,
): Promise<PublishedPage<T>> {
  const result = await read(page);
  return result.total > 0 && page > result.pageCount ? read(result.pageCount) : result;
}

function clampPageSize(size: number | undefined): number {
  const n = Math.trunc(Number(size ?? DEFAULT_PAGE_SIZE));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_PAGE_SIZE;
  return Math.min(n, MAX_PAGE_SIZE);
}

/**
 * Subtitle for a projected row. Every row written since migration 0047 stores
 * one; the generator is kept as a fallback for older rows, driven by the
 * indexed `subtype` column rather than by loading the payload.
 */
function projectedSubtitle(row: {
  contentType: ChecklistContentType;
  title: string;
  subtitle: string | null;
  subtype: string | null;
}): string {
  if (row.subtitle && row.subtitle.trim()) return storedLine(row.subtitle.trim());
  return generateContentSubtitle({
    contentType: row.contentType,
    contentSubtype: row.subtype,
    title: row.title,
    fields: {},
  });
}

const LIST_SELECT = {
  id: true,
  contentType: true,
  slug: true,
  title: true,
  subtitle: true,
  subtype: true,
} as const;

function toListItem(row: {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  subtitle: string | null;
  subtype: string | null;
}): PublishedListItem {
  return {
    id: row.id,
    contentType: row.contentType,
    slug: row.slug,
    title: row.title,
    subtitle: projectedSubtitle(row),
    subtype: row.subtype,
    href: publicRouteFor(row.contentType, row.slug).slugPath,
  };
}

/**
 * The id comes last in every order: rows alike in the rest keep one order from page to page,
 * so no page repeats one and leaves out another.
 */
function orderByFor(order: PublishedOrder): Prisma.PublishedContentOrderByWithRelationInput[] {
  switch (order) {
    case "chronological":
    case "saints": // Which Prisma cannot express: its rows are read in raw SQL.
      // Undated rows sort last rather than first — Postgres orders NULLs last
      // for ASC by default, but we say so explicitly so the plan is stable.
      return [{ sortYear: { sort: "asc", nulls: "last" } }, { title: "asc" }, { id: "asc" }];
    case "feast":
      return [
        { feastMonth: { sort: "asc", nulls: "last" } },
        { feastDayOfMonth: { sort: "asc", nulls: "last" } },
        { title: "asc" },
        { id: "asc" },
      ];
    default:
      return [{ title: "asc" }, { id: "asc" }];
  }
}

/**
 * One page of a content type, projected and ordered in SQL.
 *
 * `subtype` accepts one value or several (the filter chips map to more than
 * one stored value for some types). Passing `null`/undefined means "no filter".
 * The count is a separate indexed COUNT so the caller can render real,
 * crawlable page links instead of paginating in the browser.
 *
 * `q` narrows the page to the rows of this type that match a search (see
 * `searchPublishedTypePage`), best match first; the subtype filter and the
 * paging still apply.
 */
export async function listPublishedPage(
  contentType: ChecklistContentType,
  opts: {
    page?: number;
    pageSize?: number;
    subtype?: string | ReadonlyArray<string> | null;
    order?: PublishedOrder;
    q?: string | null;
  } = {},
): Promise<PublishedPage<PublishedListItem>> {
  const pageSize = clampPageSize(opts.pageSize);
  const order = opts.order ?? "title";
  const subtypes =
    opts.subtype == null ? null : Array.isArray(opts.subtype) ? [...opts.subtype] : [opts.subtype];
  const q = parseSearchQuery(opts.q);

  return readUpToLastPage(clampPage(opts.page), async (page) => {
    if (q) return searchPublishedTypePage(contentType, { page, pageSize, subtypes, order, q });
    if (order === "saints") return saintOrderPage(contentType, { page, pageSize, subtypes });

    const where: Prisma.PublishedContentWhereInput = {
      contentType,
      isPublished: true,
      ...(subtypes && subtypes.length > 0 ? { subtype: { in: subtypes as string[] } } : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.publishedContent.count({ where }),
      prisma.publishedContent.findMany({
        where,
        select: LIST_SELECT,
        orderBy: orderByFor(order),
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    return { items: rows.map(toListItem), total, page, pageSize, pageCount };
  });
}

/** `ORDER BY` text for a list order, for the raw-SQL search path. */
function orderSqlFor(order: PublishedOrder): Prisma.Sql {
  switch (order) {
    case "chronological":
      return Prisma.sql`"sortYear" ASC NULLS LAST, "title" ASC, "id" ASC`;
    case "feast":
      return Prisma.sql`"feastMonth" ASC NULLS LAST, "feastDayOfMonth" ASC NULLS LAST, "title" ASC, "id" ASC`;
    case "saints":
      // Those the list names, in its order; then everyone else by year, the
      // undated last; then the Old Testament, named ones first. Needs
      // `saintRankJoin`. The slug settles a tie, so an offset never repeats a row.
      return Prisma.sql`
        CASE
          WHEN "listRank" < ${OLD_TESTAMENT_RANK} THEN 0
          WHEN "listRank" IS NOT NULL OR "sortYear" < ${OLD_TESTAMENT_BEFORE_YEAR} THEN 2
          ELSE 1
        END,
        "listRank" ASC NULLS LAST,
        "sortYear" ASC NULLS LAST,
        "title" ASC,
        "slug" ASC`;
    default:
      return Prisma.sql`"title" ASC, "id" ASC`;
  }
}

/** Where the named Old Testament saints start among the list's ranks. */
const OLD_TESTAMENT_RANK = 1_000_000;

const SAINT_RANK_SLUGS = [...SAINT_DISPLAY_RANK.keys(), ...OLD_TESTAMENT_SAINTS];
const SAINT_RANK_VALUES = [
  ...SAINT_DISPLAY_RANK.values(),
  ...OLD_TESTAMENT_SAINTS.map((_, index) => OLD_TESTAMENT_RANK + index),
];

/**
 * The join that gives each row its `listRank`. A hash join against a few hundred
 * ranks, where `array_position` would compare every saint to every rank.
 */
function saintRankJoin(): Prisma.Sql {
  return Prisma.sql`LEFT JOIN unnest(${SAINT_RANK_SLUGS}::text[], ${SAINT_RANK_VALUES}::int[])
    AS "saintRank"("rankSlug", "listRank") ON "saintRank"."rankSlug" = "slug"`;
}

/**
 * The records a reader is not shown because the same person has a better one live:
 * not in the saint list, on a feast, in search or in the sitemap. Only a duplicate
 * whose canonical record is published is hidden, so a saint can never vanish.
 * Fail-open: a failed read hides nothing.
 */
function liveSaintDuplicates(): Promise<{
  slugs: string[];
  names: Array<{ name: string; canonical: string }>;
}> {
  return memo("saints:hidden-duplicates", MEMO_TTL.list, async () => {
    try {
      const rows = await prisma.publishedContent.findMany({
        where: {
          contentType: "SAINT",
          isPublished: true,
          slug: { in: [...Object.keys(SAINT_DUPLICATE_OF), ...Object.values(SAINT_DUPLICATE_OF)] },
        },
        select: { slug: true, title: true },
      });
      const live = new Set(rows.map((row) => row.slug));
      return {
        slugs: Object.keys(SAINT_DUPLICATE_OF).filter((slug) =>
          live.has(SAINT_DUPLICATE_OF[slug]!),
        ),
        names: rows.flatMap(({ slug, title }) => {
          const canonical = SAINT_DUPLICATE_OF[slug];
          return canonical && live.has(canonical) ? [{ name: title, canonical }] : [];
        }),
      };
    } catch {
      return { slugs: [], names: [] };
    }
  });
}

export async function hiddenDuplicateSaints(): Promise<string[]> {
  return (await liveSaintDuplicates()).slugs;
}

/** Whether a name holds the words typed, the last perhaps still being typed. */
function nameAnswers(name: string, query: string): boolean {
  const nameWords = normalizeSearchText(name).split(" ");
  const typed = normalizeSearchText(query).split(" ").filter(Boolean);
  return (
    typed.length > 0 &&
    typed.every((word, i) =>
      nameWords.some((w) => (i === typed.length - 1 ? w.startsWith(word) : w === word)),
    )
  );
}

/**
 * The saints the saint list names, each with the name it is known by (`givenNameWords`),
 * in the list's order. Read again every ten minutes. Fail-open: a failed read names none.
 */
function namedSaintNames(): Promise<Array<{ slug: string; name: string[] }>> {
  return memo("search:named-saint-names", MEMO_TTL.daily, async () => {
    try {
      const rows = await prisma.publishedContent.findMany({
        where: {
          contentType: "SAINT",
          isPublished: true,
          slug: { in: [...SAINT_DISPLAY_RANK.keys()] },
        },
        select: { slug: true, title: true },
      });
      return rows
        .flatMap((row) => {
          const rank = SAINT_DISPLAY_RANK.get(row.slug);
          return rank === undefined
            ? []
            : [{ slug: row.slug, rank, name: givenNameWords(row.title) }];
        })
        .sort((a, b) => a.rank - b.rank)
        .map(({ slug, name }) => ({ slug, name }));
    } catch {
      return [];
    }
  });
}

/**
 * The saint a name typed means, where the saint list names one by it: the first saint
 * of the list, in its order, whose name as known (`givenNameWords`) holds the words
 * whole. "benedict" is Saint Benedict of Nursia, "mark" Saint Mark the Evangelist,
 * "francis" Saint Francis of Assisi, "john" John the Evangelist, "mary" the Blessed
 * Virgin Mary, "teresa" Mother Teresa. That saint counts as an exact match, and leads
 * the other exact ones: by the title alone "benedict" opened on a bare "Benedict" (d. 732),
 * "mark" on Pope Mark and "francis" on Pope Francis. Never a word of an epithet ("the
 * apostle" names no one saint), nor a word still being typed ("mar").
 */
async function famousSaintFor(query: string): Promise<string | null> {
  const name = nameOfSaintWords(patternWords(query));
  if (name.length === 0) return null;
  const saints = await namedSaintNames();
  return saints.find((saint) => holdsWords(saint.name, name))?.slug ?? null;
}

/**
 * What a search must know of the saints published twice. The hidden records stay out,
 * but their names still lead to the saint: a reader who knows Saint Damien of Molokai as
 * "Father Damien" must find him, though only the hidden record says so. A search for a
 * hidden record's whole name leads with the saint, as it would have led with the record.
 * `exactlyNamed` also holds the saint the name typed means (`famousSaintFor`).
 */
async function saintDuplicatesFor(query: string): Promise<{
  hidden: readonly string[];
  named: readonly string[];
  exactlyNamed: readonly string[];
}> {
  const [{ slugs, names }, famous] = await Promise.all([
    liveSaintDuplicates(),
    famousSaintFor(query),
  ]);
  const answering = names.filter(({ name }) => nameAnswers(name, query));
  const exact = normalizeSearchText(query);
  return {
    hidden: slugs,
    named: answering.map(({ canonical }) => canonical),
    exactlyNamed: [
      ...answering
        .filter(({ name }) => normalizeSearchText(name) === exact)
        .map(({ canonical }) => canonical),
      ...(famous ? [famous] : []),
    ],
  };
}

type SaintDuplicates = Awaited<ReturnType<typeof saintDuplicatesFor>>;

/** The row is a saint, one of these. */
function isSaintAmong(slugs: readonly string[]): Prisma.Sql {
  return Prisma.sql`("contentType" = 'SAINT'::"ChecklistContentType" AND "slug" = ANY(${[...slugs]}::text[]))`;
}

/** One page of rows in the saint list's order, with the true count of the filter. */
async function saintOrderRows(
  filters: Prisma.Sql[],
  opts: { page: number; pageSize: number },
): Promise<PublishedPage<PublishedListItem>> {
  const { page, pageSize } = opts;
  const hidden = await hiddenDuplicateSaints();
  const where = Prisma.join([...filters, Prisma.sql`"slug" <> ALL(${hidden}::text[])`], " AND ");
  const [countRows, rows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: bigint }>>(
      Prisma.sql`SELECT count(*)::bigint AS total FROM "PublishedContent" WHERE ${where}`,
    ),
    prisma.$queryRaw<SearchRow[]>(
      Prisma.sql`SELECT ${SEARCH_COLUMNS}
                 FROM "PublishedContent" ${saintRankJoin()}
                 WHERE ${where}
                 ORDER BY ${orderSqlFor("saints")}
                 LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    ),
  ]);
  const total = Number(countRows[0]?.total ?? 0);
  return {
    items: rows.map(toListItem),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** The saint list with no search: every published record of the type and filter. */
function saintOrderPage(
  contentType: ChecklistContentType,
  opts: { page: number; pageSize: number; subtypes: string[] | null },
): Promise<PublishedPage<PublishedListItem>> {
  const filters: Prisma.Sql[] = [
    Prisma.sql`"contentType" = ${contentType}::"ChecklistContentType"`,
    Prisma.sql`"isPublished"`,
  ];
  if (opts.subtypes && opts.subtypes.length > 0) {
    filters.push(Prisma.sql`"subtype" = ANY(${opts.subtypes})`);
  }
  return saintOrderRows(filters, opts);
}

/** A user's text made literal inside a LIKE pattern. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** "Saint" and "St." are one word in a title: either finds both. */
const SAINT_TSQUERY: Readonly<Record<string, string>> = {
  saint: "(saint | st)",
  st: "(saint | st)",
  saints: "(saints | sts)",
  sts: "(saints | sts)",
};

/**
 * A list-page query as `to_tsquery` text: every word required, every word
 * prefix-matched (a list is filtered as the reader types whole or partial
 * words: "fran assisi" finds Francis of Assisi), and "saint"/"st" as one
 * word. Words are letters and digits only, which is what makes interpolating
 * them into to_tsquery safe. An apostrophe joins rather than splits ("Peter's"
 * is one word, which English stemming reads as "peter").
 */
export function toListTsQueryText(query: string): string {
  const tokens = query
    .replace(/['’ʼ`]/g, "")
    .replace(/[-_/]+/g, " ")
    .match(/[\p{L}\p{N}]+/gu);
  if (!tokens || tokens.length === 0) return "";
  return tokens
    .slice(0, MAX_QUERY_WORDS)
    .map((token) => {
      const saint = SAINT_TSQUERY[token.toLowerCase()];
      if (saint) return saint;
      const plain = plainToken(token);
      return plain ? `(${token}:* | ${plain}:*)` : `${token}:*`;
    })
    .join(" & ");
}

/**
 * A word typed with accents, without them ("fátima" → "fatima"), so a search for it
 * also finds the titles that write it plain; null when it has none to drop. Letters
 * only, which keeps it safe inside to_tsquery.
 */
function plainToken(token: string): string | null {
  const plain = normalizeSearchText(token).replace(/[^a-z0-9]/g, "");
  return plain && plain !== token.toLowerCase() ? plain : null;
}

/**
 * How a search reads the start of what was typed: "none" every word whole (the results
 * page), "last" the last word perhaps still being typed (the header's suggestions),
 * "every" any word perhaps the start of one (a list narrowing as the reader types).
 */
type PartialWords = "none" | "last" | "every";

/** The folding pair as SQL text: constants of search-patterns.ts, quoted, never anything typed. */
const FOLD_FROM_SQL = Prisma.raw(`'${FOLD_FROM.replaceAll("'", "''")}'`);
const FOLD_TO_SQL = Prisma.raw(`'${FOLD_TO.replaceAll("'", "''")}'`);

/**
 * A text as search-match.ts reads it, in SQL: lower case, accents and apostrophes gone,
 * every other mark one space, with a space at each end, so that a word is found by the
 * spaces around it (" st josephs church "). Most titles are plain ASCII, and for those
 * lowering is enough: `translate` looks each letter up in a list of five hundred, which
 * over the tens of thousands of rows a broad search finds costs seconds.
 */
function foldedSql(text: Prisma.Sql): Prisma.Sql {
  // A letter that stands for two ("Æ" is "ae"), after the one-for-one fold.
  const folded = FOLD_PAIRS.reduce(
    (inner, [from, to]) =>
      Prisma.sql`replace(${inner}, ${Prisma.raw(`'${from}'`)}, ${Prisma.raw(`'${to}'`)})`,
    Prisma.sql`translate(lower(${text}), ${FOLD_FROM_SQL}, ${FOLD_TO_SQL})`,
  );
  return Prisma.sql`(' ' || btrim(regexp_replace(
      CASE WHEN octet_length(${text}) = char_length(${text})
        THEN replace(replace(lower(${text}), '''', ''), '\`', '')
        ELSE ${folded} END,
      '[^[:alnum:]]+', ' ', 'g')) || ' ')`;
}

/**
 * Each row's title and subtitle, folded once (`foldedSql`), as "foldedTitle" and
 * "foldedSubtitle". The OFFSET keeps Postgres from folding them again in every
 * expression that reads them.
 */
const FOLDED_JOIN = Prisma.sql`CROSS JOIN LATERAL (
    SELECT ${foldedSql(Prisma.sql`"title"`)} AS "foldedTitle",
           ${foldedSql(Prisma.sql`coalesce("subtitle", '')`)} AS "foldedSubtitle"
    OFFSET 0
  ) AS "folded"`;

/** The ways a folded title may write a query's word: "saint" is also "st". */
function wordForms(word: string): string[] {
  if (word === "saint") return ["saint", "st"];
  if (word === "saints") return ["saints", "sts"];
  return [word];
}

/** The ways a folded title may write the query's words together, at most sixteen. */
function phraseForms(words: readonly string[]): string[] {
  let forms = [""];
  for (const word of words) {
    forms = forms.flatMap((head) => wordForms(word).map((form) => `${head}${form} `));
    forms = forms.slice(0, 16);
  }
  return forms.map((form) => form.trim());
}

/**
 * The ways a folded title may write the query's words together with a plural or
 * possessive on any word, not the last alone ("saint josephs table" for "saint joseph
 * table", as search-match.ts's `sameWord` reads every word), at most thirty-two, those
 * with fewer such endings first.
 */
function phraseFormsWithPlurals(words: readonly string[]): string[] {
  let forms = [""];
  words.forEach((word, i) => {
    const endings = i === words.length - 1 ? [""] : ["", "s"];
    const variants = endings.flatMap((ending) => wordForms(word).map((form) => form + ending));
    forms = forms.flatMap((head) => variants.map((variant) => `${head}${variant} `));
    forms = forms.slice(0, 32);
  });
  return forms.map((form) => form.trim());
}

/**
 * LIKE patterns over a folded text (letters, digits and single spaces, so nothing in
 * them is a wildcard) for the words together: whole, or as a plural or possessive
 * ("joseph" in " st josephs "), or, `partial`, with the last word still being typed.
 * `everyWord` allows the plural or possessive on every word, as the site's own titles
 * are read; the parish directory's two hundred thousand names keep the cheaper check.
 */
function phraseLikes(words: readonly string[], partial: boolean, everyWord = false): string[] {
  const forms = everyWord ? phraseFormsWithPlurals(words) : phraseForms(words);
  return forms.flatMap((form) => (partial ? [`% ${form}%`] : [`% ${form} %`, `% ${form}s %`]));
}

/** Whether a folded column holds the words together (`phraseLikes`). */
function holdsPhraseSql(
  folded: Prisma.Sql,
  words: readonly string[],
  partial: boolean,
  everyWord = false,
) {
  return Prisma.sql`(${folded} LIKE ANY(${phraseLikes(words, partial, everyWord)}::text[]))`;
}

/** Whether a folded column holds each word, in any order; a word perhaps still being typed. */
function holdsEachSql(folded: Prisma.Sql, words: readonly string[], partial: PartialWords) {
  const last = words.length - 1;
  return Prisma.sql`(${Prisma.join(
    words.map((word, i) => {
      const open = partial === "every" || (partial === "last" && i === last);
      return Prisma.sql`${folded} LIKE ANY(${wordForms(word).flatMap((form) =>
        open ? [`% ${form}%`] : [`% ${form} %`, `% ${form}s %`],
      )}::text[])`;
    }),
    " AND ",
  )})`;
}

/**
 * How a row's title holds the query (search-match.ts reads the same way in memory):
 * 0 it is exactly the name typed, 1 the words stand together in it, 2 each word is in
 * it, 3 each word is in the subtitle, 4 the row matched on something else (its text,
 * a patronage, a typo). `exactly` are saints a search for their other name means
 * (`saintDuplicatesFor`), so they count as exact too. Only a row that holds the words
 * meets a regular expression; the folded LIKEs settle the rest cheaply.
 */
function titleTierSql(
  words: readonly string[],
  partial: PartialWords,
  exactly: readonly string[] = [],
): Prisma.Sql {
  if (words.length === 0) return Prisma.sql`4`;
  return Prisma.sql`(CASE
      ${exactly.length > 0 ? Prisma.sql`WHEN ${isSaintAmong(exactly)} THEN 0` : Prisma.empty}
      WHEN ${holdsPhraseSql(Prisma.sql`"foldedTitle"`, words, partial !== "none", true)}
        THEN CASE WHEN "title" ~* ${exactTitlePattern(words)} THEN 0 ELSE 1 END
      WHEN ${holdsEachSql(Prisma.sql`"foldedTitle"`, words, partial)} THEN 2
      WHEN ${holdsEachSql(Prisma.sql`"foldedSubtitle"`, words, partial)} THEN 3
      ELSE 4 END)`;
}

/**
 * 0 when the title holds every word whole, 1 when a word still being typed only starts a
 * longer one ("anne" in "Annemund"). A search of whole words reads each word whole
 * already, so it costs nothing there: only the suggestions and the lists read a word
 * still being typed.
 */
function titleWholeSql(words: readonly string[], partial: PartialWords): Prisma.Sql {
  if (words.length === 0 || partial === "none") return Prisma.sql`0`;
  return Prisma.sql`(CASE WHEN ${holdsEachSql(Prisma.sql`"foldedTitle"`, words, "none")}
    THEN 0 ELSE 1 END)`;
}

/** 0 when the title opens with the words (after an article or an honorific), else 1. */
function titleStartsSql(words: readonly string[], partial: PartialWords): Prisma.Sql {
  if (words.length === 0) return Prisma.sql`1`;
  return Prisma.sql`(CASE WHEN ${holdsPhraseSql(Prisma.sql`"foldedTitle"`, words, partial !== "none", true)}
      AND "title" ~* ${startsTitlePattern(words, partial !== "none")}
    THEN 0 ELSE 1 END)`;
}

/**
 * The parish directory's part of a search, ranked by its names alone, since "church"
 * finds two hundred thousand of them and a pattern over each would cost seconds: 0 the
 * name is what was typed (`exactParishPattern`: "St. Joseph's" for "st joseph"), 1 it
 * holds the words together, 2 each word, 3 the subtitle does, 4 the place or the text.
 * "starts" is 0 for a name that opens with the words.
 */
function parishKeysSql(words: readonly string[], partial: boolean): Prisma.Sql {
  if (words.length === 0) return Prisma.sql`4 AS "tier", 1 AS "starts"`;
  const exact = partial ? null : exactParishPattern(words);
  // A church's name opens with the words, perhaps after "St." or "Blessed", the last
  // perhaps a plural or possessive ("St. Joseph's Church" for "st joseph"); "Blessed"
  // only before a person (search-match.ts BLESSED_THINGS).
  const openings = BLESSED_THINGS.includes(words[0]!)
    ? PARISH_NAME_OPENINGS.filter((opening) => opening !== "blessed ")
    : PARISH_NAME_OPENINGS;
  const opens = phraseForms(words).flatMap((form) =>
    openings.flatMap((opening) =>
      partial ? [` ${opening}${form}%`] : [` ${opening}${form} %`, ` ${opening}${form}s %`],
    ),
  );
  const reading: PartialWords = partial ? "last" : "none";
  return Prisma.sql`(CASE
      ${exact ? Prisma.sql`WHEN "title" ~* ${exact} THEN 0` : Prisma.empty}
      WHEN ${holdsPhraseSql(Prisma.sql`"foldedTitle"`, words, partial)} THEN 1
      WHEN ${holdsEachSql(Prisma.sql`"foldedTitle"`, words, reading)} THEN 2
      WHEN ${holdsEachSql(Prisma.sql`"foldedSubtitle"`, words, reading)} THEN 3
      ELSE 4 END) AS "tier",
    (CASE WHEN "foldedTitle" LIKE ANY(${opens}::text[]) THEN 0 ELSE 1 END) AS "starts"`;
}

/** What a church's name may open with before the name typed: "St Joseph" opens with "joseph". */
const PARISH_NAME_OPENINGS = ["", "the ", "st ", "saint ", "sts ", "saints ", "blessed "];

/**
 * The site's own pages whose title is written with accents, read as a search reads them,
 * for finding "Our Lady of Fátima" by "fatima": the search vector keeps a title's accents,
 * so a word typed without them never meets it there. A few hundred of the site's six
 * thousand titles; read again every ten minutes, and a page published since is still
 * found by its words as written. The parish directory searches its own names however
 * their accents are typed (`listParishPage`). Fail-open: a failed read finds nothing more.
 */
function accentedSiteTitles(): Promise<
  Array<{ id: string; type: ChecklistContentType; words: string }>
> {
  return memo("search:accented-site-titles", MEMO_TTL.daily, async () => {
    try {
      const rows = await prisma.publishedContent.findMany({
        where: { isPublished: true, NOT: { contentType: "PARISH" } },
        select: { id: true, contentType: true, title: true },
      });
      return rows.flatMap((row) => {
        if (/^[\x00-\x7f]*$/.test(row.title)) return [];
        return [
          { id: row.id, type: row.contentType, words: ` ${nameWords(row.title).join(" ")} ` },
        ];
      });
    } catch {
      return [];
    }
  });
}

/**
 * The ids of those accented titles that hold every word of the query (the ranking decides
 * how well each answers), of one type when `type` is given. A word is whole, or its plural
 * or possessive, except where `partial` reads it as perhaps still being typed: the
 * results page and the app search whole words, so "st jos" there found "Saint Josemaría
 * Escrivá" by the start of a word but not Saint Joseph.
 */
async function accentedTitlesHolding(
  words: readonly string[],
  opts: { type?: ChecklistContentType; partial: PartialWords },
): Promise<string[]> {
  if (words.length === 0) return [];
  const titles = await accentedSiteTitles();
  const last = words.length - 1;
  const holds = (title: string, word: string, i: number) => {
    const open = opts.partial === "every" || (opts.partial === "last" && i === last);
    return open
      ? title.includes(` ${word}`)
      : title.includes(` ${word} `) || title.includes(` ${word}s `);
  };
  return titles
    .filter(
      (t) => (!opts.type || t.type === opts.type) && words.every((w, i) => holds(t.words, w, i)),
    )
    .map((t) => t.id);
}

/**
 * The words of a saint's name a query names, a leading "Saint" set aside: "John the
 * Apostle" answers "st john". Empty when nothing is left.
 */
function nameOfSaintWords(words: readonly string[]): string[] {
  return words.length > 1 && (words[0] === "saint" || words[0] === "saints")
    ? words.slice(1)
    : [...words];
}

/**
 * A saint the saint list names, whose name holds the words typed, keeps the list's
 * order among the matches, as the saint list's own search does: "mary" is Our Lady
 * before Mary Magdalene, "john" the Apostle before John Bosco, "abraham" the Patriarch,
 * and all of them before a namesake the list does not name. Only the name counts, not
 * what follows a comma: "Saint Elizabeth, Mother of John the Baptist" is not a John.
 * The row's place in the list, or NULL.
 */
function namedSaintSql(words: readonly string[], partial: boolean): Prisma.Sql {
  const name = nameOfSaintWords(words);
  if (name.length === 0) return Prisma.sql`NULL::int`;
  return Prisma.sql`(CASE WHEN "contentType" = 'SAINT'::"ChecklistContentType"
      AND split_part("title", ',', 1) ~* ${phraseTitlePattern(name, partial)}
    THEN array_position(${SAINT_RANK_SLUGS}::text[], "slug") END)`;
}

/**
 * Among the titles that hold the words, the nearer first: the shorter title, since the
 * words typed are more of it ("rosary": "The Holy Rosary" before "Memorial of Our Lady
 * of the Rosary"). A row found by its text, not its title, is not nearer for that.
 * Reads the `tier` a search's rows carry.
 */
const NEARNESS = Prisma.sql`CASE WHEN "tier" <= 2 THEN length("title") ELSE 0 END`;

/**
 * The order of a search's rows (owner's item 24, "exact matches and relevant results
 * first"): the titles that are exactly what was typed; then the saints the saint list
 * names, in its order; then titles holding the words together, then holding each of
 * them, then subtitles, then the rest, each a title holding the words whole before one
 * where the word still being typed only starts a longer one ("mark": "Mark Ji Tianxiang"
 * before "Marko"), the nearest first, a title opening with the words before one that has
 * them later, and full-text relevance last. The id settles a tie, so one row never shows
 * on two pages and another on none.
 */
const SEARCH_ORDER = Prisma.sql`CASE WHEN "tier" = 0 THEN 0 ELSE 1 END,
  "named" ASC NULLS LAST,
  "tier" ASC,
  "whole" ASC,
  ${NEARNESS} ASC,
  "starts" ASC,
  "rank" DESC,
  "title" ASC,
  "id" ASC`;

/**
 * The rows of one content type that match a list page's search, best first,
 * one page at a time.
 *
 * Indexed path: the weighted search vector (title, subtitle, and the payload
 * prose and facts migration 0055 folds in, a saint's patronages among them),
 * plus any title containing the query as typed and any title holding its words with
 * or without their accents; where nothing answers and pg_trgm exists, a title within
 * typo distance.
 * Rows are ranked as the site search ranks them (`SEARCH_ORDER`): the exact title
 * first, then, in the saint list, the saints it names in its order, then titles
 * holding the words, the nearest first; ties keep the list's own order.
 *
 * Fallback (no search vector, or a query the database refuses): every word
 * must appear in the title or subtitle, in the list's own order.
 */
async function searchPublishedTypePage(
  contentType: ChecklistContentType,
  opts: {
    page: number;
    pageSize: number;
    subtypes: string[] | null;
    order: PublishedOrder;
    q: string;
  },
): Promise<PublishedPage<PublishedListItem>> {
  const { page, pageSize, subtypes, order, q } = opts;
  const offset = (page - 1) * pageSize;
  const caps = await searchCapabilities();

  if (caps.vector) {
    try {
      const tsquery = Prisma.sql`to_tsquery('english', ${toListTsQueryText(q)})`;
      const contains = `%${escapeLike(q)}%`;
      const words = patternWords(q);
      const accented = await accentedTitlesHolding(words, { type: contentType, partial: "every" });
      // A search of the saint list shows each person once, as the list does.
      const saints = order === "saints";
      const duplicates = saints ? await saintDuplicatesFor(q) : null;
      const filters: Prisma.Sql[] = [
        Prisma.sql`"contentType" = ${contentType}::"ChecklistContentType"`,
        Prisma.sql`"isPublished"`,
      ];
      if (subtypes && subtypes.length > 0) filters.push(Prisma.sql`"subtype" = ANY(${subtypes})`);
      if (duplicates) filters.push(Prisma.sql`"slug" <> ALL(${[...duplicates.hidden]}::text[])`);
      const matching = Prisma.sql`("searchVector" @@ ${tsquery} OR "title" ILIKE ${contains}${
        accented.length > 0 ? Prisma.sql` OR "id" = ANY(${accented}::text[])` : Prisma.empty
      }${duplicates ? Prisma.sql` OR ${isSaintAmong(duplicates.named)}` : Prisma.empty})`;
      const count = async (where: Prisma.Sql) =>
        Number(
          (
            await prisma.$queryRaw<Array<{ total: bigint }>>(
              Prisma.sql`SELECT count(*)::bigint AS total FROM "PublishedContent" WHERE ${where}`,
            )
          )[0]?.total ?? 0,
        );
      let where = Prisma.join([...filters, matching], " AND ");
      let total = await count(where);
      // A title merely like what was typed is a typo's answer, sought only when nothing
      // else answers ("aquinis"): as one more match it filled a search with unrelated
      // names.
      const typo = total === 0 && caps.trigram;
      if (typo) {
        where = Prisma.join([...filters, Prisma.sql`${q} <% "title"`], " AND ");
        total = await count(where);
      }
      const rank = typo
        ? Prisma.sql`word_similarity(${q}, "title") + similarity(${q}, "title")`
        : Prisma.sql`ts_rank_cd("searchVector", ${tsquery})`;
      // "Mary" means Our Lady before it means Mary of Clopas, and "John" the Apostle
      // before John I of Milan: a saint the list names, whose name has the words typed,
      // keeps her place in the list ahead of the closest match (the Old Testament's
      // named saints keep theirs at the end of the list). A name holding the words whole
      // comes first; one where the last word only starts a longer name ("clare" in
      // "Anthony Mary Claret") comes after every title holding the words whole ("Clare of
      // Montefalco"), so a word still being typed ("fran") still opens on the list's own
      // Francis.
      const name = nameOfSaintWords(words);
      const namedBy = (partial: boolean) =>
        saints && name.length > 0
          ? Prisma.sql`CASE WHEN "listRank" < ${OLD_TESTAMENT_RANK}
              AND split_part("title", ',', 1) ~* ${phraseTitlePattern(name, partial)}
              THEN "listRank" END`
          : Prisma.sql`NULL::int`;
      const rows =
        total === 0
          ? []
          : await prisma.$queryRaw<SearchRow[]>(
              Prisma.sql`SELECT * FROM (
                       SELECT ${SEARCH_COLUMNS}, "sortYear", "feastMonth", "feastDayOfMonth",
                              ${saints ? Prisma.sql`"listRank",` : Prisma.empty}
                              ${rank} AS "rank",
                              ${titleTierSql(words, "every", duplicates?.exactlyNamed)} AS "tier",
                              ${titleStartsSql(words, "every")} AS "starts",
                              ${titleWholeSql(words, "every")} AS "whole",
                              ${namedBy(false)} AS "named",
                              ${namedBy(true)} AS "namedStart"
                       FROM "PublishedContent" ${saints ? saintRankJoin() : Prisma.empty} ${FOLDED_JOIN}
                       WHERE ${where}
                     ) AS hit
                     ORDER BY CASE WHEN "tier" = 0 THEN 0 ELSE 1 END, "named" ASC NULLS LAST,
                              "whole" ASC, "namedStart" ASC NULLS LAST,
                              "tier" ASC, ${NEARNESS} ASC, "starts" ASC, "rank" DESC,
                              ${orderSqlFor(order)}
                     LIMIT ${pageSize} OFFSET ${offset}`,
            );
      return {
        items: rows.map(toListItem),
        total,
        page,
        pageSize,
        pageCount: Math.max(1, Math.ceil(total / pageSize)),
      };
    } catch {
      // A half-applied migration or a query to_tsquery refuses must not take
      // the page down: fall through to the plain predicate.
    }
  }

  const words = q.match(/[\p{L}\p{N}]+/gu)?.slice(0, MAX_QUERY_WORDS) ?? [];
  if (order === "saints") {
    const filters: Prisma.Sql[] = [
      Prisma.sql`"contentType" = ${contentType}::"ChecklistContentType"`,
      Prisma.sql`"isPublished"`,
    ];
    if (subtypes && subtypes.length > 0) filters.push(Prisma.sql`"subtype" = ANY(${subtypes})`);
    if (words.length === 0) {
      filters.push(Prisma.sql`FALSE`);
    } else {
      const everyWord = words.map((word) => {
        const like = `%${escapeLike(word)}%`;
        return Prisma.sql`("title" ILIKE ${like} OR "subtitle" ILIKE ${like})`;
      });
      const { named } = await saintDuplicatesFor(q);
      filters.push(
        Prisma.sql`((${Prisma.join(everyWord, " AND ")}) OR "slug" = ANY(${[...named]}::text[]))`,
      );
    }
    return saintOrderRows(filters, { page, pageSize });
  }
  const where: Prisma.PublishedContentWhereInput = {
    contentType,
    isPublished: true,
    ...(subtypes && subtypes.length > 0 ? { subtype: { in: subtypes } } : {}),
    // No words at all ("!!!") matches nothing, as the indexed path does.
    AND:
      words.length > 0
        ? words.map((word) => ({
            OR: [
              { title: { contains: word, mode: "insensitive" as const } },
              { subtitle: { contains: word, mode: "insensitive" as const } },
            ],
          }))
        : [{ id: { in: [] } }],
  };
  const [total, rows] = await Promise.all([
    prisma.publishedContent.count({ where }),
    prisma.publishedContent.findMany({
      where,
      select: LIST_SELECT,
      orderBy: orderByFor(order),
      skip: offset,
      take: pageSize,
    }),
  ]);
  return {
    items: rows.map(toListItem),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/**
 * How many published rows carry each `subtype`, for filter-chip presence.
 * Previously every page asked "does any row match this chip?" by scanning the
 * whole type in JS. Memoised for a minute: chips do not need to be live.
 */
export async function countPublishedBySubtype(
  contentType: ChecklistContentType,
): Promise<Record<string, number>> {
  return memo(`subtype-counts:${contentType}`, MEMO_TTL.list, async () => {
    const rows = await prisma.publishedContent.groupBy({
      by: ["subtype"],
      where: { contentType, isPublished: true },
      _count: { _all: true },
    });
    const out: Record<string, number> = {};
    for (const row of rows) {
      if (row.subtype) out[row.subtype] = row._count._all;
    }
    return out;
  });
}

interface SaintCardRow {
  id: string;
  patronages: unknown;
  patronage: string | null;
  feastDay: string | null;
  feastMonth: number | null;
  feastDayOfMonth: number | null;
}

/**
 * Patronage + feast for the saints on one catalogue page, keyed by id. The page
 * itself comes from `listPublishedPage`, which projects the payload away (the
 * type is heading for 10,000 rows), so a card's two detail lines come from this
 * second, primary-key-bounded query that pulls only those JSON fields — the
 * same projection the parish directory uses — instead of thirty full payloads.
 */
export async function listSaintCardDetails(
  ids: readonly string[],
): Promise<Map<string, SaintCardDetails>> {
  const out = new Map<string, SaintCardDetails>();
  if (ids.length === 0) return out;
  const rows = await prisma.$queryRaw<SaintCardRow[]>(
    Prisma.sql`SELECT "id",
                      payload->'patronages' AS "patronages",
                      payload->>'patronage' AS "patronage",
                      payload->>'feastDay'  AS "feastDay",
                      "feastMonth", "feastDayOfMonth"
                 FROM "PublishedContent"
                WHERE "id" = ANY(${[...ids]})
                  AND "contentType" = 'SAINT'::"ChecklistContentType"`,
  );
  // The same reading the saint's own page applies to its full payload, so the
  // card and the page can never disagree about a patronage or a feast.
  for (const row of rows) out.set(row.id, saintCardDetails(row));
  return out;
}

/**
 * Saints whose feast falls on `month`/`day`, via the indexed feast columns —
 * the homepage's "today" block used to scan every saint and parse every
 * payload for this. Returns the full items (a feast day has tens of saints,
 * not thousands) ordered the way the site orders saints.
 *
 * Fail-open: if the indexed lookup finds nothing we retry once against the
 * legacy `payload.feastDay` string, so a row published before migration 0054
 * (or one whose columns were never backfilled) still shows up on its feast.
 */
export async function listSaintsForFeast(month: number, day: number): Promise<PublishedItem[]> {
  if (!Number.isInteger(month) || month < 1 || month > 12) return [];
  if (!Number.isInteger(day) || day < 1 || day > 31) return [];
  const mmdd = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return memo(`saints-feast:${mmdd}`, MEMO_TTL.daily, async () => {
    let rows = await prisma.publishedContent.findMany({
      where: { contentType: "SAINT", isPublished: true, feastMonth: month, feastDayOfMonth: day },
    });
    if (rows.length === 0) {
      rows = await prisma.publishedContent.findMany({
        where: {
          contentType: "SAINT",
          isPublished: true,
          payload: { path: ["feastDay"], equals: mmdd },
        },
      });
    }
    // The same person is one card, as on the saint list: a duplicate whose better record
    // is live is hidden here too, even when the two records keep different feasts.
    const live = new Set(rows.map((row) => row.slug));
    const hidden = new Set(await hiddenDuplicateSaints());
    return rows
      .filter((row) => !live.has(SAINT_DUPLICATE_OF[row.slug] ?? "") && !hidden.has(row.slug))
      .map((row) => deserialize(row)!)
      .filter(Boolean)
      .sort(compareSaintsChronologically);
  });
}

/* -------------------------------------------------------------------------
 * Parishes
 *
 * The parish directory is the one content type whose goal (200,000 rows)
 * makes "load them all and filter in the browser" impossible. Both helpers
 * below project in SQL and never return more than one screen of rows.
 * ---------------------------------------------------------------------- */

export interface ParishListItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  /** Stored classification: parish, shrine, cathedral, basilica … */
  designation: string;
  /** "123 Main St, Austin, TX" — whatever parts the record has. */
  location: string;
  /** Street address on its own — the card prints the place parts separately. */
  address: string | null;
  /** Postal code, when the record has one; the card places it by country. */
  postalCode: string | null;
  /** Parish website, when the record has one. */
  website: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  /** ISO 3166-1 alpha-2 code, when the record has one. */
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  href: string;
  /** Only set by `listParishesNear`. */
  distanceMiles?: number;
  /** The names of the confirmed details (no sources, no dates); the rest are null above. */
  verifiedFields: string[];
}

type ParishRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  subtype: string | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  postalCode?: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  countryCode?: string | null;
  website: string | null;
  /** payload.verifiedFields: the names of the confirmed details (parish-confirmed.ts). */
  verifiedFields?: unknown;
  distance_miles?: number | null;
};

function toParishItem(raw: ParishRow): ParishListItem {
  // Only confirmed details leave the server (owner item 10): an unconfirmed street,
  // postal code, website or coordinate is withheld here, for every list surface.
  const shown = publicParishDetails(raw as unknown as Record<string, unknown>, raw.verifiedFields);
  const row: ParishRow = {
    ...raw,
    address: shown.address,
    postalCode: shown.postalCode,
    website: shown.website,
    latitude: shown.latitude,
    longitude: shown.longitude,
  };
  const designation = row.subtype ?? "parish";
  const location = [row.address, row.city, row.state]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .join(", ");
  return {
    id: row.id,
    slug: row.slug,
    title: parishDisplayName(row.title),
    subtitle: projectedSubtitle({
      contentType: "PARISH",
      title: row.title,
      subtitle: row.subtitle,
      subtype: row.subtype,
    }),
    designation,
    location,
    address: row.address ?? null,
    postalCode: row.postalCode ?? null,
    website: row.website ?? null,
    city: row.city,
    state: row.state,
    country: row.country,
    countryCode: row.countryCode ?? null,
    latitude: row.latitude,
    longitude: row.longitude,
    href: publicRouteFor("PARISH", row.slug).slugPath,
    verifiedFields: [...confirmedParishFields(raw.verifiedFields)],
    ...(row.distance_miles == null ? {} : { distanceMiles: Number(row.distance_miles) }),
  };
}

/** The projected columns every parish list query returns. */
const PARISH_COLUMNS = Prisma.sql`
  "id", "slug", "title", "subtitle", "subtype", "latitude", "longitude",
  payload->>'address'     AS "address",
  payload->>'postalCode'  AS "postalCode",
  payload->>'city'        AS "city",
  payload->>'state'       AS "state",
  payload->>'country'     AS "country",
  payload->>'countryCode' AS "countryCode",
  payload->>'website'     AS "website",
  payload->'verifiedFields' AS "verifiedFields"
`;

/**
 * The words of a directory search, whichever way the reader's keyboard wrote their
 * accents. A mark stays with its word: Yoruba's "ẹ́" and the vowels of Hindi and Thai
 * are a letter and a mark even when composed, and are not two words.
 */
function parishWords(q: string): string[] {
  return (
    q
      .normalize("NFC")
      .match(/[\p{L}\p{N}\p{M}]+/gu)
      ?.slice(0, MAX_QUERY_WORDS) ?? []
  );
}

/**
 * The parish directory's search predicate.
 *
 * Every word of the query must appear in the parish's name or in its place —
 * the derived `region` column, "Country/State/City", which every parish write
 * keeps in step with the payload — so "st mary chicago" finds St. Mary's in
 * Chicago. A word with a digit in it may also begin the
 * postal code, and the whole query may be a postal code as typed ("SW1A 1AA",
 * "60614-1234"). "Saint" and "St." are one word. Matching runs on columns of the
 * row, never on the payload except for the postal code, and the postal code is read
 * only for a query that has a digit in it. A word matches with or without its accents
 * (`accentBlindPattern`). That is a regular expression where an ILIKE used to be: over
 * 271,000 rows it takes as long as the ILIKE, within the noise of the measure (99 to 133
 * ms against 105 to 127 ms, each the best of eleven), and only nonsense costs more (under
 * a second for forty umlauts in a row). No index was helping, since the place column has
 * none and a word may match either column.
 */
function parishSearchSql(q: string): Prisma.Sql {
  const words = parishWords(q);
  // Only a confirmed postal code is searched: a computed one (Nominatim's "33216" for
  // Blessed Trinity, Jacksonville) matched churches in other countries.
  const postal = Prisma.sql`(CASE WHEN payload->'verifiedFields' @> '["postalCode"]'::jsonb THEN payload->>'postalCode' END)`;
  const wordMatches = words.map((word) => {
    const lower = word.toLowerCase();
    const pattern = accentBlindPattern(word);
    const name =
      lower === "saint" || lower === "st"
        ? // A whole "St" / "Saint", not every name containing the letters s-t.
          Prisma.sql`("title" ILIKE '%saint%' OR "title" ~* '(^|[^[:alpha:]])st([^[:alpha:]]|$)')`
        : Prisma.sql`"title" ~* ${pattern}`;
    const code = /\d/.test(word)
      ? Prisma.sql` OR ${postal} ILIKE ${`${escapeLike(word)}%`}`
      : Prisma.empty;
    return Prisma.sql`(${name} OR "region" ~* ${pattern}${code})`;
  });
  const allWords = wordMatches.length > 0 ? Prisma.join(wordMatches, " AND ") : Prisma.sql`FALSE`;
  if (!/\d/.test(q)) return Prisma.sql`(${allWords})`;
  return Prisma.sql`((${allWords}) OR ${postal} ILIKE ${`${escapeLike(q)}%`})`;
}

/**
 * Which parishes the directory lists and in what order, for a classification filter
 * and/or a search of names, places and postal codes (`parishSearchSql`). Every order
 * ends in "id", so it is total: a page's rows and their order are the same however the
 * page is read. Exported for the test that reads pages both ways.
 */
export function parishDirectorySql(
  opts: {
    q?: string | null;
    /** Classification filter — one designation or several. */
    class?: string | ReadonlyArray<string> | null;
  } = {},
): { where: Prisma.Sql; order: Prisma.Sql } {
  const q = parseSearchQuery(opts.q);
  const classes =
    opts.class == null ? [] : Array.isArray(opts.class) ? [...opts.class] : [String(opts.class)];

  const filters: Prisma.Sql[] = [
    Prisma.sql`"contentType" = 'PARISH'::"ChecklistContentType"`,
    Prisma.sql`"isPublished"`,
  ];
  if (classes.length > 0) filters.push(Prisma.sql`"subtype" = ANY(${classes})`);
  if (q) filters.push(parishSearchSql(q));
  const where = Prisma.join(filters, " AND ");
  // A search lists the parishes whose NAME is what was typed first ("st joseph": every
  // "St. Joseph" and "Saint Joseph"; search-match.ts), then names that open with it
  // ("St. Joseph's", "St. Joseph Catholic Church"), then names holding it later
  // ("Catholic Church of St. Joseph"), then names holding the words in a row as they were
  // typed, and last those that matched on their place or postal code; each group
  // alphabetically. By name match alone, "st joseph" opened on "Baruni St. Joseph
  // Catholic Church" and "our lady of fatima" on "Church of Our Lady of Fatima".
  const nameMatch = parishWords(q).map(accentBlindPattern).join("[^[:alnum:]]+");
  const words = patternWords(q);
  // Many parishes share a name, so the id settles a tie: each page's query orders
  // ties its own way otherwise, and one parish shows on two pages and another on none.
  // The plain directory opens on names in the Latin alphabet, which most readers can
  // read, and every other script follows in its own order: by stored title alone it
  // opened on 36 Korean records, whose names the cards show romanized out of order.
  const order = nameMatch
    ? Prisma.sql`CASE
          ${
            words.length > 0
              ? Prisma.sql`WHEN "title" ~* ${exactTitlePattern(words)} THEN 0
          WHEN "title" ~* ${startsTitlePattern(words, false)} THEN 1
          WHEN "title" ~* ${phraseTitlePattern(words, false)} THEN 2`
              : Prisma.empty
          }
          WHEN "title" ~* ${nameMatch} THEN 3
          ELSE 4 END, "title" ASC, "id" ASC`
    : Prisma.sql`CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END, "title" ASC, "id" ASC`;
  return { where, order };
}

/**
 * One page of the parish directory, filtered by classification and/or a
 * search of names, places and postal codes (`parishSearchSql`). Thirty rows by
 * default: the page used to receive the entire table as client props, which at
 * the directory's target size is tens of megabytes per visitor.
 */
export async function listParishPage(
  opts: {
    page?: number;
    pageSize?: number;
    q?: string | null;
    /** Classification filter — one designation or several. */
    class?: string | ReadonlyArray<string> | null;
  } = {},
): Promise<PublishedPage<ParishListItem>> {
  const pageSize = clampPageSize(opts.pageSize);
  const { where, order } = parishDirectorySql(opts);

  return readUpToLastPage(clampPage(opts.page), async (page) => {
    const [countRows, rows] = await Promise.all([
      prisma.$queryRaw<Array<{ total: bigint }>>(
        Prisma.sql`SELECT count(*)::bigint AS total FROM "PublishedContent" WHERE ${where}`,
      ),
      // The page's ids are chosen first and only then are their rows read, so the
      // directory's index (migration 0199) can choose them for the plain directory at any
      // depth. Ordering the whole rows read and sorted every parish for each deep page.
      // The same total order picks the ids and orders the page's rows.
      prisma.$queryRaw<ParishRow[]>(
        Prisma.sql`SELECT ${PARISH_COLUMNS} FROM "PublishedContent"
                   WHERE "id" IN (SELECT "id" FROM "PublishedContent" WHERE ${where}
                                  ORDER BY ${order}
                                  LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize})
                   ORDER BY ${order}`,
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map(toParishItem),
      total,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
    };
  });
}

/** Miles per degree of latitude — used to size the bounding-box prefilter. */
const MILES_PER_DEGREE_LAT = 69.0;
/** Mean Earth radius in miles, for the haversine ordering. */
const EARTH_RADIUS_MILES = 3958.7613;

/**
 * The parishes nearest a point, ordered by great-circle distance.
 *
 * The bounding box comes first so the indexed (latitude, longitude) columns do
 * the elimination; haversine then orders only what survives. Without the box
 * this would compute a trigonometric distance for every parish on earth on
 * every "use my location" tap.
 *
 * `radiusMiles: null` asks for the nearest records at ANY distance. That is
 * the locator's last resort: the OSM sweep has only reached parts of the world
 * so far, so a visitor in a region the directory has not covered yet would
 * otherwise get a blank list, which reads as "there are no Catholic parishes
 * near you" — false, and the opposite of useful. Without a radius there is no
 * box to prefilter with, so this variant is only worth running once the
 * bounded attempts have come back empty.
 *
 * `total` is how many there are within the radius, however few are asked for, so a
 * reader is never told that the first fifty are all. `offset` asks for the next part;
 * two parishes at the same distance keep their order (by id) from one part to the next.
 */
export async function listParishesNear(opts: {
  latitude: number;
  longitude: number;
  /** null = no limit; the nearest records wherever they are. */
  radiusMiles?: number | null;
  take?: number;
  offset?: number;
}): Promise<{ items: ParishListItem[]; total: number }> {
  const { latitude, longitude } = opts;
  const nowhere = { items: [], total: 0 };
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return nowhere;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return nowhere;
  const radiusMiles =
    opts.radiusMiles === null
      ? null
      : Math.min(Math.max(Number(opts.radiusMiles ?? 50) || 50, 1), 500);
  const take = Math.min(Math.max(Math.trunc(Number(opts.take ?? 50)) || 50, 1), 50);
  const offset = Math.min(Math.max(Math.trunc(Number(opts.offset ?? 0)) || 0, 0), 1_000_000);

  const filters: Prisma.Sql[] = [
    Prisma.sql`"contentType" = 'PARISH'::"ChecklistContentType"`,
    Prisma.sql`"isPublished"`,
  ];
  if (radiusMiles === null) {
    // No box to eliminate with, so exclude the un-geocoded rows explicitly —
    // their NULL distance would otherwise occupy the tail of the ORDER BY.
    filters.push(Prisma.sql`"latitude" IS NOT NULL AND "longitude" IS NOT NULL`);
  } else {
    const dLat = radiusMiles / MILES_PER_DEGREE_LAT;
    // Longitude degrees shrink toward the poles; the cosine is floored so the
    // box stays finite at high latitude rather than dividing by ~0.
    const cos = Math.max(Math.cos((latitude * Math.PI) / 180), 0.01);
    const dLng = radiusMiles / (MILES_PER_DEGREE_LAT * cos);
    filters.push(Prisma.sql`"latitude" BETWEEN ${latitude - dLat} AND ${latitude + dLat}`);
    // Near a pole (or with a huge radius) the box spans every meridian, and
    // near the antimeridian it would wrap; in both cases drop the longitude
    // bound and let the distance ordering do the work.
    if (dLng < 180 && longitude - dLng >= -180 && longitude + dLng <= 180) {
      filters.push(Prisma.sql`"longitude" BETWEEN ${longitude - dLng} AND ${longitude + dLng}`);
    }
  }
  const where = Prisma.join(filters, " AND ");

  const distance = Prisma.sql`
    ${EARTH_RADIUS_MILES} * acos(least(1, greatest(-1,
      sin(radians(${latitude})) * sin(radians("latitude")) +
      cos(radians(${latitude})) * cos(radians("latitude")) *
      cos(radians("longitude") - radians(${longitude}))
    )))`;

  // The bounding box is a square, so its corners exceed the radius; the
  // haversine result is the authority. An unlimited search keeps everything.
  const inside =
    radiusMiles === null ? Prisma.empty : Prisma.sql`WHERE "distance_miles" <= ${radiusMiles}`;

  // One question for the count and the part, so they agree; the count comes even when the part is
  // empty. Only the rows of the part have their details read. Written out for each of the two, the
  // count of every parish on earth needs no distances.
  const rows = await prisma.$queryRaw<
    Array<{ total: number } & (ParishRow | { [K in keyof ParishRow]: null })>
  >(
    Prisma.sql`WITH measured AS NOT MATERIALIZED (
                 SELECT "id" AS "near_id", ${distance} AS "distance_miles"
                 FROM "PublishedContent"
                 WHERE ${where}
               ), near AS NOT MATERIALIZED (
                 SELECT * FROM measured ${inside}
               ), part AS (
                 SELECT * FROM near
                 ORDER BY "distance_miles" ASC, "near_id" ASC
                 LIMIT ${take} OFFSET ${offset}
               )
               SELECT counted."total", ${PARISH_COLUMNS}, part."distance_miles"
               FROM (SELECT count(*)::int AS "total" FROM near) counted
               LEFT JOIN part ON TRUE
               LEFT JOIN "PublishedContent" ON "id" = part."near_id"
               ORDER BY part."distance_miles" ASC, part."near_id" ASC`,
  );
  return {
    items: rows
      .filter((row): row is { total: number } & ParishRow => row.id !== null)
      .map(toParishItem),
    total: rows[0]?.total ?? 0,
  };
}

/* -------------------------------------------------------------------------
 * Homepage featured prayers
 * ---------------------------------------------------------------------- */

export interface FeaturedPrayerItem {
  id: string;
  slug: string;
  title: string;
  /** Canonical category value (see prayer-categories.ts). */
  category: string;
  /** Human label for that category — never a raw stored string. */
  categoryLabel: string;
  href: string;
}

/**
 * Six prayers for the homepage rail, rotating once a day.
 *
 * The rail used to be `listPublished("PRAYER").slice(0, 6)` — every prayer
 * body loaded to render six titles, always the same six (alphabetically
 * first). The order here is `md5(id || dayKey)`, which is deterministic for a
 * given day (so a reload does not reshuffle and SSR matches), different every
 * day, and computed in SQL over an already-projected read. The site therefore
 * cycles its own content with the worker switched off.
 */
export async function listFeaturedPrayers(
  dayKey: string,
  count = 6,
): Promise<FeaturedPrayerItem[]> {
  const take = Math.min(Math.max(Math.trunc(Number(count)) || 6, 1), 24);
  const key = dayKey && dayKey.trim() ? dayKey.trim() : new Date().toISOString().slice(0, 10);
  return memo(`featured-prayers:${key}:${take}`, MEMO_TTL.daily, async () => {
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        slug: string;
        title: string;
        subtype: string | null;
        category: string | null;
      }>
    >(Prisma.sql`
      SELECT "id", "slug", "title", "subtype", payload->>'category' AS "category"
      FROM "PublishedContent"
      WHERE "contentType" = 'PRAYER'::"ChecklistContentType" AND "isPublished"
      ORDER BY md5("id" || ${key})
      LIMIT ${take}`);
    return rows.map((row) => {
      const category = categorizePrayer({
        title: row.title,
        prayerType: row.subtype,
        category: row.category,
      });
      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        category,
        categoryLabel: prayerCategoryLabel(category),
        href: publicRouteFor("PRAYER", row.slug).slugPath,
      };
    });
  });
}

/* -------------------------------------------------------------------------
 * Search
 *
 * Search used to be `ILIKE '%q%'` over title and slug with no ranking and no
 * ordering: "st john" missed "Saint John", "mary" returned fifty rows in heap
 * order, and the header dropdown's alphabetical first-120 window was filled by
 * saints and parishes so smaller groups never appeared at all.
 *
 * Migration 0055 adds a weighted tsvector (title > subtitle > payload prose)
 * with a GIN index, and — when the extension is available — a trigram index on
 * title. Both are optional: the capability probe below decides at runtime what
 * this database can do, and everything degrades to the original predicate
 * rather than failing, because a search box that returns nothing is worse than
 * a slow one.
 * ---------------------------------------------------------------------- */

export interface SearchHit {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  subtitle: string;
  /** Human type label ("Our Lady", "Church Document") — never the raw enum. */
  typeLabel: string;
  /** Canonical public path for the hit. */
  href: string;
  /** Relevance score; higher is better. 0 on the non-indexed fallback path. */
  rank: number;
}

export interface SearchResultGroup {
  /** The content type of the group's best hit. */
  contentType: ChecklistContentType;
  /** The kind of every row under it ("Saint"); `EXACT_GROUP_LABEL` for the exact matches. */
  label: string;
  /**
   * The exact matches of the site's own pages, whatever their kind (`groupSearchHits`):
   * the page names this group in words of its own, and each row's kind on the row.
   */
  exact?: boolean;
  /**
   * Every match under this label across all pages, where `items` holds only this
   * page's. Null when that is not known: the unindexed path does not count by
   * label, and its rows may run on to other pages.
   */
  total: number | null;
  items: SearchHit[];
}

export interface SearchResults {
  query: string;
  /** Total matches in the database, not the number returned. */
  total: number;
  hits: SearchHit[];
  /** The same hits grouped by type label, best group first. */
  groups: SearchResultGroup[];
  page: number;
  pageSize: number;
  pageCount: number;
  /** True when the indexed path ran; false on the ILIKE fallback. */
  indexed: boolean;
}

type SearchCapabilities = { vector: boolean; trigram: boolean };

/**
 * What this database can actually do. Probed once an hour rather than assumed,
 * because Railway's managed Postgres may refuse `CREATE EXTENSION pg_trgm`
 * (migration 0055 swallows that) and a database restored from an older dump
 * may not have the column at all.
 */
async function searchCapabilities(): Promise<SearchCapabilities> {
  return memo("search-capabilities", MEMO_TTL.sitemap, async () => {
    try {
      // The probe must assert the WHOLE mechanism, not just the column. In the
      // state "column exists, trigger does not" every row's searchVector is
      // NULL, `@@` matches nothing, and search goes silently and totally dark
      // while still reporting indexed=true — worse than no column at all. That
      // state is reachable from a schema-only dump restore or a manual DROP
      // TRIGGER, and migration 0055 now creates the function/trigger inside a
      // guarded block that degrades rather than failing the deploy.
      const rows = await prisma.$queryRaw<Array<{ vector: boolean; trigram: boolean }>>(
        Prisma.sql`SELECT
          (EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'public'
                     AND table_name = 'PublishedContent'
                     AND column_name = 'searchVector')
           AND EXISTS (SELECT 1 FROM pg_trigger
                       WHERE tgrelid = to_regclass('public."PublishedContent"')
                         AND tgname = 'PublishedContent_searchVector_tgr'
                         AND NOT tgisinternal)) AS "vector",
          EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') AS "trigram"`,
      );
      return { vector: Boolean(rows[0]?.vector), trigram: Boolean(rows[0]?.trigram) };
    } catch {
      // No probe, no indexed search — fall back rather than fail.
      return { vector: false, trigram: false };
    }
  });
}

/**
 * Turn a user's words into a `to_tsquery` string: every token ANDed, the last
 * one prefix-matched so the header dropdown responds while the visitor is
 * still typing ("mar" finds Mary). Tokens are reduced to letters and digits,
 * which is also what makes interpolating them into to_tsquery safe. Hyphens
 * and slashes become spaces so a pasted slug ("our-father") searches as words.
 */
export function toTsQueryText(query: string, prefixLastTerm = true): string {
  const tokens = query.replace(/[-_/]+/g, " ").match(/[\p{L}\p{N}]+/gu);
  if (!tokens || tokens.length === 0) return "";
  return tokens
    .map((t, i) => {
      const star = prefixLastTerm && i === tokens.length - 1 ? ":*" : "";
      // "St." and "Saint" are one word, whichever was typed: "st joseph" finds "Saint
      // Joseph of Arimathea", which a title-likeness test used to find by chance.
      const saint = SAINT_TSQUERY[t.toLowerCase()];
      if (saint && !star) return saint;
      // Typed with accents, the word is also sought without them, as the titles may write it.
      const plain = plainToken(t);
      return plain ? `(${t}${star} | ${plain}${star})` : `${t}${star}`;
    })
    .join(" & ");
}

/** Rows every search query projects (no payload). */
const SEARCH_COLUMNS = Prisma.sql`"id", "contentType", "slug", "title", "subtitle", "subtype"`;

type SearchRow = {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  title: string;
  subtitle: string | null;
  subtype: string | null;
  rank?: number | null;
  /** How the title holds the query (`titleTierSql`): 0 exactly … 4 not at all. */
  tier?: number | null;
};

function toSearchHit(row: SearchRow): SearchHit {
  return {
    id: row.id,
    contentType: row.contentType,
    slug: row.slug,
    title: readerTitle(row),
    subtitle: projectedSubtitle({
      contentType: row.contentType,
      title: row.title,
      subtitle: row.subtitle,
      subtype: row.subtype,
    }),
    typeLabel: contentTypeLabel(row.contentType, row.subtype),
    href: publicRouteFor(row.contentType, row.slug).slugPath,
    rank: Number(row.rank ?? 0),
  };
}

/** What a search reads a query as: the rows it finds, and the keys `SEARCH_ORDER` sorts by. */
interface SearchReading {
  where: Prisma.Sql;
  /** `"rank"`, `"tier"`, `"starts"` and `"named"` of the site's own pages, for a SELECT list. */
  keys: Prisma.Sql;
  /** The same four for the parish directory's rows (`parishKeysSql`). */
  parishKeys: Prisma.Sql;
  /** The churches whose name is exactly the name typed (`exactParishPattern`), if it can say. */
  exactParishes: Prisma.Sql | null;
}

/**
 * The indexed match predicate and its ranking keys.
 *
 * A row is found by the search vector (title, subtitle and the payload's prose and
 * facts), by a title that starts with what was typed, as one of the site's titles
 * written with accents that holds the words without them (`accentedTitlesHolding`:
 * "fatima" finds "Our Lady of Fátima", which the search vector, keeping the accent,
 * never did), or as a saint a search for another of their names means. Each of these
 * is answered from an index. A title merely LIKE the query (trigram similarity) no
 * longer finds rows here: for a query of several words it found hundreds of unrelated
 * names ("our lady of lourdes" found Our Lady of Loreto, Luján and Knock; "cathedral of
 * saint patrick" found Saint Catherine of Ricci). It is kept for a typo, where nothing
 * else answers (`typoSearchSql`).
 */
async function searchSql(
  query: string,
  saints: SaintDuplicates,
  opts: { prefixLastTerm?: boolean } = {},
): Promise<SearchReading> {
  // Prefix-expanding the last term is what makes the header dropdown answer
  // while the visitor is still typing ("mar" → Mary). On the results page it
  // is the wrong trade: the expansion matches every lexeme sharing the stem,
  // which floats obscure near-spellings above the thing that was asked for.
  const partial = opts.prefixLastTerm ?? false;
  const tsquery = Prisma.sql`to_tsquery('english', ${toTsQueryText(query, partial)})`;
  const prefix = `${escapeLike(query.trim())}%`;
  const words = patternWords(query);
  const accented = await accentedTitlesHolding(words, { partial: partial ? "last" : "none" });
  const where = Prisma.sql`"isPublished" AND (
    "searchVector" @@ ${tsquery}
    OR "title" ILIKE ${prefix}
    ${accented.length > 0 ? Prisma.sql`OR "id" = ANY(${accented}::text[])` : Prisma.empty}
    OR ${isSaintAmong(saints.named)}
  ) AND NOT ${isSaintAmong(saints.hidden)}`;
  const reading: PartialWords = partial ? "last" : "none";
  const keys = Prisma.sql`ts_rank_cd("searchVector", ${tsquery}) AS "rank",
    ${titleTierSql(words, reading, saints.exactlyNamed)} AS "tier",
    ${titleStartsSql(words, reading)} AS "starts",
    ${titleWholeSql(words, reading)} AS "whole",
    ${namedSaintSql(words, partial)} AS "named"`;
  const parishKeys = Prisma.sql`ts_rank_cd("searchVector", ${tsquery}) AS "rank",
    ${parishKeysSql(words, partial)},
    ${titleWholeSql(words, reading)} AS "whole",
    NULL::int AS "named"`;
  const exact = exactParishPattern(words);
  return {
    where,
    keys,
    parishKeys,
    exactParishes: exact ? Prisma.sql`"title" ~* ${exact}` : null,
  };
}

/**
 * A typo's search, for when nothing else answers: a title holding a word LIKE the
 * query ("aquinis" finds Aquinas), most alike first. Only where pg_trgm exists.
 */
function typoSearchSql(query: string, saints: SaintDuplicates): SearchReading {
  const q = query.trim();
  // The word most alike first, then the title most alike: the saint before the prayers
  // that carry his name.
  const keys = Prisma.sql`word_similarity(${q}, "title") + similarity(${q}, "title") AS "rank",
      4 AS "tier", 1 AS "starts", 1 AS "whole", NULL::int AS "named"`;
  return {
    where: Prisma.sql`"isPublished" AND ${q} <% "title" AND NOT ${isSaintAmong(saints.hidden)}`,
    keys,
    parishKeys: keys,
    exactParishes: null,
  };
}

/** Where a search's rows stand: the site's own pages, and the parish directory after them. */
const SITE_PAGES = Prisma.sql`"contentType" <> 'PARISH'::"ChecklistContentType"`;
const PARISHES = Prisma.sql`"contentType" = 'PARISH'::"ChecklistContentType"`;

/** One stretch of a search's rows, in `SEARCH_ORDER`, of those `band` admits. */
function searchRowsSql(
  reading: SearchReading,
  band: "site" | "parishes",
  limit: number,
  offset: number,
  filter?: Prisma.Sql,
): Prisma.Sql {
  return Prisma.sql`SELECT * FROM (${bandSql(reading, band, { filter })}) AS hit
    ORDER BY ${SEARCH_ORDER}
    LIMIT ${limit} OFFSET ${offset}`;
}

/**
 * A search's rows of the site's own pages, or of the parish directory, each with its
 * ranking keys. `atMost` reads no more parishes than that, in no order, for the header's
 * three suggestions: "church" finds two hundred thousand.
 */
function bandSql(
  reading: SearchReading,
  band: "site" | "parishes",
  opts: { atMost?: number; filter?: Prisma.Sql } = {},
): Prisma.Sql {
  const filter = opts.filter ?? Prisma.empty;
  if (band === "site") {
    return Prisma.sql`SELECT ${SEARCH_COLUMNS}, ${reading.keys}
      FROM "PublishedContent" ${FOLDED_JOIN}
      WHERE ${reading.where} AND ${SITE_PAGES} ${filter}`;
  }
  return Prisma.sql`SELECT ${SEARCH_COLUMNS}, ${reading.parishKeys}
    FROM "PublishedContent" ${FOLDED_JOIN}
    WHERE ${reading.where} AND ${PARISHES} ${filter}
    ${opts.atMost ? Prisma.sql`LIMIT ${opts.atMost}` : Prisma.empty}`;
}

/**
 * A query with no letters or digits names nothing. "%" and "_" must not reach the
 * patterns below as what they mean there, which is everything.
 */
function hasSearchableWords(query: string): boolean {
  return /[\p{L}\p{N}]/u.test(query);
}

/** The row is a saint, one of these, in the fallback's terms. */
function saintAmongWhere(slugs: readonly string[]): Prisma.PublishedContentWhereInput {
  return { contentType: "SAINT", slug: { in: [...slugs] } };
}

/** The original unindexed predicate, kept as the fallback path. */
function fallbackWhere(query: string, saints: SaintDuplicates): Prisma.PublishedContentWhereInput {
  // Prisma passes `contains` to LIKE as it stands, so what was typed is made literal.
  const literal = escapeLike(query);
  return {
    isPublished: true,
    NOT: saintAmongWhere(saints.hidden),
    OR: [
      { title: { contains: literal, mode: "insensitive" } },
      { slug: { contains: literal.toLowerCase(), mode: "insensitive" } },
      ...(saints.named.length > 0 ? [saintAmongWhere(saints.named)] : []),
    ],
  };
}

async function searchFallback(
  query: string,
  saints: SaintDuplicates,
  limit: number,
  offset: number,
): Promise<SearchRow[]> {
  const rows = await prisma.publishedContent.findMany({
    where: fallbackWhere(query, saints),
    select: { ...LIST_SELECT },
    // The id settles a tie, so an offset never repeats a row or skips one.
    orderBy: [{ title: "asc" }, { id: "asc" }],
    skip: offset,
    take: limit,
  });
  return rows;
}

/** The label of the exact matches' group, which the page puts in the reader's words. */
export const EXACT_GROUP_LABEL = "Exact match";

/**
 * The rows of one results page, grouped so that a heading is true of every row under it
 * and each kind is one group.
 *
 * The exact matches lead the page, whatever they are ("thomas aquinas": the saint and the
 * Doctor of the Church; "mark": Saint Mark the Evangelist and Pope Mark), under a heading
 * of their own, each row saying its kind. After them, one group per kind, a Litany apart
 * from the Prayers as the header's suggestions show, in the order of each group's best
 * row. Grouped by kind alone, an exact match of another kind between the two halves of a
 * kind showed its heading twice, each with a count that said results were missing ("1 of
 * 2 results", and the other one further down the same page).
 */
function groupSearchHits(
  rows: ReadonlyArray<{ hit: SearchHit; exact: boolean }>,
  totals: {
    /** Every exact match across all pages, or null when that is not known. */
    exact: (shown: number) => number | null;
    /** Every other match of a kind across all pages, or null when that is not known. */
    ofLabel: (label: string, shown: number) => number | null;
  },
): SearchResultGroup[] {
  const exact = rows.filter((row) => row.exact).map((row) => row.hit);
  const byLabel = new Map<string, SearchHit[]>();
  for (const row of rows) {
    if (row.exact) continue;
    byLabel.set(row.hit.typeLabel, [...(byLabel.get(row.hit.typeLabel) ?? []), row.hit]);
  }
  return [
    ...(exact.length > 0
      ? [
          {
            contentType: exact[0]!.contentType,
            label: EXACT_GROUP_LABEL,
            exact: true,
            total: totals.exact(exact.length),
            items: exact,
          },
        ]
      : []),
    ...[...byLabel.entries()].map(([label, items]) => ({
      contentType: items[0]!.contentType,
      label,
      total: totals.ofLabel(label, items.length),
      items,
    })),
  ];
}

/**
 * A page of search results, ranked (`SEARCH_ORDER`), with the true total and a
 * grouping by type label.
 *
 * The site's own pages lead, and the churches named after them follow: "fatima" opens
 * on Our Lady of Fátima, the apparition and the prayer, not on the parishes called
 * Fatima. The parish directory has 270,000 names to the site's 6,000 pages, so by rank
 * alone they filled the first page of every devotion's search. Each part is read only
 * for the pages it reaches, so the first pages never rank the directory's thousands of
 * namesakes. A query nothing answers is tried once more as a typo.
 */
export async function searchPublishedPage(
  query: string,
  opts: { page?: number; pageSize?: number } = {},
): Promise<SearchResults> {
  const q = query.trim();
  const page = clampPage(opts.page);
  const pageSize = clampPageSize(opts.pageSize ?? 25);
  const offset = (page - 1) * pageSize;
  const empty: SearchResults = {
    query: q,
    total: 0,
    hits: [],
    groups: [],
    page,
    pageSize,
    pageCount: 1,
    indexed: false,
  };
  if (!hasSearchableWords(q)) return empty;

  const [caps, saints] = await Promise.all([searchCapabilities(), saintDuplicatesFor(q)]);
  let rows: SearchRow[] = [];
  let total = 0;
  let indexed = false;
  const totalsByLabel = new Map<string, number>();
  // The exact matches among the site's pages, by label: they head a group of their own,
  // so each kind's group counts only the rest of its kind.
  const exactByLabel = new Map<string, number>();

  if (caps.vector) {
    try {
      let reading = await searchSql(q, saints);
      const count = (where: Prisma.Sql) =>
        prisma.$queryRaw<
          Array<{ contentType: ChecklistContentType; subtype: string | null; total: bigint }>
        >(
          Prisma.sql`SELECT "contentType", "subtype", count(*)::bigint AS total
                     FROM "PublishedContent"
                     WHERE ${where}
                     GROUP BY "contentType", "subtype"`,
        );
      let countRows = await count(reading.where);
      if (countRows.length === 0 && caps.trigram) {
        reading = typoSearchSql(q, saints);
        countRows = await count(reading.where);
      }
      let parishTotal = 0;
      for (const row of countRows) {
        const n = Number(row.total);
        const label = contentTypeLabel(row.contentType, row.subtype);
        total += n;
        if (row.contentType === "PARISH") parishTotal += n;
        totalsByLabel.set(label, (totalsByLabel.get(label) ?? 0) + n);
      }
      // This page's stretch of the site's pages, then of the parishes after them.
      const siteTotal = total - parishTotal;
      const siteTake = Math.max(0, Math.min(pageSize, siteTotal - offset));
      const parishSkip = Math.max(0, offset - siteTotal);
      const parishTake = Math.min(pageSize - siteTake, Math.max(0, parishTotal - parishSkip));
      const [siteRows, parishRows, exactRows] = await Promise.all([
        siteTake > 0
          ? prisma.$queryRaw<SearchRow[]>(searchRowsSql(reading, "site", siteTake, offset))
          : Promise.resolve([] as SearchRow[]),
        parishTake > 0
          ? prisma.$queryRaw<SearchRow[]>(
              searchRowsSql(reading, "parishes", parishTake, parishSkip),
            )
          : Promise.resolve([] as SearchRow[]),
        siteTotal > 0
          ? prisma.$queryRaw<
              Array<{ contentType: ChecklistContentType; subtype: string | null; total: bigint }>
            >(
              Prisma.sql`SELECT "contentType", "subtype", count(*)::bigint AS total
                         FROM (${bandSql(reading, "site")}) AS hit
                         WHERE "tier" = 0
                         GROUP BY "contentType", "subtype"`,
            )
          : Promise.resolve([]),
      ]);
      for (const row of exactRows) {
        const label = contentTypeLabel(row.contentType, row.subtype);
        exactByLabel.set(label, (exactByLabel.get(label) ?? 0) + Number(row.total));
      }
      rows = [...siteRows, ...parishRows];
      indexed = true;
    } catch {
      // A malformed tsquery or a half-applied migration must not break search.
      indexed = false;
      total = 0;
      totalsByLabel.clear();
      exactByLabel.clear();
    }
  }

  if (!indexed) {
    rows = await searchFallback(q, saints, pageSize, offset);
    total = await prisma.publishedContent
      .count({ where: fallbackWhere(q, saints) })
      .catch(() => rows.length);
  }

  // A pasted slug that matched nothing as words is still worth one exact
  // lookup — cheap, and it keeps "our-father" working as a query.
  if (rows.length === 0 && /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(q.toLowerCase())) {
    const exact = await prisma.publishedContent.findFirst({
      where: { slug: q.toLowerCase(), isPublished: true, NOT: saintAmongWhere(saints.hidden) },
      select: { ...LIST_SELECT },
    });
    if (exact) {
      rows = [{ ...exact, tier: 0 }];
      total = 1;
    }
  }

  const hits = rows.map(toSearchHit);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const exactTotal = [...exactByLabel.values()].reduce((sum, n) => sum + n, 0);
  const groups = groupSearchHits(
    // A parish keeps its place after the site's pages, exact or not.
    rows.map((row, i) => ({
      hit: hits[i]!,
      exact: Number(row.tier ?? 4) === 0 && row.contentType !== "PARISH",
    })),
    {
      // A pasted slug found by its address alone is an exact match the counts never saw.
      exact: (shown) => (indexed ? Math.max(exactTotal, shown) : pageCount === 1 ? shown : null),
      ofLabel: (label, shown) => {
        const all = totalsByLabel.get(label);
        if (all === undefined) return pageCount === 1 ? shown : null;
        return all - (exactByLabel.get(label) ?? 0);
      },
    },
  );

  return {
    query: q,
    total,
    hits,
    groups,
    page,
    pageSize,
    pageCount,
    indexed,
  };
}

/** One app-search row: a search hit with its exactness tier (0 = the exact title). */
export interface RankedSearchHit extends SearchHit {
  tier: number;
}

/**
 * Where a stretch of the app's search results lies in its two parts, in order: the
 * site's own pages, then the churches (`searchPublishedRanked`), each in its own order
 * with its exact matches first, so each run is read with one offset.
 */
export function rankedSearchRuns(
  offset: number,
  size: number,
  counts: { site: number; parishes: number },
): Array<{ band: "site" | "parishes"; start: number; count: number }> {
  const parts = [
    { band: "site" as const, from: 0, length: counts.site },
    { band: "parishes" as const, from: counts.site, length: counts.parishes },
  ];
  const end = offset + size;
  return parts.flatMap((part) => {
    const from = Math.max(offset, part.from);
    const to = Math.min(end, part.from + part.length);
    return to > from ? [{ band: part.band, start: from - part.from, count: to - from }] : [];
  });
}

/**
 * The app API's site search (docs/api-v1.md §4.5): ONE ranked list across every type,
 * parishes included, in the website's order: the site's own pages first, then the
 * churches, each part with its exact matches first. Tier 0 is the exact title (as
 * search-match.ts reads a name: "st joseph" is "Saint Joseph", "fatima" is "Fátima",
 * "angelus" is "The Angelus"; and the saint a name means, `famousSaintFor`: "mark" is
 * Saint Mark the Evangelist), tier 1 a title that starts with the query, tier 2 a title
 * holding the query's words, tier 3 the rest. Every exact church used to come straight
 * after the site's exact titles: in production some 243 churches named "St. Joseph" or
 * "St Joseph's" stood between Saint Joseph and the Litany and novenas of Saint Joseph,
 * and some 132 "St. Mary's" before any page of the site for "mary". `types` narrows the
 * search.
 */
export async function searchPublishedRanked(
  query: string,
  opts: { page?: number; pageSize?: number; types?: ReadonlyArray<ChecklistContentType> } = {},
): Promise<{ hits: RankedSearchHit[]; total: number; indexed: boolean }> {
  const q = query.trim();
  const page = clampPage(opts.page);
  const pageSize = clampPageSize(opts.pageSize ?? 30);
  const offset = (page - 1) * pageSize;
  if (!hasSearchableWords(q)) return { hits: [], total: 0, indexed: false };
  const types = opts.types && opts.types.length > 0 ? [...opts.types] : null;
  const [caps, saints] = await Promise.all([searchCapabilities(), saintDuplicatesFor(q)]);
  const typeFilter = types
    ? Prisma.sql`AND "contentType"::text = ANY(${types as string[]}::text[])`
    : Prisma.empty;
  if (caps.vector) {
    try {
      let reading = await searchSql(q, saints);
      const bands = async (where: Prisma.Sql) => {
        const rows = await prisma.$queryRaw<Array<{ parish: boolean; total: bigint }>>(
          Prisma.sql`SELECT ("contentType" = 'PARISH'::"ChecklistContentType") AS parish,
                            count(*)::bigint AS total
                     FROM "PublishedContent" WHERE ${where} ${typeFilter} GROUP BY 1`,
        );
        const of = (parish: boolean) => Number(rows.find((r) => r.parish === parish)?.total ?? 0);
        return { site: of(false), parishes: of(true) };
      };
      let totals = await bands(reading.where);
      if (totals.site + totals.parishes === 0 && caps.trigram) {
        reading = typoSearchSql(q, saints);
        totals = await bands(reading.where);
      }
      const total = totals.site + totals.parishes;
      const runs = rankedSearchRuns(offset, pageSize, totals);
      const parts = await Promise.all(
        runs.map((run) =>
          prisma.$queryRaw<Array<SearchRow & { starts: number }>>(
            searchRowsSql(reading, run.band, run.count, run.start, typeFilter),
          ),
        ),
      );
      const apiTier = (row: SearchRow & { starts: number }) => {
        const tier = Number(row.tier ?? 4);
        if (tier === 0) return 0;
        if (tier === 1 && Number(row.starts) === 0) return 1;
        return tier <= 2 ? 2 : 3;
      };
      return {
        hits: parts.flat().map((row) => ({ ...toSearchHit(row), tier: apiTier(row) })),
        total,
        indexed: true,
      };
    } catch {
      // Falls through to the unindexed path below.
    }
  }
  // Unindexed: title or slug contains the query; the site's pages before the churches,
  // each exact titles first, then by title.
  const where: Prisma.PublishedContentWhereInput = {
    ...fallbackWhere(q, saints),
    ...(types ? { contentType: { in: types } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.publishedContent.count({ where }).catch(() => 0),
    prisma.publishedContent.findMany({
      where,
      select: { ...LIST_SELECT },
      orderBy: [{ title: "asc" }, { id: "asc" }],
      take: 500,
    }),
  ]);
  // The tiers the indexed path gives, read in memory (search-match.ts).
  const tierOf = (title: string) => {
    const inTitle = titleMatchTier(title, q);
    if (inTitle === 0) return 0;
    if (inTitle === 1 && titleOpensWith(title, q)) return 1;
    return inTitle === null ? 3 : 2;
  };
  const isParish = (hit: { contentType: ChecklistContentType }) =>
    hit.contentType === "PARISH" ? 1 : 0;
  const ranked = rows
    .map((row) => ({ ...toSearchHit({ ...row, rank: 0 } as SearchRow), tier: tierOf(row.title) }))
    .sort((a, b) => isParish(a) - isParish(b) || a.tier - b.tier);
  return { hits: ranked.slice(offset, offset + pageSize), total, indexed: false };
}

/**
 * Flat, ranked search results. Signature kept from the original so the search
 * page and the worker's post-publish search verifier keep working; the return
 * rows are now a projection with a human `typeLabel` and a ready `href`
 * instead of full payloads.
 */
export async function searchPublished(query: string, limit = 20): Promise<SearchHit[]> {
  if (!query.trim()) return [];
  const pageSize = Math.min(Math.max(Math.trunc(Number(limit)) || 20, 1), MAX_PAGE_SIZE);
  const results = await searchPublishedPage(query, { page: 1, pageSize });
  return results.hits;
}

/**
 * Autocomplete suggestions for the header search, balanced across groups.
 *
 * The old implementation took the alphabetically first 120 matches and then
 * grouped them, so for "mar" the window filled with saints and parishes and
 * the Marian titles, devotions and prayers never appeared. Each content type
 * gives its own best `perGroup` rows, in the order the results page uses
 * (`SEARCH_ORDER`), so every group that has a match contributes one.
 *
 * One pass finds the matching rows and numbers them within their type. It used to be
 * one query per type, each reading its whole type to rank it: for the parish
 * directory that was 270,000 rows a keystroke, and a suggestion took seconds to come.
 */
/**
 * The parishes a suggestion reads at most: enough to hold every church a particular name
 * finds, and no more, since the header shows three of them, after the site's own pages.
 */
const SUGGESTED_PARISHES_READ = 2000;

export async function suggestPublished(query: string, perGroup = 3): Promise<SearchSuggestion[]> {
  const q = query.trim();
  if (q.length < 2 || !hasSearchableWords(q)) return [];
  const limit = Math.min(Math.max(Math.trunc(Number(perGroup)) || 3, 1), 10);
  const [caps, saints] = await Promise.all([searchCapabilities(), saintDuplicatesFor(q)]);

  let rows: SearchRow[] = [];
  // Tracked explicitly rather than inferred from `rows.length === 0`, which
  // cannot tell "the indexed query threw" from "this query genuinely matches
  // nothing". Every no-match keystroke in the header autocomplete — the great
  // majority of them, mid-word — used to pay for the indexed query AND
  // an unindexed 200-row `contains` scan of the whole published table.
  let indexed = false;
  if (caps.vector) {
    try {
      const best = (reading: SearchReading) =>
        prisma.$queryRaw<SearchRow[]>(
          Prisma.sql`SELECT * FROM (
                       SELECT hit.*,
                              row_number() OVER (PARTITION BY "contentType" ORDER BY ${SEARCH_ORDER}) AS "place"
                       FROM (
                         ${bandSql(reading, "site")}
                         UNION ALL
                         SELECT * FROM (
                           ${
                             reading.exactParishes
                               ? Prisma.sql`SELECT * FROM (${bandSql(reading, "parishes", {
                                   atMost: limit * 4,
                                   filter: Prisma.sql`AND ${reading.exactParishes}`,
                                 })}) AS exact UNION `
                               : Prisma.empty
                           }
                           SELECT * FROM (${bandSql(reading, "parishes", { atMost: SUGGESTED_PARISHES_READ })}) AS sampled
                         ) AS parish
                       ) AS hit
                     ) AS ranked
                     WHERE "place" <= ${limit}
                     ORDER BY CASE WHEN "contentType" = 'PARISH'::"ChecklistContentType" THEN 1 ELSE 0 END,
                              ${SEARCH_ORDER}`,
        );
      rows = await best(await searchSql(q, saints, { prefixLastTerm: true }));
      // Nothing answers what was typed: perhaps a typo ("aquinis").
      if (rows.length === 0 && caps.trigram) rows = await best(typoSearchSql(q, saints));
      indexed = true;
    } catch {
      rows = [];
      indexed = false;
    }
  }
  if (!indexed) {
    // Fallback: the original predicate, but capped per group in JS so small
    // groups still surface.
    const fallback = await searchFallback(q, saints, 200, 0);
    const seen = new Map<ChecklistContentType, number>();
    rows = fallback.filter((row) => {
      const n = seen.get(row.contentType) ?? 0;
      if (n >= limit) return false;
      seen.set(row.contentType, n + 1);
      return true;
    });
  }

  return rows.map((row) => ({
    group: CONTENT_TYPE_TO_SUGGEST_GROUP[row.contentType] ?? "prayers",
    id: row.id,
    slug: row.slug,
    label: readerTitle(row),
    subtitle: projectedSubtitle({
      contentType: row.contentType,
      title: row.title,
      subtitle: row.subtitle,
      subtype: row.subtype,
    }),
    typeLabel: contentTypeLabel(row.contentType, row.subtype),
    href: publicRouteFor(row.contentType, row.slug).slugPath,
    exact: indexed && Number(row.tier ?? 4) === 0 && row.contentType !== "PARISH",
  }));
}
