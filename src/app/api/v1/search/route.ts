import { z } from "zod";

import { ok, parseWith, queryObject, v1Route, zPage, zPageSize } from "@/lib/api-v1/http";
import { searchAll } from "@/lib/api-v1/search";
import { isApiType, type ApiType } from "@/lib/api-v1/types";
import { parseSearchQuery } from "@/lib/content-shared/list-search";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  q: z
    .string()
    .transform((q) => parseSearchQuery(q))
    .refine((q) => q.length > 0, "A search needs at least one character."),
  types: z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (!raw) return null;
      const list = raw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      for (const t of list) {
        if (!isApiType(t)) {
          ctx.addIssue({ code: "custom", message: `Unknown type "${t}".` });
          return z.NEVER;
        }
      }
      return list as ApiType[];
    }),
  page: zPage,
  pageSize: zPageSize(30, 100),
});

/** One ranked search across every type, exact titles first (docs/api-v1.md §4.5). */
export const GET = v1Route({ policy: "apiSearch", cache: "search" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  return ok(await searchAll({ ...query, locale }));
});
