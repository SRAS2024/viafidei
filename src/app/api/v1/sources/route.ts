import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { sourcesPage } from "@/lib/api-v1/sources";
import { parseSourceQuery } from "@/lib/data/sources";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  letter: z.string().max(2).optional(),
  page: z.string().max(5).optional(),
});

/** Every source, alphabetically, 50 to a page (docs/api-v1.md §4.12). */
export const GET = v1Route({ policy: "apiRead", cache: "content" }, async ({ url, locale }) => {
  const q = parseWith(QUERY, queryObject(url));
  const { letter, page } = parseSourceQuery(q.letter, q.page);
  return ok(await sourcesPage(letter, page, locale));
});
