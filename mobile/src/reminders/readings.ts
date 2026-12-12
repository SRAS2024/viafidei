/**
 * The daily reading reminder's week (owner item 33): while the switch is on, one week of
 * the saved Church's readings is downloaded at a time (small, and only then), so Today
 * opens offline on those days and each 8:00 a.m. notice can name the day. Never Saved.
 *
 * `GET /api/v1/readings/week` (docs/api-v1.md §4.14) answers
 * `{ start, end, calendar, days: [{ date, day, readings }], complete }`. A Church whose
 * calendar is not available answers `calendar.available: false` with `days: null`, or
 * (the calendars lane) seven dated days with `day: null, readings: null`: then the
 * reminder says the readings are not available for this Church, and never falls back to
 * Roman readings. When the endpoint cannot be used (an older server, a shape it does not
 * know, no connection) each day is asked of `/today` with the query the Today screen sends.
 */
import { getApiClient } from "@/api";
import type { CalendarInfo, LiturgicalDay, Readings, Today } from "@/api/types";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { civil, readingsNeedRefresh, weekFrom, type ReadingDay } from "./model";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

type WeekDay = { date?: unknown; day?: unknown; readings?: unknown; calendar?: unknown };
type WeekAnswer = { calendar?: unknown; days?: unknown; start?: unknown };

export type WeekParse =
  /** The Church's week: each date with its day (null when that day could not be loaded). */
  | { kind: "days"; days: { date: string; today: Today | null }[] }
  /** The server says this Church's readings are not available (yet). */
  | { kind: "unavailable" }
  /** Not an answer this app can read: ask day by day instead. */
  | { kind: "unknown" };

const isObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

/**
 * Pure and tested: what a `/readings/week` answer says for `church`. Reads the live shape
 * (`calendar` once, `days: [{ date, day, readings }]`), the calendars lane's (unavailable
 * days as `day: null, readings: null`) and an earlier draft (`days` as whole /today answers).
 */
export function parseWeek(answer: unknown, church: string): WeekParse {
  if (!isObject(answer)) return { kind: "unknown" };
  const a = answer as WeekAnswer;
  const calendar = isObject(a.calendar) ? (a.calendar as unknown as CalendarInfo) : null;
  if (calendar) {
    if (typeof calendar.church === "string" && calendar.church !== church) {
      return { kind: "unknown" };
    }
    if (calendar.available === false) return { kind: "unavailable" };
  }
  if (!Array.isArray(a.days)) {
    return calendar && a.days === null ? { kind: "unavailable" } : { kind: "unknown" };
  }
  const list = a.days as WeekDay[];
  if (!list.every((d) => isObject(d) && typeof d.date === "string" && DATE.test(d.date))) {
    return { kind: "unknown" };
  }
  // An earlier draft: each day a whole /today answer with its own calendar.
  if (!calendar) {
    if (!list.every((d) => isObject(d.calendar))) return { kind: "unknown" };
    const own = list as unknown as Today[];
    if (own.some((d) => d.calendar.church !== church)) return { kind: "unknown" };
    if (own.every((d) => d.calendar.available === false)) return { kind: "unavailable" };
    return { kind: "days", days: own.map((d) => ({ date: d.date, today: d })) };
  }
  // The Church's days are not verified: dated entries with nothing in them.
  if (list.length > 0 && list.every((d) => d.day == null && d.readings == null)) {
    return { kind: "unavailable" };
  }
  return {
    kind: "days",
    days: list.map((d) => ({
      date: d.date as string,
      today:
        d.day == null && d.readings == null
          ? null
          : {
              date: d.date as string,
              calendar,
              day: isObject(d.day) ? (d.day as unknown as LiturgicalDay) : null,
              readings: isObject(d.readings) ? (d.readings as unknown as Readings) : null,
            },
    })),
  };
}

/**
 * What one week download did: `saved` (days kept for the reminder), `unavailable` (this
 * Church has no readings yet), `failed` (nothing could be fetched), `skipped` (nothing to do).
 */
export type ReadingsRefresh = "saved" | "unavailable" | "failed" | "skipped";

type Fetching = { key: string; done: Promise<ReadingsRefresh> };

