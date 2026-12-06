import { z } from "zod";

import {
  ok,
  parseWith,
  queryObject,
  requireAuth,
  v1Route,
  zPage,
  zPageSize,
} from "@/lib/api-v1/http";
import { presentSavedReading } from "@/lib/api-v1/saved-readings";
import { listSavedReadings } from "@/lib/data/saved-readings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const QUERY = z.object({
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
});

/** The readings the member saved (docs/api-v1.md §7.9), newest saved first. */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(QUERY, queryObject(ctx.url));
  const { rows, total } = await listSavedReadings(user.id, {
    take: query.pageSize,
    skip: (query.page - 1) * query.pageSize,
  });
  return ok({
    items: rows.map(presentSavedReading),
    page: {
      number: query.page,
      size: query.pageSize,
      total,
      count: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  });
});
