import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { notFound, ok, parseWith, requireAuth, v1RouteWith, zSlug } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { contentTypeOf, isApiType } from "@/lib/api-v1/types";
import { saveContent, unsaveContent } from "@/lib/data/saved";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { type: string; slug: string };

function target(type: string, slug: string) {
  if (!isApiType(type)) throw notFound("No item type has this name.");
  return { contentType: contentTypeOf(type), slug: parseWith(zSlug, slug) };
}

/** Save an item (idempotent). An old slug saves the item it now means. */
export const PUT = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`saved:v1:${user.id}`, "savedItem", { ip: ctx.ip, userId: user.id });
  const { contentType, slug } = target(params.type, params.slug);
  const outcome = await saveContent(user.id, contentType, slug);
  if (!outcome.ok) throw notFound("No published item has this type and slug.");
  return ok({ favoriteId: outcome.favoriteId, savedAt: outcome.savedAt.toISOString() });
});

/** Remove a favorite (idempotent). */
export const DELETE = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`saved:v1:${user.id}`, "savedItem", { ip: ctx.ip, userId: user.id });
  const { contentType, slug } = target(params.type, params.slug);
  await unsaveContent(user.id, contentType, slug);
  return ok(null, { status: 204 });
});
