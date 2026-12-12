/**
 * The today feed and readings (docs/api-v1.md §4.6, §4.7).
 *
 * The calendar parameters (church, country, diocese) are accepted now so apps can
 * send them from day one. Only the Roman calendars the engine computes are answered
 * (the United States, and the General Roman Calendar elsewhere, said to be so). For
 * any other Church the answer is a plain "not yet available": Roman data is never
 * returned under another Church's name.
 */
import { z } from "zod";

import { loadReadingsView } from "@/app/liturgy/readings/load-readings";
import type { ReadingsView } from "@/app/liturgy/readings/readings-view";
import {
  civilDate,
  liturgicalColorLabel,
  isUsLocalNormHolyDay,
  liturgicalObligationLabel,
  liturgicalRankLabel,
  parseCivilDate,
  resolveLiturgicalDay,
  type LiturgicalCalendarId,
} from "@/lib/content-shared/liturgical-calendar";
import { listPublishedBySlugs, listSaintsForFeast } from "@/lib/data/published";
import { prayerOfTheDay } from "@/lib/data/prayer-of-the-day";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

import { CHURCH_IDS } from "@/lib/content-shared/calendar/churches";
import { CALENDAR_NAME_KEYS, calendarNoteKey } from "@/lib/content-shared/calendar/names";
import {
  frameOf,
  paschaOf,
  resolveCalendarSpec,
  type CalendarLevel,
  type CalendarSource,
  type UnavailableReason,
} from "@/lib/content-shared/calendar/registry";

import {
  isCountryCode,
  isHawaiiTimeZone,
  isValidTimeZone,
  regionFor,
  type RegionSource,
} from "@/lib/content-shared/calendar/region";

import { V1Error } from "./http";
import { presentSummaries } from "./present/summary";
import { absoluteUrl } from "./types";

/**
 * The Churches an app may name (the Rite menu's twelve, in the API's spelling, and the
 * other Churches sui iuris). Only "roman" is computed today.
 */
export const CHURCHES = CHURCH_IDS;

export type Church = (typeof CHURCHES)[number];

/** An ISO 3166-1 alpha-2 country the calendar knows; anything else is a 400, never the US. */
export const countryParam = z
  .string()
  .regex(
    /^[A-Za-z]{2}(-[A-Za-z]{3})?$/,
    "An ISO 3166-1 alpha-2 country code (or GB-ENG, GB-WLS, GB-SCT, GB-NIR).",
  )
  .transform((c) => c.toUpperCase())
  .refine((c) => isCountryCode(c), "Not a country the calendar knows.");

/** An IANA time zone the platform accepts; anything else is a 400. */
export const tzParam = z
  .string()
  .max(64)
  .refine((tz) => isValidTimeZone(tz), "Expected an IANA time zone such as America/New_York.");

export const calendarParams = z.object({
  church: z.enum(CHURCHES).optional().default("roman"),
  country: countryParam.optional().transform((c) => c ?? null),
  diocese: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,119}$/, "A diocese slug.")
    .optional()
    .transform((d) => d ?? null),
});

export type CalendarParams = z.infer<typeof calendarParams>;

export interface ResolvedCalendar {
  church: Church;
  country: string | null;
  diocese: string | null;
  dioceseApplied: boolean;
  /** True when the whole liturgical day is answered. */
  available: boolean;
  id: LiturgicalCalendarId | null;
  name: string | null;
  note: string | null;
  message: string | null;
  /** What has been verified for this Church and region ("day", "readings", "frame", "paschal"). */
  levels: CalendarLevel[];
  /** Why the day is not answered: "choose-church", "orthodox-easter-region", "not-yet". */
  reason: UnavailableReason | null;
  /** The Church's own official calendar, when the answer is incomplete and one is online. */
  officialCalendar: CalendarSource | null;
  /** Where the country came from: "chosen" (?country), "timeZone" (?tz), "unknown" (a ?tz
   *  that names no country: the General Roman Calendar, never the US) or "default". */
  regionSource: RegionSource;
}

const REASON_MESSAGE: Record<UnavailableReason, string> = {
  "choose-church": "api.calendar.chooseChurch",
  "orthodox-easter-region": "api.calendar.orthodoxEasterRegion",
  "not-yet": "api.calendar.notYetAvailable",
};

/**
 * Which calendar answers these parameters, or none (never a stand-in). The decision is
 * the calendar registry's (src/lib/content-shared/calendar/registry.ts): only the Latin
 * Church answers a whole day; another Church answers only what its own source confirms.
 */
