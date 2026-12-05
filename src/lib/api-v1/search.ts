/**
 * Global search (docs/api-v1.md §4.5): one ranked list in the website's order, the site's
 * own pages first and the parishes after them, each part exact titles first; parishes are
 * presented through presentParish.
 */
import type { ChecklistContentType } from "@prisma/client";

import { prisma } from "@/lib/db";
import { searchPublishedRanked } from "@/lib/data/published";
import type { Locale } from "@/lib/i18n/locales";

import { presentParishSummaries } from "./present/parish";
import { presentSummaries } from "./present/summary";
import type { ApiType } from "./types";
import { contentTypeOf } from "./types";

export async function searchAll(opts: {
  q: string;
  types: ApiType[] | null;
  page: number;
  pageSize: number;
  locale: Locale;
}) {
  const contentTypes: ChecklistContentType[] | undefined = opts.types?.map(contentTypeOf);
  const { hits, total, indexed } = await searchPublishedRanked(opts.q, {
    page: opts.page,
    pageSize: opts.pageSize,
    types: contentTypes,
  });
  const parishIds = hits.filter((h) => h.contentType === "PARISH").map((h) => h.id);
  const parishRows = parishIds.length
    ? await prisma.publishedContent.findMany({
        where: { id: { in: parishIds }, isPublished: true },
        select: { id: true, slug: true, title: true, payload: true },
      })
    : [];
  const [parishes, others] = await Promise.all([
    presentParishSummaries(
      parishRows.map((r) => ({ ...r, payload: (r.payload ?? {}) as Record<string, unknown> })),
      opts.locale,
    ),
    presentSummaries(
      hits.filter((h) => h.contentType !== "PARISH"),
      opts.locale,
    ),
  ]);
  const byId = new Map<string, object>([
    ...parishes.map((p) => [p.id, p] as const),
    ...others.map((o) => [o.id, o] as const),
  ]);
  const items = hits.flatMap((hit) => {
    const row = byId.get(hit.id);
    return row ? [{ ...row, typeLabel: hit.typeLabel, tier: hit.tier }] : [];
  });
  return {
    q: opts.q,
    items,
    page: {
      number: opts.page,
      size: opts.pageSize,
      total,
      count: Math.max(1, Math.ceil(total / opts.pageSize)),
    },
    indexed,
  };
}
