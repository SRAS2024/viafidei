import { z } from "zod";

import { notFound, ok, parseWith, queryObject, v1RouteWith, zSlug } from "@/lib/api-v1/http";
import { detailFor, itemByTypeAndSlug } from "@/lib/api-v1/items";
import { isApiType } from "@/lib/api-v1/types";

export const dynamic = "force-dynamic";

const QUERY = z.object({ weekday: z.coerce.number().int().min(0).max(6).optional() });

/** One item, normalized for the apps (docs/api-v1.md §4.4). */
export const GET = v1RouteWith<{ type: string; slug: string }>(
  { policy: "apiRead", cache: "content" },
  async ({ url, locale }, { type, slug }) => {
    if (!isApiType(type)) throw notFound("No item type has this name.");
    const safeSlug = parseWith(zSlug, slug);
    const { weekday } = parseWith(QUERY, queryObject(url));
    const item = await itemByTypeAndSlug(type, safeSlug);
    return ok(await detailFor(item, locale, weekday));
  },
);
