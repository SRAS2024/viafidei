import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { calendarParams, dateFor, FIXED_WEEK_CACHE, readingsWeek } from "@/lib/api-v1/today";

export const dynamic = "force-dynamic";

const QUERY = calendarParams.extend({ start: z.string() });

/**
 * A week of the day's readings for the apps' daily reading reminder
 * (docs/api-v1.md §4.12). A week whose every day has its full text never changes and is
 * cached for a day (a week in shared caches); any other answer is cached like today's.
 */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async (ctx) => {
  const query = parseWith(QUERY, queryObject(ctx.url));
  const start = dateFor(query.start, undefined);
  const week = await readingsWeek(start, query, ctx.locale);
  const headers: Record<string, string> =
    week.complete && !ctx.bearerSent ? { "cache-control": FIXED_WEEK_CACHE } : {};
  return ok(week, { headers });
});
