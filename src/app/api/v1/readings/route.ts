import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { calendarParams, dateFor, readingsFor, resolveCalendar, tzParam } from "@/lib/api-v1/today";
import { isHawaiiTimeZone } from "@/lib/content-shared/calendar/region";

export const dynamic = "force-dynamic";

const QUERY = calendarParams.extend({
  date: z.string(),
  mass: z.enum(["vigil", "day"]).optional(),
  variant: z
    .string()
    .regex(/^[a-z][a-z-]{0,39}$/, "Not a formulary key.")
    .optional(),
  ascension: z.enum(["thursday"]).optional(),
  tz: tzParam.optional(),
});

/** One Mass's readings for a date (docs/api-v1.md §4.7). */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const date = dateFor(query.date, undefined);
  const calendar = resolveCalendar(query, locale, query.tz);
  if (!calendar.id) return ok({ date: query.date, calendar, readings: null });
  return ok({
    date: query.date,
    calendar,
    readings: await readingsFor(date, calendar.id, {
      mass: query.mass ?? null,
      variant: query.variant ?? null,
      ascensionThursday: query.ascension === "thursday",
      hawaii: isHawaiiTimeZone(query.tz),
      englandOnly: calendar.country === "GB",
    }),
  });
});
