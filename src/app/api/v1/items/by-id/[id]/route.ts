import { z } from "zod";

import { ok, parseWith, queryObject, v1RouteWith } from "@/lib/api-v1/http";
import { detailFor, itemById } from "@/lib/api-v1/items";

export const dynamic = "force-dynamic";

const ID = z.string().regex(/^[a-z0-9]{8,64}$/i, "Not an item id.");
const QUERY = z.object({ weekday: z.coerce.number().int().min(0).max(6).optional() });

/** One item by its stable id (docs/api-v1.md §4.4). */
export const GET = v1RouteWith<{ id: string }>(
  { policy: "apiRead", cache: "content" },
  async ({ url, locale }, { id }) => {
    const { weekday } = parseWith(QUERY, queryObject(url));
    const item = await itemById(parseWith(ID, id));
    return ok(await detailFor(item, locale, weekday));
  },
);
