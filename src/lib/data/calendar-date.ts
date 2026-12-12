/** A calendar date in a request's body: a journal entry's date, a goal's due date. */
import { z } from "zod";

import { parseCivilDate } from "@/lib/content-shared/liturgical-calendar";

/** The database's form of it (midnight UTC), or what was expected. */
function dateOf(raw: string, ctx: z.RefinementCtx): Date {
  const date = parseCivilDate(raw);
  if (date) return date;
  ctx.addIssue({
    code: "custom",
    message: "Expected a real date, YYYY-MM-DD, between 1970-01-01 and 2099-12-31.",
  });
  return z.NEVER;
}

/** "YYYY-MM-DD", as the apps send a date. */
export const calendarDate = z.string({ message: "Expected YYYY-MM-DD." }).transform(dateOf);

/** The same date as the website's goal forms send it: the moment its day starts in UTC. */
export const calendarDateTime = z
  .string({ message: "Expected a date." })
  .datetime()
  .transform((raw, ctx) => dateOf(raw.slice(0, 10), ctx));
