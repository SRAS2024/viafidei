/**
 * Members' favorites ("Save" on every detail page, and the apps' /api/v1/me/favorites).
 *
 * One `UserSavedContent` table for every content type. Each favorite keeps the item's
 * PublishedContent id as well as its slug: lists follow the id, so a favorite survives a
 * renamed slug (and its stored slug is brought up to date), and a favorite of a
 * duplicate merged into another row moves to that row (slug-aliases.recordMergedInto).
 * Favorites saved before ids were kept are matched by slug, then by the slug's alias,
 * and gain the id the first time they are listed.
 *
 * `SavedKind` is the item type as the API names it (docs/api-v1.md §2.1); the website's
 * /api/saved/<segment> routes use the plural segments in SAVED_ROUTE_SEGMENT.
 */

import type { ChecklistContentType, Prisma, PublishedContent } from "@prisma/client";

import { parishDisplayName } from "@/lib/content-shared/parish";
import {
  CONFIRMABLE_PARISH_FIELDS,
  confirmedParishFields,
  publicParishDetails,
} from "@/lib/content-shared/parish-confirmed";

import { prisma } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db/errors";
import { accountGone } from "@/lib/db/member";
import { followSlugAlias, followSuccessor, liveItemForSlug } from "./slug-aliases";

export type SavedKind =
  | "prayer"
  | "saint"
  | "apparition"
  | "devotion"
  | "parish"
  | "novena"
  | "guide"
  | "marian-title"
  | "pope"
  | "doctor"
  | "sacrament"
  | "spiritual-practice"
  | "church-document"
  | "liturgical"
  | "rite";

export const SAVED_KIND_TO_CONTENT_TYPE: Record<SavedKind, ChecklistContentType> = {
  prayer: "PRAYER",
  saint: "SAINT",
  apparition: "APPARITION",
  devotion: "DEVOTION",
  parish: "PARISH",
  novena: "NOVENA",
  guide: "GUIDE",
  "marian-title": "MARIAN_TITLE",
  pope: "POPE",
  doctor: "DOCTOR",
  sacrament: "SACRAMENT",
  "spiritual-practice": "SPIRITUAL_PRACTICE",
  "church-document": "CHURCH_DOCUMENT",
  liturgical: "LITURGICAL",
  rite: "RITE",
};

/** The website's /api/saved/<segment> for each kind. */
export const SAVED_ROUTE_SEGMENT: Record<SavedKind, string> = {
  prayer: "prayers",
  saint: "saints",
  apparition: "apparitions",
  devotion: "devotions",
  parish: "parishes",
  novena: "novenas",
  guide: "guides",
  "marian-title": "marian-titles",
  pope: "popes",
  doctor: "doctors",
  sacrament: "sacraments",
  "spiritual-practice": "spiritual-practices",
  "church-document": "church-documents",
  liturgical: "liturgical",
  rite: "rites",
};

export const SAVED_KINDS = Object.keys(SAVED_KIND_TO_CONTENT_TYPE) as SavedKind[];

export function savedKindOf(contentType: ChecklistContentType): SavedKind {
  return SAVED_KINDS.find((kind) => SAVED_KIND_TO_CONTENT_TYPE[kind] === contentType)!;
}

export type SaveOutcome =
  | { ok: true; created: boolean; favoriteId: string; savedAt: Date }
  | { ok: false; reason: "not_found" };

function sameItem(contentType: ChecklistContentType, id: string, slug: string) {
  return { contentType, OR: [{ contentId: id }, { contentSlug: slug }] };
}

/** Enough tries for an item that others keep saving and removing at the same moment. */
const SAVE_TRIES = 3;

/** Save the item a type and slug name (an old slug finds the item it now means). */
export async function saveContent(
  userId: string,
  contentType: ChecklistContentType,
  slug: string,
): Promise<SaveOutcome> {
  const target = await liveItemForSlug([contentType], slug);
  if (!target) return { ok: false, reason: "not_found" };
  for (let attempt = 1; ; attempt += 1) {
    const existing = await prisma.userSavedContent.findFirst({
      where: { userId, ...sameItem(contentType, target.id, target.slug) },
    });
    if (existing) {
      if (existing.contentId !== target.id || existing.contentSlug !== target.slug) {
        await prisma.userSavedContent
          .update({
            where: { id: existing.id },
            data: { contentId: target.id, contentSlug: target.slug },
          })
          .catch(() => undefined);
      }
      return { ok: true, created: false, favoriteId: existing.id, savedAt: existing.createdAt };
    }
    try {
      const created = await prisma.userSavedContent
        .create({
          data: { userId, contentType, contentSlug: target.slug, contentId: target.id },
        })
        .catch(accountGone);
      return { ok: true, created: true, favoriteId: created.id, savedAt: created.createdAt };
    } catch (error) {
      // Two presses at once, and the other one was first: the next look finds what it saved,
      // unless that has been removed since.
      if (!isUniqueViolation(error) || attempt === SAVE_TRIES) throw error;
    }
  }
}

