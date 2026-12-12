import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { MAX_JSON_BODY_BYTES, ok, requireAuth, v1Route, V1Error } from "@/lib/api-v1/http";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { PRAYER_DAYS_CHANGE, prayerDaysChange } from "@/lib/api-v1/prayer-days";
import { changePrayerDays, listPrayerDays } from "@/lib/data/prayer-days";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The days the member prayed (docs/api-v1.md §7.10), newest first, all of them. */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  return ok({ days: await listPrayerDays(user.id) });
});

/**
 * Clear, remove and add days, in that order and all or nothing, and answer with the days
 * kept afterwards. Sending the same change again does no harm. Only a change that adds a
 * day waits for the Agreement; erasing always works, like removing a favorite.
 */
export const PATCH = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`saved:v1:${user.id}`, "savedItem", { ip: ctx.ip, userId: user.id });
  const sent = await readJsonCapped(ctx, PRAYER_DAYS_CHANGE, MAX_JSON_BODY_BYTES);
  if (sent.add.length > 0) await requireAgreedAuth(ctx);
  const days = await changePrayerDays(user.id, prayerDaysChange(sent));
  if (days === null) {
    // The account was deleted after the token was checked: the token is worth nothing now.
    throw new V1Error("unauthorized", "The access token is not valid or has expired.", {
      reason: "invalid_token",
    });
  }
  return ok({ days });
});
