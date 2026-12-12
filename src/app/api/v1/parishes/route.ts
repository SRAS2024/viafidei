import { z } from "zod";

import { ok, parseWith, queryObject, v1Route, zPage, zPageSize, zQuery } from "@/lib/api-v1/http";
import { listParishes } from "@/lib/api-v1/sections";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  q: zQuery,
  filter: z.enum(["parish", "cathedral", "basilica", "shrine", "chapel"]).optional(),
  page: zPage,
  pageSize: zPageSize(30, 100),
});

/** The parish directory searched by name, town or region (docs/api-v1.md §4.8). */
export const GET = v1Route({ policy: "apiSearch", cache: "content" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const result = await listParishes({
    filter: query.filter ?? null,
    q: query.q,
    page: query.page,
    pageSize: query.pageSize,
    locale,
  });
  return ok({
    filter: result.filter,
    q: query.q,
    items: result.items,
    page: {
      number: query.page,
      size: query.pageSize,
      total: result.total,
      count: Math.max(1, Math.ceil(result.total / query.pageSize)),
    },
  });
});