export async function unsaveContent(
  userId: string,
  contentType: ChecklistContentType,
  slug: string,
): Promise<{ ok: true; removed: boolean }> {
  const target = await liveItemForSlug([contentType], slug).catch(() => null);
  // A withdrawn item stays removable: its stored row, published or not, by id.
  const stored = await prisma.publishedContent
    .findFirst({ where: { contentType, slug }, select: { id: true } })
    .catch(() => null);
  const result = await prisma.userSavedContent.deleteMany({
    where: {
      userId,
      contentType,
      OR: [
        { contentSlug: slug },
        ...(stored ? [{ contentId: stored.id }] : []),
        ...(target ? [{ contentId: target.id }, { contentSlug: target.slug }] : []),
      ],
    },
  });
  return { ok: true, removed: result.count > 0 };
}

export async function isContentSaved(
  userId: string,
  contentType: ChecklistContentType,
  slug: string,
  contentId?: string,
): Promise<boolean> {
  const row = await prisma.userSavedContent.findFirst({
    where: {
      userId,
      contentType,
      OR: [{ contentSlug: slug }, ...(contentId ? [{ contentId }] : [])],
    },
    select: { id: true },
  });
  return Boolean(row);
}

export interface SavedRow {
  /** The favorite's own id. */
  id: string;
  savedAt: Date;
  contentType: ChecklistContentType;
  contentId: string;
  slug: string;
  title: string;
  payload: Prisma.JsonValue;
  publishedAt: Date | null;
  content: PublishedContent;
  /** Set only with `includeWithdrawn`: the item is no longer published and nothing took its place. */
  withdrawn?: boolean;
}

/**
 * A member's favorites, newest first, each with its published item. Favorites of items
 * no longer published are left out (and kept: a republished item comes back). Stale
 * slugs and missing ids are corrected as they are read.
 */
