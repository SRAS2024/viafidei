import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { calendarParams, dateFor, readingsWeek } from "@/lib/api-v1/today";

export const dynamic = "force-dynamic";

const QUERY = calendarParams.extend({
  /** The first day (YYYY-MM-DD); today in `tz` when absent. */
  start: z.string().optional(),
  tz: z.string().max(64).optional(),
});

/**
 * Seven days of the day's readings for a Church and region: the apps' daily reading
 * reminder downloads one week at a time while it is switched on (owner item 33).
 */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const start = dateFor(query.start, query.tz);
  return ok(await readingsWeek(start, query, locale, query.tz));
});
