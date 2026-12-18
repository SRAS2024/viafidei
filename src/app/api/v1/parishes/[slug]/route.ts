import { ok, v1RouteWith } from "@/lib/api-v1/http";
import { detailFor, itemByTypeAndSlug } from "@/lib/api-v1/items";

export const dynamic = "force-dynamic";

/**
 * One parish; the same answer as /api/v1/items/parish/{slug} (docs/api-v1.md §4.8), moves
 * included (a parish is only ever sent on to a parish).
 */
export const GET = v1RouteWith<{ slug: string }>(
  { policy: "apiRead", cache: "content" },
  async ({ locale }, { slug }) => {
    const item = await itemByTypeAndSlug("parish", slug);
    return ok(await detailFor(item, locale));
  },
);
