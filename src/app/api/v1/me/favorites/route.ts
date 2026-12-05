import { z } from "zod";

import { summariesFor } from "@/lib/api-v1/account";
import {
  ok,
  parseWith,
  queryObject,
  requireAuth,
  v1Route,
  zPage,
  zPageSize,
} from "@/lib/api-v1/http";
import { API_TYPES, contentTypeOf } from "@/lib/api-v1/types";
import { parishWithdrawalReason } from "@/lib/api-v1/items";
import { listSavedContent } from "@/lib/data/saved";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const QUERY = z.object({
  type: z.enum(API_TYPES).optional(),
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
});

/**
 * The member's favorites of every type, newest first. Each is keyed by the item's id,
 * so it survives a slug change; `item` is the same summary lists use. A favorite whose item
 * was withdrawn (and nothing took its place) stays, with `withdrawn: { reason }`.
 */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(QUERY, queryObject(ctx.url));
  const rows = await listSavedContent(
    user.id,
    query.type ? [contentTypeOf(query.type)] : undefined,
    { includeWithdrawn: true },
  );
  const start = (query.page - 1) * query.pageSize;
  const slice = rows.slice(start, start + query.pageSize);
  const summaries = await summariesFor(
    slice.map((row) => row.content),
    ctx.locale,
  );
  // A withdrawn favorite stays in the list, marked, so the app can say so (docs §7.2).
  const withdrawn = await Promise.all(
    slice.map(async (row) =>
      !row.withdrawn
        ? null
        : {
            reason:
              String(row.contentType) === "PARISH"
                ? ((await parishWithdrawalReason(row.contentId)).reason ?? null)
                : null,
          },
    ),
  );
  return ok({
    items: slice.map((row, i) => ({
      favoriteId: row.id,
      savedAt: row.savedAt.toISOString(),
      item: summaries[i],
      ...(withdrawn[i] ? { withdrawn: withdrawn[i] } : {}),
    })),
    page: {
      number: query.page,
      size: query.pageSize,
      total: rows.length,
      count: Math.max(1, Math.ceil(rows.length / query.pageSize)),
    },
  });
});
