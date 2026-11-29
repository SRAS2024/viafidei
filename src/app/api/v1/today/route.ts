import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { calendarParams, dateFor, todayFeed } from "@/lib/api-v1/today";

export const dynamic = "force-dynamic";

const QUERY = calendarParams.extend({
  date: z.string().optional(),
  tz: z.string().max(64).optional(),
});

/** The liturgical day, readings, saints and prayer of the day (docs/api-v1.md §4.6). */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const date = dateFor(query.date, query.tz);
  return ok(await todayFeed(date, query, locale, query.tz));
});
