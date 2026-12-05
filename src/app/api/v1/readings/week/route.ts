import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import {
  calendarParams,
  dateFor,
  FIXED_WEEK_CACHE,
  readingsWeek,
  tzParam,
} from "@/lib/api-v1/today";

export const dynamic = "force-dynamic";

const QUERY = calendarParams.extend({
  /** The first day (YYYY-MM-DD); today in `tz` when absent. */
  start: z.string().optional(),
  tz: tzParam.optional(),
});

/**
 * Seven days of the day's readings for a Church and region: the apps' daily reading
 * reminder downloads one week at a time while it is switched on (owner item 33).
 */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async (ctx) => {
  const query = parseWith(QUERY, queryObject(ctx.url));
  const start = dateFor(query.start, query.tz, "start");
  const week = await readingsWeek(start, query, ctx.locale, query.tz);
  // A dated week whose every day has its full text never changes: cached for a day (a
  // week in shared caches), unless the request carried a token. A week with no `start`
  // means "from today", which changes daily, so it keeps the daily cache.
  const headers: Record<string, string> =
    week.complete && query.start !== undefined && !ctx.bearerSent
      ? { "cache-control": FIXED_WEEK_CACHE }
      : {};
  return ok(week, { headers });
});
