import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import {
  byzantineChurchesFor,
  CHURCH_GROUPS,
  churchLabelKey,
  traditionLabelKey,
} from "@/lib/content-shared/calendar/churches";
import { regionFor, TZDB_VERSION } from "@/lib/content-shared/calendar/region";
import { resolveCalendarSpec } from "@/lib/content-shared/calendar/registry";
import { createTranslator } from "@/lib/i18n/translator";

export const dynamic = "force-dynamic";

const QUERY = z.object({
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/, "An ISO 3166-1 alpha-2 country code.")
    .optional(),
  tz: z.string().max(64).optional(),
});

/**
 * Every Church the calendar offers, grouped by tradition, with names in the asked
 * language and, for the region given (?country, else ?tz), what Via Fidei has verified
 * for each ("day", "readings", "paschal") and why the rest is not shown. The apps read
 * their Church list from here instead of carrying their own.
 */
export const GET = v1Route({ policy: "apiRead", cache: "daily" }, async ({ url, locale }) => {
  const query = parseWith(QUERY, queryObject(url));
  const t = createTranslator(locale);
  const region = regionFor(query.country, query.tz);
  return ok({
    country: region.country,
    regionSource: region.source,
    tzdb: TZDB_VERSION,
    traditions: CHURCH_GROUPS.map((g) => ({
      tradition: g.tradition,
      name: t(traditionLabelKey(g.tradition)),
      churches: g.churches.map((church) => {
        const spec = resolveCalendarSpec(church, region.country);
        return {
          church,
          name: t(churchLabelKey(church)),
          levels: spec.levels,
          reason: spec.reason,
          officialCalendar: spec.officialCalendar,
          ...(church === "byzantine" ? { chooseFrom: byzantineChurchesFor(region.country) } : {}),
        };
      }),
    })),
  });
});
