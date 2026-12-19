/**
 * Item lookup for the API: by type and slug or by id, with a real 404 for a slug that
 * never existed and a 410 for one that was published and withdrawn (an app deletes
 * its offline copy on 410). The change feed (§4.9) and the offline bundle (§4.10).
 */
import type { ChecklistContentType, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import {
  getPublishedBySlug,
  hiddenDuplicateSaints,
  type PublishedItem,
} from "@/lib/data/published";
import type { Locale } from "@/lib/i18n/locales";
import { isRate, type Rate } from "@/lib/pray-along/rate";
import type { Voice } from "@/lib/pray-along/voice-choice";

import {
  followSlugAlias,
  followSuccessor,
  liveItemForSlug,
  tidySlug,
  type LiveTarget,
} from "@/lib/data/slug-aliases";

import { notFound, parseWith, V1Error, V1Moved, zSlug } from "./http";
import { buildPlaylist, type Playlist } from "./pray-along";
import { presentItem, type ApiItemDetail, type PrayAlongTarget } from "./present/item";
import type { ApiPrayerText } from "./present/prayer-text";
import { API_TYPES, apiTypeOf, contentTypeOf, type ApiType } from "./types";

type Row = {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
  isPublished: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
};

const ROW_SELECT = {
  id: true,
  contentType: true,
  slug: true,
  isPublished: true,
  publishedAt: true,
  updatedAt: true,
} as const;

async function loadRow(where: Prisma.PublishedContentWhereInput): Promise<Row | null> {
  return prisma.publishedContent.findFirst({ where, select: ROW_SELECT });
}

/** The reasons a parish withdrawal may give an app (ParishRemoval.reason); others stay internal. */
export const PARISH_WITHDRAWAL_REASONS = [
  "closed",
  "not_in_communion",
  "not_catholic",
  "duplicate",
] as const;

/**
 * Why a parish was withdrawn, when it was on official evidence (ParishRemoval): one of
 * PARISH_WITHDRAWAL_REASONS. A code only — the evidence and its source stay internal; an
 * unknown or restored removal gives no reason.
 */
export async function parishWithdrawalReason(contentId: string): Promise<{ reason?: string }> {
  const removal = await prisma.parishRemoval
    .findUnique({ where: { contentId }, select: { reason: true, restoredAt: true } })
    .catch(() => null);
  if (!removal || removal.restoredAt) return {};
  return (PARISH_WITHDRAWAL_REASONS as readonly string[]).includes(removal.reason)
    ? { reason: removal.reason }
    : {};
}

/**
 * The live parish that took a withdrawn one's place: its slug alias (a merge), or the
 * successor its ParishRemoval names (mergedIntoId) when that row is published. Null when
 * none — then the parish is simply withdrawn (410), never "moved".
 */
export async function parishSuccessor(
  id: string,
  slug: string | null,
): Promise<{ id: string; slug: string; contentType: ChecklistContentType } | null> {
  return followSuccessor("PARISH" as ChecklistContentType, id, slug);
}

/** The published item, or the refusal (404 / 410) an app can act on. */
async function resolve(
  row: Row | null,
  what: string,
): Promise<PublishedItem & { updatedAt: Date }> {
  if (!row || (!row.isPublished && !row.publishedAt)) throw notFound(`No published ${what}.`);
  if (!row.isPublished) {
    throw new V1Error("withdrawn", "This item was withdrawn.", {
      id: row.id,
      type: apiTypeOf(row.contentType),
      ...(String(row.contentType) === "PARISH" ? await parishWithdrawalReason(row.id) : {}),
    });
  }
  const item = await getPublishedBySlug(row.contentType, row.slug);
  if (!item) throw notFound(`No published ${what}.`);
  return { ...item, updatedAt: row.updatedAt };
}

/** A path segment longer than this is no slug, nearly right or not (none comes near 80). */
const MAX_ASKED_SLUG = 300;

/**
 * The slug a path segment nearly is (in capitals, or with the full stop, comma or bracket of
 * the sentence it was copied from), or null when it is a slug already or not nearly one.
 */
function nearlyRight(asked: string): string | null {
  if (asked.length > MAX_ASKED_SLUG || zSlug.safeParse(asked).success) return null;
  const tidy = tidySlug(asked);
  return tidy !== asked && zSlug.safeParse(tidy).success ? tidy : null;
}

/**
 * The live item a slug names under another kind, when this kind has none: an item filed
 * under another kind keeps its slug and changes its address, and the website's detail pages
 * follow it there (detail-gate.ts, `movedElsewhere`), through the other kinds' old slugs
 * too. Never to or from a parish: a parish's slug only ever means a parish, so an app's My
 * parish can never turn into another kind of item, nor a prayer into a parish.
 */
async function liveElsewhere(type: ApiType, slug: string): Promise<LiveTarget | null> {
  if (type === "parish") return null;
  const others = API_TYPES.filter((t) => t !== type && t !== "parish").map(contentTypeOf);
  const found = await liveItemForSlug(others, slug);
  if (!found || String(found.contentType) === "PARISH") return null;
  // Never itself: the address asked for is not a move.
  if (found.contentType === contentTypeOf(type) && found.slug === slug) return null;
  return found;
}

/** The answer for an item that lives at another address: 308 there (§1.3). */
function movedTo(asked: string, type: ApiType, target: LiveTarget): V1Moved {
  return new V1Moved(
    asked,
    { id: target.id, type: apiTypeOf(target.contentType), slug: target.slug },
    "slug",
    type,
  );
}

/**
 * The item a type and slug name, as the website's detail pages find it (detail-gate.ts):
 *
 *   - a live item of this type with this slug: it;
 *   - an old slug of one (renamed, a duplicate merged into it, a parish whose place another
 *     took), a slug nearly right (`Hail-Mary`, `memorare.`), or an item now filed under
 *     another kind with the same slug: a 308 to its current v1 address (V1Moved);
 *   - otherwise the refusal an app can act on: 410 for a withdrawn item, a real 404 for a
 *     slug nothing means (never a redirect), 400 for a segment that is no slug at all.
 *
 * `asked` is the path segment as the route read it, not yet checked.
 */
export async function itemByTypeAndSlug(type: ApiType, asked: string) {
  const contentType = contentTypeOf(type);
  const tidy = nearlyRight(asked);
  if (tidy) {
    // Nearly right: the live item it means, permanently.
    const meant = (await liveItemForSlug([contentType], tidy)) ?? (await liveElsewhere(type, tidy));
    if (meant) throw movedTo(asked, type, meant);
  }
  // A segment that is no slug, and leads to nothing live, is refused as it always was (400).
  const slug = parseWith(zSlug, asked);
  const row = await loadRow({ contentType, slug });
  if (!row || !row.isPublished) {
    // An old slug of a live item (renamed, or a duplicate merged into it), or an item now
    // filed under another kind: 308 there.
    const moved =
      (await followSlugAlias([contentType], slug).catch(() => null)) ??
      (row && String(contentType) === "PARISH" ? await parishSuccessor(row.id, null) : null) ??
      (await liveElsewhere(type, slug));
    if (moved) throw movedTo(asked, type, moved);
  }
  return resolve(row, `${type} has this slug`);
}

export async function itemById(id: string) {
  const row = await loadRow({ id });
  if (row && !row.isPublished) {
    // A duplicate merged into another item: 308 to the row kept, as /i/{id} does.
    const kept =
      String(row.contentType) === "PARISH"
        ? await parishSuccessor(row.id, row.slug)
        : await followSlugAlias([row.contentType], row.slug).catch(() => null);
    if (kept && kept.id !== row.id) {
      throw new V1Moved(
        row.id,
        { id: kept.id, type: apiTypeOf(kept.contentType), slug: kept.slug },
        "id",
      );
    }
  }
  return resolve(row, "item has this id");
}

/** The detail answer for one item (§4.4). */
export async function detailFor(
  item: PublishedItem & { updatedAt: Date },
  locale: Locale,
  weekday?: number,
): Promise<ApiItemDetail & { canonical?: { slug: string } }> {
  const detail = await presentItem(item, { locale, weekday });
  // A saint published twice keeps both pages; the list shows one, and says which.
  if (item.contentType === "SAINT") {
    const hidden = await hiddenDuplicateSaints().catch(() => [] as string[]);
    if (hidden.includes(item.slug)) {
      const { SAINT_DUPLICATE_OF } = await import("@/lib/content-shared/saints");
      const canonical = SAINT_DUPLICATE_OF[item.slug];
      if (canonical) return { ...detail, canonical: { slug: canonical } };
    }
  }
  return detail;
}

/* ------------------------------------------------------------------ */
/*  Change feed                                                       */
/* ------------------------------------------------------------------ */

/** "<ISO instant>~<id>", or a bare instant. */
export function parseSince(raw: string | undefined): { at: Date; id: string | null } | null {
  if (!raw) return null;
  const [instant, id] = raw.split("~");
  const at = new Date(instant ?? "");
  // A year of four digits: the database refuses any other.
  const year = at.getUTCFullYear();
  if (!(year >= 0 && year <= 9999)) {
    throw new V1Error("invalid_request", "since is not an instant or a cursor.", {
      issues: [{ path: "since", message: "Expected an ISO 8601 instant or the `next` cursor." }],
    });
  }
  return { at, id: id && /^[a-z0-9]{1,64}$/i.test(id) ? id : null };
}

export async function changesSince(opts: {
  since: { at: Date; id: string | null } | null;
  types: ApiType[] | null;
  limit: number;
}) {
  const contentTypes = opts.types?.length
    ? opts.types.map(contentTypeOf)
    : // Parishes only when asked for: there are 270,000 of them.
      ([
        "PRAYER",
        "SAINT",
        "MARIAN_TITLE",
        "APPARITION",
        "POPE",
        "DOCTOR",
        "NOVENA",
        "DEVOTION",
        "GUIDE",
        "SACRAMENT",
        "SPIRITUAL_PRACTICE",
        "CHURCH_DOCUMENT",
        "LITURGICAL",
        "RITE",
      ] as ChecklistContentType[]);
  const since = opts.since;
  const where: Prisma.PublishedContentWhereInput = {
    contentType: { in: contentTypes },
    // Rows never published are not news to an app.
    publishedAt: { not: null },
    ...(since
      ? {
          OR: [
            { updatedAt: { gt: since.at } },
            ...(since.id ? [{ updatedAt: since.at, id: { gt: since.id } }] : []),
          ],
        }
      : {}),
  };
  const rows = await prisma.publishedContent.findMany({
    where,
    select: { ...ROW_SELECT, version: true },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: opts.limit + 1,
  });
  const hasMore = rows.length > opts.limit;
  const page = rows.slice(0, opts.limit);
  const last = page.at(-1);
  // A row no longer published that was merged into another: "moved", with the row kept,
  // so the app moves its copy and favorite there instead of deleting them.
  const movedTo = new Map<string, { id: string; type: ApiType; slug: string }>();
  await Promise.all(
    page
      .filter((row) => !row.isPublished)
      .map(async (row) => {
        const kept = await followSuccessor(row.contentType, row.id, row.slug).catch(() => null);
        if (kept && kept.id !== row.id) {
          movedTo.set(row.id, { id: kept.id, type: apiTypeOf(kept.contentType), slug: kept.slug });
        }
      }),
  );
  return {
    changes: page.map((row) => {
      const moved = movedTo.get(row.id);
      return {
        id: row.id,
        type: apiTypeOf(row.contentType),
        slug: row.slug,
        version: row.version,
        status: row.isPublished
          ? ("published" as const)
          : moved
            ? ("moved" as const)
            : ("withdrawn" as const),
        ...(moved ? { movedTo: moved } : {}),
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
    next: last
      ? `${last.updatedAt.toISOString()}~${last.id}`
      : opts.since
        ? `${opts.since.at.toISOString()}${opts.since.id ? `~${opts.since.id}` : ""}`
        : null,
    hasMore,
    until: last ? last.updatedAt.toISOString() : null,
  };
}

/* ------------------------------------------------------------------ */
/*  Offline bundle                                                    */
/* ------------------------------------------------------------------ */

/** Every pray-along target an item offers. */
export function prayAlongTargets(detail: ApiItemDetail, set?: string | null): PrayAlongTarget[] {
  const body = detail.body as Record<string, unknown>;
  if (detail.type === "novena") {
    const days =
      (
        body.sections as
          | Array<{ id: string; content: { kind: string; items?: unknown[] } }>
          | undefined
      )?.find((s) => s.id === "days")?.content.items?.length ?? 0;
    return Array.from({ length: days }, (_, i) => ({
      kind: "novena" as const,
      slug: detail.slug,
      day: i + 1,
    }));
  }
  if (detail.type === "guide" && body.rosary) {
    const sets = ["joyful", "sorrowful", "glorious", "luminous"] as const;
    return sets
      .filter((s) => !set || s === set)
      .map((s) => ({ kind: "guide" as const, slug: detail.slug, set: s }));
  }
  return detail.prayAlong ? [detail.prayAlong] : [];
}

/** Every prayer text an item embeds, its own included, with all its variants. */
function embeddedPrayers(detail: ApiItemDetail): ApiPrayerText[] {
  const body = detail.body as Record<string, unknown>;
  const out = new Map<string, ApiPrayerText>();
  const add = (p: unknown) => {
    if (p && typeof p === "object" && "slug" in p && "variants" in p) {
      const prayer = p as ApiPrayerText;
      if (!out.has(prayer.slug)) out.set(prayer.slug, prayer);
    }
  };
  add(body.prayer);
  for (const key of ["prayers", "namedPrayers"]) {
    const list = body[key];
    if (Array.isArray(list)) list.forEach(add);
  }
  return [...out.values()];
}

export async function offlineBundle(
  item: PublishedItem & { updatedAt: Date },
  opts: {
    locale: Locale;
    voice: Voice;
    rate: Rate;
    chosen: string | null;
    set: string | null;
    weekday?: number;
  },
) {
  const detail = await detailFor(item, opts.locale, opts.weekday);
  const targets = prayAlongTargets(detail, opts.set);
  const audio: Array<{ target: PrayAlongTarget; playlist: Playlist | null }> = [];
  // One at a time: each playlist files clip demand for the voice engine.
  for (const target of targets) {
    try {
      audio.push({
        target,
        playlist: await buildPlaylist({
          kind: target.kind,
          slug: target.slug,
          day: target.day,
          set: target.set ?? null,
          chosen: opts.chosen,
          locale: opts.locale,
          voice: opts.voice,
          rate: isRate(opts.rate) ? opts.rate : 1,
        }),
      });
    } catch (err) {
      if (err instanceof V1Error && err.code === "not_found")
        audio.push({ target, playlist: null });
      else throw err;
    }
  }
  const clips = new Map<string, boolean>();
  for (const { playlist } of audio) {
    for (const entry of playlist?.items ?? []) {
      if (entry.type === "clip" && !entry.missing) clips.set(entry.url, entry.ready);
    }
  }
  return {
    item: detail,
    prayers: embeddedPrayers(detail),
    audio,
    clips: [...clips.entries()].map(([url, ready]) => ({ url, ready })),
    voice: opts.voice,
    rate: opts.rate,
  };
}
