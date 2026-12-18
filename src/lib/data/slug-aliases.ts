/**
 * Links that survive change (owner's item 24): an item's old slugs keep leading to it.
 *
 * `ContentSlugAlias` maps (type, old slug) to the item it now means. A database trigger
 * (migration 0090) writes a "renamed" alias whenever a PublishedContent slug changes, by
 * whatever path; the duplicate-merge paths call `recordMergedInto` ("merged": the old
 * slug now means the row that was kept, and the favorites move with it). Every detail
 * page (./detail-gate.ts), the stable id route /i/<id>, the API's item lookup and the
 * favorites all follow these aliases.
 */
import type { ChecklistContentType, Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db";

type Db = PrismaClient | Prisma.TransactionClient;

export interface LiveTarget {
  id: string;
  contentType: ChecklistContentType;
  slug: string;
}

const LIVE_SELECT = { id: true, contentType: true, slug: true } as const;

/**
 * A slug as it was meant: lower case, without what a sentence or a copy left at its end
 * (a full stop, a comma, a closing bracket or quotation mark, a space). Slugs are only
 * ever lower-case letters, digits and hyphens. The website's detail pages
 * (./detail-gate.ts) and the API's item lookup (src/lib/api-v1/items.ts) both use it.
 */
export function tidySlug(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[\s.,;:!?'"’”»)\]}>]+$/u, "");
}

/**
 * The published item an old slug now means, or null. Follows at most a few hops (an
 * item renamed twice, or merged into one that was later renamed, is still found).
 */
export async function followSlugAlias(
  contentTypes: readonly ChecklistContentType[],
  slug: string,
  db: Db = prisma,
): Promise<LiveTarget | null> {
  let types = [...contentTypes];
  let current = slug;
  const seen = new Set<string>();
  for (let hop = 0; hop < 4; hop += 1) {
    const alias = await db.contentSlugAlias.findFirst({
      where: { contentType: { in: types }, slug: current },
      select: { contentId: true, contentType: true },
    });
    if (!alias || seen.has(alias.contentId)) return null;
    seen.add(alias.contentId);
    const row = await db.publishedContent.findUnique({
      where: { id: alias.contentId },
      select: { ...LIVE_SELECT, isPublished: true },
    });
    if (!row) return null;
    if (row.isPublished) return { id: row.id, contentType: row.contentType, slug: row.slug };
    // A withdrawn target may itself have been merged into another row.
    types = [row.contentType];
    current = row.slug;
  }
  return null;
}

/** The live item with this slug, or the one an alias of it now means. */
export async function liveItemForSlug(
  contentTypes: readonly ChecklistContentType[],
  slug: string,
  db: Db = prisma,
): Promise<(LiveTarget & { viaAlias: boolean }) | null> {
  const live = await db.publishedContent.findFirst({
    where: { contentType: { in: [...contentTypes] }, slug, isPublished: true },
    select: LIVE_SELECT,
  });
  if (live) return { ...live, viaAlias: false };
  const target = await followSlugAlias(contentTypes, slug, db);
  if (target) return { ...target, viaAlias: true };
  // A withdrawn parish whose removal names a live successor: there (the website's detail
  // gate and favorites follow the same resolver as the API).
  if (!contentTypes.some((t) => String(t) === "PARISH")) return null;
  const withdrawn = await db.publishedContent
    .findFirst({
      where: { contentType: "PARISH" as ChecklistContentType, slug, isPublished: false },
      select: { id: true },
    })
    .catch(() => null);
  if (!withdrawn) return null;
  const next = await followSuccessor("PARISH" as ChecklistContentType, withdrawn.id, null, db);
  if (!next) return null;
  const successor = await db.publishedContent.findFirst({
    where: { id: next.id, isPublished: true },
    select: LIVE_SELECT,
  });
  return successor ? { ...successor, viaAlias: true } : null;
}

/**
 * The code twin of migration 0090's trigger: a row's slug changed from `oldSlug`, so the
 * old slug now means the same row. Idempotent (the trigger may have written it already).
 */
export async function recordSlugRename(
  input: { contentType: ChecklistContentType; oldSlug: string; id: string },
  db: Db = prisma,
): Promise<void> {
  await db.contentSlugAlias.upsert({
    where: { contentType_slug: { contentType: input.contentType, slug: input.oldSlug } },
    create: {
      contentType: input.contentType,
      slug: input.oldSlug,
      contentId: input.id,
      reason: "renamed",
    },
    update: { contentId: input.id, reason: "renamed" },
  });
}

/**
 * A duplicate was folded into the row kept (`toId`): its slug now leads there, every
 * member's favorite of it moves to the kept row (one favorite per member), and a member
 * whose parish it was now has the kept one. The caller unpublishes the duplicate itself,
 * as it always has. EVERY path that merges duplicates must call this (parish-refresh,
 * pope-cleanup; any new one).
 */
export async function recordMergedInto(
  input: { contentType: ChecklistContentType; fromId: string; fromSlug: string; toId: string },
  db: Db = prisma,
): Promise<{ favoritesMoved: number }> {
  if (input.fromId === input.toId) return { favoritesMoved: 0 };
  const kept = await db.publishedContent.findUnique({
    where: { id: input.toId },
    select: { slug: true, contentType: true },
  });
  if (!kept) return { favoritesMoved: 0 };
  await db.contentSlugAlias.upsert({
    where: { contentType_slug: { contentType: input.contentType, slug: input.fromSlug } },
    create: {
      contentType: input.contentType,
      slug: input.fromSlug,
      contentId: input.toId,
      reason: "merged",
    },
    update: { contentId: input.toId, reason: "merged" },
  });
  // Older links that meant the duplicate now mean the parish kept: A→B, then B→C, sends
  // A's links (and an app's stored "my parish") straight to C.
  await db.contentSlugAlias.updateMany({
    where: { contentType: input.contentType, contentId: input.fromId },
    data: { contentId: input.toId },
  });
  const saves = await db.userSavedContent.findMany({
    where: {
      contentType: input.contentType,
      OR: [{ contentId: input.fromId }, { contentSlug: input.fromSlug }],
    },
    select: { id: true, userId: true },
  });
  let moved = 0;
  for (const save of saves) {
    const already = await db.userSavedContent.findFirst({
      where: {
        userId: save.userId,
        contentType: kept.contentType,
        OR: [{ contentId: input.toId }, { contentSlug: kept.slug }],
      },
      select: { id: true },
    });
    if (already) {
      await db.userSavedContent.deleteMany({ where: { id: save.id } });
    } else {
      await db.userSavedContent.update({
        where: { id: save.id },
        data: { contentType: kept.contentType, contentId: input.toId, contentSlug: kept.slug },
      });
    }
    moved += 1;
  }
  // A member whose parish was the duplicate now has the parish kept.
  await db.profile.updateMany({
    where: { myParishId: input.fromId },
    data: { myParishId: input.toId, myParishSlug: kept.slug },
  });
  return { favoritesMoved: moved };
}

/**
 * The live item that took a withdrawn one's place: its slug alias (a rename or a merge), or,
 * for a parish, the successor its ParishRemoval names (mergedIntoId) while that row is
 * published and the removal not restored. The ONE resolver every path uses (item routes,
 * the change feed, favorites, /i/{id}, settings). Null when nothing took its place.
 */
export async function followSuccessor(
  contentType: ChecklistContentType,
  id: string | null,
  slug: string | null,
  db: Db = prisma,
): Promise<{ id: string; slug: string; contentType: ChecklistContentType } | null> {
  if (slug) {
    const kept = await followSlugAlias([contentType], slug, db).catch(() => null);
    if (kept && kept.id !== id) return kept;
  }
  if (!id || String(contentType) !== "PARISH") return null;
  const removal = await db.parishRemoval
    .findUnique({ where: { contentId: id }, select: { mergedIntoId: true, restoredAt: true } })
    .catch(() => null);
  if (!removal?.mergedIntoId || removal.restoredAt) return null;
  const next = await db.publishedContent
    .findFirst({
      where: { id: removal.mergedIntoId, contentType: "PARISH", isPublished: true },
      select: { id: true, slug: true, contentType: true },
    })
    .catch(() => null);
  return next && next.id !== id ? next : null;
}