export function resolveCalendar(
  params: CalendarParams,
  locale: Locale,
  timeZone?: string | null,
): ResolvedCalendar {
  const t = createTranslator(locale);
  // A country the app names wins; else the phone's time zone says it.
  const region = regionFor(params.country, timeZone);
  const spec = resolveCalendarSpec(params.church, region.country, {
    unknownRegion: region.source === "unknown",
  });
  const base = {
    church: params.church,
    country: spec.country,
    diocese: params.diocese,
    dioceseApplied: false,
    levels: spec.levels,
    reason: spec.reason,
    officialCalendar: spec.officialCalendar,
    regionSource: region.source,
  };
  if (!spec.engine) {
    return {
      ...base,
      available: false,
      id: null,
      name: null,
      note: null,
      // The whole day is not answered. Where a frame is shown, the frame carries its own
      // message (a client that does not show frames, and /readings, keep this one).
      message: t(REASON_MESSAGE[spec.reason ?? "not-yet"]),
    };
  }
  return {
    ...base,
    available: true,
    id: spec.engine,
    name: t(CALENDAR_NAME_KEYS[spec.engine]),
    note: calendarNoteKey(spec.engine, spec.country)
      ? t(calendarNoteKey(spec.engine, spec.country)!)
      : null,
    message: null,
  };
}

/** Pascha (Easter) of the date's year, where the Church's own source confirms it. */
export function paschaFor(calendar: ResolvedCalendar, date: Date) {
  const spec = resolveCalendarSpec(calendar.church, calendar.country, {
    unknownRegion: calendar.regionSource === "unknown",
  });
  return paschaOf(spec, date.getUTCFullYear());
}

/**
 * The Eastern frame of a date (seasons, great feasts, fasting season; on Byzantine Sundays
 * the tone and Matins Gospel), where the Church's own calendars confirm it; else null.
 * The saints of each day and the readings are not part of it, and `message` says so.
 */
export function frameFor(calendar: ResolvedCalendar, date: Date, locale: Locale) {
  const spec = resolveCalendarSpec(calendar.church, calendar.country, {
    unknownRegion: calendar.regionSource === "unknown",
  });
  const answer = frameOf(spec, date);
  if (!answer) return null;
  const { day, source } = answer;
  const t = createTranslator(locale);
  return {
    message: t("api.calendar.frameOnly"),
    date: day.date,
    pascha: day.pascha,
    season: day.season,
    seasonLabel: day.seasonLabel,
    commemorations: day.commemorations.map((c) => ({
      key: c.key,
      name: c.name,
      rank: c.rank,
      cycle: c.cycle,
      // A day of obligation in this Church (its own calendar or law says so).
      obligation: c.obligation === true,
    })),
    fast: day.fast,
    // The season and the fast in the requested language (the names above are English).
    labels: {
      season: t(`calendar.frame.season.${day.season}`),
      fast: day.fast ? t(`calendar.frame.fast.${day.fast.key}`) : null,
      voluntary: day.fast?.voluntary ? t("calendar.frame.voluntary") : null,
    },
    tone: day.tone,
    matinsGospel: day.matinsGospel,
    // "old": the fixed cycle is kept by the Julian calendar, 13 days after the civil date.
    fixedStyle: day.fixedStyle,
    fixedDate: day.fixedDate,
    // Not part of the frame: said so, never filled from another Church.
    saintsIncluded: false,
    readingsIncluded: false,
    source,
    // The names, seasonLabel and fast.name are English; `labels` is in the request's language.
    lang: "en",
    labelsLang: locale,
  };
}

/** Today's civil date in an IANA time zone ("2026-11-28"). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    throw new V1Error("invalid_request", "tz is not a known IANA time zone.", {
      issues: [{ path: "tz", message: "Expected an IANA time zone such as America/New_York." }],
    });
  }
}

/** A civil date the calendar covers, from `date`, or today in `tz`. */
export function dateFor(raw: string | undefined, tz: string | undefined, path = "date"): Date {
  const iso = raw ?? todayIn(tz ?? "America/New_York");
  const date = parseCivilDate(iso);
  if (!date) {
    throw new V1Error("invalid_request", `${path} is not a date the calendar covers.`, {
      issues: [{ path, message: "Expected YYYY-MM-DD between 1970-01-01 and 2099-12-31." }],
    });
  }
  return date;
}