export async function listSavedContent(
  userId: string,
  contentTypes?: readonly ChecklistContentType[],
  opts: { includeWithdrawn?: boolean } = {},
): Promise<SavedRow[]> {
  const saves = await prisma.userSavedContent.findMany({
    where: { userId, ...(contentTypes ? { contentType: { in: [...contentTypes] } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (saves.length === 0) return [];
  const ids = saves.flatMap((s) => (s.contentId ? [s.contentId] : []));
  const bySlug = new Map<ChecklistContentType, string[]>();
  for (const s of saves) {
    if (s.contentId) continue;
    bySlug.set(s.contentType, [...(bySlug.get(s.contentType) ?? []), s.contentSlug]);
  }
  const published = await prisma.publishedContent.findMany({
    where: {
      isPublished: true,
      OR: [
        ...(ids.length ? [{ id: { in: ids } }] : []),
        ...[...bySlug].map(([contentType, slugs]) => ({ contentType, slug: { in: slugs } })),
      ],
    },
  });
  const byId = new Map(published.map((p) => [p.id, p]));
  const byTypeSlug = new Map(published.map((p) => [`${p.contentType}/${p.slug}`, p]));

  const rows: SavedRow[] = [];
  const seen = new Set<string>();
  for (const save of saves) {
    let content =
      (save.contentId ? byId.get(save.contentId) : undefined) ??
      byTypeSlug.get(`${save.contentType}/${save.contentSlug}`);
    if (!content) {
      // Withdrawn under its id, or an old slug: follow the alias (a merge, a rename).
      const alias = await followSuccessor(save.contentType, save.contentId, save.contentSlug).catch(
        () => null,
      );
      if (alias) {
        content =
          (await prisma.publishedContent.findUnique({ where: { id: alias.id } })) ?? undefined;
      }
    }
    if (!content || !content.isPublished) {
      // The apps list a withdrawn favorite with its reason instead of dropping it silently;
      // the website's lists leave it out, as before.
      if (!opts.includeWithdrawn) continue;
      const stored =
        (save.contentId
          ? await prisma.publishedContent.findUnique({ where: { id: save.contentId } })
          : await prisma.publishedContent.findFirst({
              where: { contentType: save.contentType, slug: save.contentSlug },
            })) ?? null;
      if (!stored || stored.isPublished || !stored.publishedAt || seen.has(stored.id)) continue;
      seen.add(stored.id);
      if (save.contentId !== stored.id || save.contentSlug !== stored.slug) {
        await prisma.userSavedContent
          .update({
            where: { id: save.id },
            data: { contentId: stored.id, contentSlug: stored.slug },
          })
          .catch(() => undefined);
      }
      rows.push({
        id: save.id,
        savedAt: save.createdAt,
        contentType: stored.contentType,
        contentId: stored.id,
        slug: stored.slug,
        title: stored.contentType === "PARISH" ? parishDisplayName(stored.title) : stored.title,
        payload: stored.payload,
        publishedAt: stored.publishedAt,
        content: stored,
        withdrawn: true,
      });
      continue;
    }
    // One favorite per item, even when an older copy keyed by slug is still about.
    if (seen.has(content.id)) continue;
    seen.add(content.id);
    if (save.contentId !== content.id || save.contentSlug !== content.slug) {
      await prisma.userSavedContent
        .update({
          where: { id: save.id },
          data: { contentId: content.id, contentSlug: content.slug },
        })
        .catch(() => undefined);
    }
    rows.push({
      id: save.id,
      savedAt: save.createdAt,
      contentType: content.contentType,
      contentId: content.id,
      slug: content.slug,
      title: content.contentType === "PARISH" ? parishDisplayName(content.title) : content.title,
      payload: content.payload,
      publishedAt: content.publishedAt,
      content,
    });
  }
  return rows;
}

// --- the website's per-kind helpers (the /api/saved/<segment> routes) ----------

export async function saveItem(kind: SavedKind, userId: string, slug: string) {
  return saveContent(userId, SAVED_KIND_TO_CONTENT_TYPE[kind], slug);
}

export async function unsaveItem(kind: SavedKind, userId: string, slug: string) {
  return unsaveContent(userId, SAVED_KIND_TO_CONTENT_TYPE[kind], slug);
}

export async function isSaved(
  kind: SavedKind,
  userId: string,
  slug: string,
  contentId?: string,
): Promise<boolean> {
  return isContentSaved(userId, SAVED_KIND_TO_CONTENT_TYPE[kind], slug, contentId);
}

/**
 * A favorite's payload as a reader may see it. The stored payload carries internal
 * provenance (`_meta`: research, dedup, website checks) and, for a parish, details not
 * yet confirmed against an official source (owner item 10); neither may leave the
 * server through GET /api/saved/<segment>.
 */
export function publicSavedPayload(
  contentType: ChecklistContentType,
  payload: Prisma.JsonValue,
): Prisma.JsonValue {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return payload;
  const { _meta: _internal, ...rest } = payload as Record<string, Prisma.JsonValue>;
  void _internal;
  if (String(contentType) !== "PARISH") return rest;
  const shown = publicParishDetails(rest as Record<string, unknown>);
  const confirmed = confirmedParishFields(rest);
  const out: Record<string, Prisma.JsonValue> = { ...rest };
  for (const key of CONFIRMABLE_PARISH_FIELDS) {
    if (key === "location") continue;
    if (key === "massTimes" || key === "confessionTimes") {
      if (!confirmed.has(key)) delete out[key];
      continue;
    }
    const value = (shown as unknown as Record<string, unknown>)[key];
    if (value === null || value === undefined) delete out[key];
  }
  if (shown.latitude === null) {
    delete out.latitude;
    delete out.longitude;
  }
  // Fields the directory never confirms or shows.
  for (const key of ["addressKey", "sourceRef", "citations"]) delete out[key];
  return out;
}

/** One kind's favorites in the website's shape (what GET /api/saved/<segment> answers). */
export async function listSavedForKind(kind: SavedKind, userId: string) {
  const rows = await listSavedContent(userId, [SAVED_KIND_TO_CONTENT_TYPE[kind]]);
  return rows.map((row) => ({
    id: row.id,
    savedAt: row.savedAt,
    contentType: row.contentType,
    slug: row.slug,
    title: row.title,
    payload: publicSavedPayload(row.contentType, row.payload),
    publishedAt: row.publishedAt,
  }));
}

export async function listSavedPrayers(userId: string) {
  return listSavedForKind("prayer", userId);
}
export async function listSavedSaints(userId: string) {
  return listSavedForKind("saint", userId);
}
export async function listSavedApparitions(userId: string) {
  return listSavedForKind("apparition", userId);
}
export async function listSavedDevotions(userId: string) {
  return listSavedForKind("devotion", userId);
}
export async function listSavedParishes(userId: string) {
  return listSavedForKind("parish", userId);
}
export async function listSavedNovenas(userId: string) {
  return listSavedForKind("novena", userId);
}

/**
 * Sweep saved rows whose target is gone for good: no published row by id or slug and no
 * alias leading to one. Not scheduled (a withdrawn item may come back); kept for an
 * operator's one-off cleanup.
 */
export async function pruneOrphanedSaves(): Promise<number> {
  const allSaves = await prisma.userSavedContent.findMany({
    select: { id: true, contentType: true, contentSlug: true, contentId: true },
  });
  if (allSaves.length === 0) return 0;
  const orphanedIds: string[] = [];
  for (const save of allSaves) {
    const live = await prisma.publishedContent.findFirst({
      where: {
        isPublished: true,
        OR: [
          ...(save.contentId ? [{ id: save.contentId }] : []),
          { contentType: save.contentType, slug: save.contentSlug },
        ],
      },
      select: { id: true },
    });
    if (live) continue;
    if (await followSlugAlias([save.contentType], save.contentSlug)) continue;
    orphanedIds.push(save.id);
  }
  if (orphanedIds.length === 0) return 0;
  const result = await prisma.userSavedContent.deleteMany({
    where: { id: { in: orphanedIds } },
  });
  return result.count;
}
