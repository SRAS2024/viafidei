import { z } from "zod";

import { notFound, ok, parseWith, queryObject, v1RouteWith } from "@/lib/api-v1/http";
import { itemByTypeAndSlug, offlineBundle } from "@/lib/api-v1/items";
import { isApiType } from "@/lib/api-v1/types";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  voice: z.enum(["female", "male"]).optional().default("female"),
  rate: z
    .enum(["1", "1.25", "1.5"])
    .optional()
    .default("1")
    .transform((r) => Number(r) as 1 | 1.25 | 1.5),
  chosen: z.enum(["la", "el"]).optional(),
  set: z.enum(["joyful", "sorrowful", "glorious", "luminous"]).optional(),
  weekday: z.coerce.number().int().min(0).max(6).optional(),
});

/**
 * Everything one item needs offline, audio playlists included (docs/api-v1.md §4.10). An old,
 * nearly right or re-filed slug answers 308 to the bundle at the item's current address.
 */
export const GET = v1RouteWith<{ type: string; slug: string }>(
  { policy: "apiBundle", cache: "content" },
  async ({ url, locale }, { type, slug }) => {
    if (!isApiType(type)) throw notFound("No item type has this name.");
    const query = parseWith(QUERY, queryObject(url));
    const item = await itemByTypeAndSlug(type, slug);
    return ok(
      await offlineBundle(item, {
        locale,
        voice: query.voice,
        rate: query.rate,
        chosen: query.chosen ?? null,
        set: query.set ?? null,
        weekday: query.weekday,
      }),
    );
  },
);