/** A real calendar date in a request's body, as the Date (midnight UTC) the database keeps. */
export const calendarDate = z.string({ message: "Expected YYYY-MM-DD." }).transform((raw, ctx) => {
  const date = parseCivilDate(raw);
  if (date) return date;
  ctx.addIssue({
    code: "custom",
    message: "Expected a real date, YYYY-MM-DD, between 1970-01-01 and 2099-12-31.",
  });
  return z.NEVER;
});

/** The liturgical day as the app shows it. */
export function presentDay(
  date: Date,
  calendar: LiturgicalCalendarId,
  opts: { hawaii?: boolean; englandOnly?: boolean } = {},
) {
  const day = resolveLiturgicalDay(date, { calendar });
  // "GB" from a time zone alone: England's calendar answers, but its holy days are
  // England and Wales's (Northern Ireland and Scotland keep others), so none is stated
  // as fact and the label says where it holds.
  const englandOnly = opts.englandOnly === true;
  // In Hawaii, January 1, August 15 and November 1 are not holy days of obligation: the
  // Diocese of Honolulu keeps two (HONOLULU_HOLY_DAYS_SOURCE).
  const honolulu = opts.hawaii === true && isUsLocalNormHolyDay(day);
  return {
    date: day.date,
    season: day.season,
    seasonLabel: day.seasonLabel,
    celebration: day.celebration,
    rank: day.rank,
    rankLabel: liturgicalRankLabel(day),
    color: day.color,
    colorOptions: [...day.colorOptions],
    colorLabel: liturgicalColorLabel(day),
    sundayCycle: day.sundayCycle,
    weekdayCycle: day.weekdayCycle,
    weekOfSeason: day.weekOfSeason,
    isSunday: day.isSunday,
    // Holy days are each country's to set: the General Roman Calendar answers for no
    // country, so it has none; the United States' and the national calendars' are verified.
    holyDayOfObligation:
      calendar !== "roman-general" && !englandOnly ? day.isHolyDayOfObligation && !honolulu : null,
    obligationLabel:
      calendar === "roman-general"
        ? null
        : englandOnly
          ? day.isHolyDayOfObligation
            ? "Holy day of obligation in England and Wales"
            : null
          : liturgicalObligationLabel(day, { hawaii: opts.hawaii }),
    // The engine's labels are English; they are marked so.
    lang: "en",
  };
}

/** The readings view with the website's page-relative links made absolute. */
export function presentReadings(
  view: ReadingsView,
  calendar: LiturgicalCalendarId = "roman-us",
  opts: { hawaii?: boolean; englandOnly?: boolean } = {},
) {
  const abs = (href: string | null) => (href ? absoluteUrl(href) : null);
  const us = calendar === "roman-us";
  // Holy days: the General Roman Calendar answers for no country (see presentDay).
  const verified = calendar !== "roman-general" && opts.englandOnly !== true;
  // The framing is the day the Mass belongs to (a vigil's is the next day's): in Hawaii
  // its January 1, August 15 or November 1 is not a holy day of obligation.
  const honolulu =
    us &&
    opts.hawaii === true &&
    typeof view.framing?.date === "string" &&
    isUsLocalNormHolyDay(resolveLiturgicalDay(civilDate(view.framing.date), { calendar }));
  // USCCB's page is offered only when it is this day's (the view withholds it otherwise),
  // and holy days are each country's to set: only the United States' are verified.
  const sourceUrl = view.sourceUrl || null;
  return {
    ...view,
    sourceUrl,
    sourceName: sourceUrl ? view.sourceName : null,
    framing: view.framing
      ? {
          ...view.framing,
          sourceUrl: sourceUrl ? view.framing.sourceUrl : null,
          isHolyDayOfObligation: verified ? view.framing.isHolyDayOfObligation && !honolulu : null,
        }
      : view.framing,
    href: undefined,
    eveningByDefault: undefined,
    url: absoluteUrl(view.href),
    eveningUrl: abs(view.eveningHref),
    eveningHref: undefined,
    masses: view.masses.map((m) => ({ ...m, href: undefined, url: absoluteUrl(m.href) })),
    formularies: view.formularies.map((m) => ({ ...m, href: undefined, url: absoluteUrl(m.href) })),
    language: { shown: "en" },
  };
}

