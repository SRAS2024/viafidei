import { z } from "zod";

import { listHistory } from "@/lib/api-v1/history";
import { ok, parseWith, queryObject, v1Route, zPage, zPageSize, zQuery } from "@/lib/api-v1/http";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  theme: z
    .string()
    .regex(/^[a-z]{1,20}$/, "Not a theme.")
    .optional(),
  era: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/, "Not an era.")
    .optional(),
  q: zQuery,
  order: z.enum(["oldest", "newest"]).optional().default("oldest"),
  year: z.coerce.number().int().min(1).max(2100).optional(),
  page: zPage,
  pageSize: zPageSize(60, 100),
});

/** The Church history timeline, as /history filters and orders it (docs/api-v1.md §4.3). */
export const GET = v1Route({ policy: "apiRead", cache: "content" }, async ({ url }) => {
  const query = parseWith(QUERY, queryObject(url));
  return ok(
    await listHistory({
      theme: query.theme ?? null,
      era: query.era ?? null,
      q: query.q,
      order: query.order,
      year: query.year ?? null,
      page: query.page,
      pageSize: query.pageSize,
    }),
  );
});