/** The week being fetched now, by Church, zone and day: one request, however many ask. */
let inFlight: Fetching | null = null;
/** The week the website gave last in this run (or said that there is none). */
let had: string | null = null;

/**
 * Downloads the week when the switch is on and the saved week is not whole, for another Church,
 * or `force`d (a new zone, a new Church, the switch turned on). Asking again while
 * that same week is on its way shares its answer instead of sending a second request (the
 * switch and the schedule's own listener both ask when the reminder is turned on); a week
 * for another Church or zone waits for the one in flight, then goes.
 */
export function refreshReadingsWeek(force = false): Promise<ReadingsRefresh> {
  const st = useReminders.getState();
  if (!st.readings.enabled) return Promise.resolve("skipped");
  const church = useSettings.getState().church;
  const tz = deviceTimeZone();
  const today = civil(new Date(), tz);
  const key = `${church}|${tz}|${today}`;
  if (inFlight?.key === key) return inFlight.done;
  if (!force && st.readings.church === church) {
    const { days, unavailable } = st.readings;
    const none = unavailable && had === key;
    if (none || !readingsNeedRefresh(days, today, had === key)) return Promise.resolve("skipped");
  }
  const before = inFlight?.done;
  const entry: Fetching = { key, done: Promise.resolve("skipped") };
  entry.done = (async () => {
    try {
      if (before) await before.catch(() => undefined);
      const week = await downloadWeek(church, tz, today);
      if (week === "saved" || week === "unavailable") had = key;
      return week;
    } finally {
      if (inFlight === entry) inFlight = null;
    }
  })();
  inFlight = entry;
  return entry.done;
}

async function downloadWeek(church: string, tz: string, today: string): Promise<ReadingsRefresh> {
  const client = getApiClient();
  const dates = weekFrom(today);
  let week: WeekParse = { kind: "unknown" };
  try {
    const r = await client.get<unknown>("/readings/week", {
      query: { start: today, tz, church },
    });
    week = parseWeek(r.data, church);
  } catch {
    week = { kind: "unknown" }; // offline, or not on this server: ask day by day
  }
  if (!useReminders.getState().readings.enabled) return "skipped";
  if (week.kind === "unavailable") {
    useReminders.getState().setReadings({ days: [], church, unavailable: true });
    return "unavailable";
  }
  const days: ReadingDay[] = [];
  let unavailable = 0;
  for (const date of dates) {
    const fromWeek = week.kind === "days" ? week.days.find((d) => d.date === date) : undefined;
    let day: Today | null = fromWeek?.today ?? null;
    if (day) {
      await keepForToday(date, tz, church, day);
    } else {
      // Not in the week, or that one day could not be loaded there: ask for the day.
      try {
        day = (await client.get<Today>("/today", { query: { date, tz, church } })).data;
      } catch {
        day = null;
      }
    }
    if (day?.calendar?.available === false) unavailable++;
    if (day && day.calendar?.church === church && day.calendar.available !== false) {
      days.push({ date, celebration: day.day?.celebration ?? null });
    }
  }
  if (!useReminders.getState().readings.enabled) return "skipped";
  if (!days.length && unavailable > 0) {
    useReminders.getState().setReadings({ days: [], church, unavailable: true });
    return "unavailable";
  }
  if (days.length) {
    useReminders.getState().setReadings({ days, church, unavailable: false });
    return "saved";
  }
  return "failed";
}

/**
 * Keeps a week's day as Today's offline copy for that date. A copy already saved from
 * /today keeps its saints and prayer of the day (the week carries only the day and its
 * readings), so the week never makes Today's own copy poorer.
 */
async function keepForToday(date: string, tz: string, church: string, day: Today): Promise<void> {
  const client = getApiClient();
  const opts = { query: { date, tz, church } };
  const saved = await client.cached<Today>("/today", opts).catch(() => null);
  const same = saved && saved.date === date && saved.calendar?.church === church;
  await client.store("/today", opts, {
    ...day,
    ...(same && saved.saints ? { saints: saved.saints } : {}),
    ...(same && saved.prayerOfTheDay !== undefined ? { prayerOfTheDay: saved.prayerOfTheDay } : {}),
  });
}
