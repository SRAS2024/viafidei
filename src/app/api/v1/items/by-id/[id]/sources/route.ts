import { z } from "zod";

import { ok, parseWith, v1RouteWith } from "@/lib/api-v1/http";
import { itemById } from "@/lib/api-v1/items";
import { presentItemSources } from "@/lib/api-v1/sources";

export const dynamic = "force-dynamic";

const ID = z.string().regex(/^[a-z0-9]{8,64}$/i, "Not an item id.");

/** One item's sources, by its stable id (docs/api-v1.md §4.12). */
export const GET = v1RouteWith<{ id: string }>(
  { policy: "apiRead", cache: "content" },
  async ({ locale }, { id }) => {
    const item = await itemById(parseWith(ID, id));
    return ok(presentItemSources(item, locale));
  },
);