export async function readingsFor(
  date: Date,
  calendar: LiturgicalCalendarId,
  opts: {
    mass?: "vigil" | "day" | null;
    variant?: string | null;
    ascensionThursday?: boolean;
    /** The device is in Hawaii (see presentDay). */
    hawaii?: boolean;
    /** England's calendar reached from "GB" alone (see presentDay). */
    englandOnly?: boolean;
  } = {},
) {
  const view = await loadReadingsView(date, {
    mass: opts.mass ?? null,
    variant: opts.variant ?? null,
    calendar: { calendar, ...(opts.ascensionThursday ? { ascensionOnThursday: true } : {}) },
  });
  return presentReadings(view, calendar, { hawaii: opts.hawaii, englandOnly: opts.englandOnly });
}

/**
 * The today feed. The saints of the day are kept by the Roman feast dates, so another
 * Church is given none rather than Roman ones; the prayer of the day is the site's own
 * rotation and is the same for everyone.
 */
export async function todayFeed(
  date: Date,
  params: CalendarParams,
  locale: Locale,
  timeZone?: string | null,
) {
  const calendar = resolveCalendar(params, locale, timeZone);
  const iso = date.toISOString().slice(0, 10);
  const [saints, prayer] = await Promise.all([
    calendar.available
      ? listSaintsForFeast(date.getUTCMonth() + 1, date.getUTCDate()).catch(() => [])
      : Promise.resolve([]),
    prayerOfTheDay(iso).catch(() => null),
  ]);
  const prayerItem = prayer ? (await listPublishedBySlugs("PRAYER", [prayer.slug]))[0] : null;
  const [saintRows, prayerRows] = await Promise.all([
    presentSummaries(saints, locale),
    prayerItem ? presentSummaries([prayerItem], locale) : Promise.resolve([]),
  ]);
  const hawaii = isHawaiiTimeZone(timeZone);
  const englandOnly = calendar.country === "GB";
  const day = calendar.id ? presentDay(civilDate(iso), calendar.id, { hawaii, englandOnly }) : null;
  const readings = calendar.id
    ? await readingsFor(date, calendar.id, { hawaii, englandOnly }).catch(() => null)
    : null;
  return {
    date: iso,
    calendar,
    pascha: paschaFor(calendar, date),
    day,
    frame: frameFor(calendar, date, locale),
    readings,
    saints: saintRows,
    prayerOfTheDay: prayerRows[0] ?? null,
  };
}

/** How many days one readings download holds (the daily reading reminder, item 33). */
export const READINGS_WEEK_DAYS = 7;

/** Cache-Control for a week whose every day already has its full text (it no longer changes). */
export const FIXED_WEEK_CACHE =
  "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800";

/**
 * Seven days of the day's readings for the member's Church and region, for the apps'
 * daily reading reminder: downloaded one week at a time while the reminder is on, so
 * it works off Wi-Fi. A Church whose readings are not yet in Via Fidei gets its seven
 * days with no day and no readings (never another Church's); `calendar` says why.
 * (Reconciled with the agreement lane's version: `end`, `complete` and the long cache
 * for a full-text week are theirs.)
 */
export async function readingsWeek(
  start: Date,
  params: CalendarParams,
  locale: Locale,
  timeZone?: string | null,
) {
  const calendar = resolveCalendar(params, locale, timeZone);
  const dates = Array.from({ length: READINGS_WEEK_DAYS }, (_, i) =>
    new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  );
  const end = dates[dates.length - 1]!;
  if (!parseCivilDate(end)) {
    throw new V1Error("invalid_request", "The week runs past the dates the calendar covers.", {
      issues: [{ path: "start", message: "The last day must be on or before 2099-12-31." }],
    });
  }
  const id = calendar.id;
  const withReadings = id !== null && calendar.levels.includes("readings");
  const hawaii = isHawaiiTimeZone(timeZone);
  const englandOnly = calendar.country === "GB";
  const days = await Promise.all(
    dates.map(async (iso) => ({
      date: iso,
      day: id ? presentDay(civilDate(iso), id, { hawaii, englandOnly }) : null,
      frame: frameFor(calendar, civilDate(iso), locale),
      readings: withReadings
        ? await readingsFor(civilDate(iso), id, { mass: "day", hawaii, englandOnly }).catch(
            () => null,
          )
        : null,
    })),
  );
  return {
    start: dates[0]!,
    end,
    calendar,
    pascha: paschaFor(calendar, start),
    days,
    // True when every day has its full text: the answer will not change, and is cached long.
    complete: withReadings && days.every((d) => d.readings?.hasText === true),
  };
}
