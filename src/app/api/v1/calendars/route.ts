import { CALENDAR_NAME_KEYS, calendarNoteKey } from "@/lib/content-shared/calendar/names";
import { z } from "zod";

import { ok, parseWith, queryObject, v1Route } from "@/lib/api-v1/http";
import { countryParam, tzParam } from "@/lib/api-v1/today";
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
  country: countryParam.optional(),
  tz: tzParam.optional(),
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
        const spec = resolveCalendarSpec(church, region.country, {
          unknownRegion: region.source === "unknown",
        });
        return {
          church,
          name: t(churchLabelKey(church)),
          // Which computed calendar answers the Latin Church ("roman-us", a national one
          // such as "roman-ca", or "roman-general"), its name and what it must say.
          calendar: spec.engine,
          calendarName: spec.engine ? t(CALENDAR_NAME_KEYS[spec.engine]) : null,
          calendarNote:
            spec.engine && calendarNoteKey(spec.engine, spec.country)
              ? t(calendarNoteKey(spec.engine, spec.country)!)
              : null,
          levels: spec.levels,
          reason: spec.reason,
          officialCalendar: spec.officialCalendar,
          ...(church === "byzantine" ? { chooseFrom: byzantineChurchesFor(region.country) } : {}),
        };
      }),
    })),
  });
});
