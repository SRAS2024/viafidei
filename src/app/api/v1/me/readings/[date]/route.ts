import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { MAX_JSON_BODY_BYTES, ok, queryObject, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { SAVED_READING_BODY, savedReadingKey } from "@/lib/api-v1/saved-readings";
import { saveReading, unsaveReading } from "@/lib/data/saved-readings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { date: string };

/**
 * Save a day's readings (idempotent: saving again brings the title up to date). The
 * reading is named as `GET /api/v1/readings` names it: date, `church`, `mass`, `variant`.
 */
export const PUT = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`saved:v1:${user.id}`, "savedItem", { ip: ctx.ip, userId: user.id });
  const key = savedReadingKey(user.id, params.date, queryObject(ctx.url));
  const { title } = await readJsonCapped(ctx, SAVED_READING_BODY, MAX_JSON_BODY_BYTES);
  const saved = await saveReading(key, title);
  return ok({ savedId: saved.id, savedAt: saved.createdAt.toISOString() });
});

/** Remove a saved reading (idempotent). Works before the Agreement is accepted, like removing a favorite. */
export const DELETE = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, params) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`saved:v1:${user.id}`, "savedItem", { ip: ctx.ip, userId: user.id });
  await unsaveReading(savedReadingKey(user.id, params.date, queryObject(ctx.url)));
  return ok(null, { status: 204 });
});
