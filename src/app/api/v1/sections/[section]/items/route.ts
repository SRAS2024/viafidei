import { z } from "zod";

import {
  notFound,
  ok,
  parseWith,
  queryObject,
  v1RouteWith,
  zPage,
  zPageSize,
  zQuery,
} from "@/lib/api-v1/http";
import { isSectionKey, SECTIONS } from "@/lib/api-v1/sections";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  filter: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/, "Not a filter key.")
    .optional(),
  q: zQuery,
  page: zPage,
  pageSize: zPageSize(30, 100),
});

/**
 * One section's items, with the website's filter, search and order (docs/api-v1.md §4.2). Every
 * page of the parishes is looked up among all of them, as a search is, and counted as one.
 */
export const GET = v1RouteWith<{ section: string }>(
  {
    policy: ({ section }) => (section === "parishes" ? "apiSearch" : "apiRead"),
    cache: "content",
  },
  async ({ url, locale }, { section }) => {
    if (!isSectionKey(section)) throw notFound("No section has this key.");
    const query = parseWith(QUERY, queryObject(url));
    const result = await SECTIONS[section].list({
      filter: query.filter ?? null,
      q: query.q,
      page: query.page,
      pageSize: query.pageSize,
      locale,
    });
    return ok({
      section,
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
  },
);
