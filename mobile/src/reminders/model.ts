/**
 * Reminders (owner items 18-20 and 33), kept on the phone only. Pure and tested: the
 * schedule turns the reminders into at most MAX_PENDING notification requests, because
 * iOS keeps only 64 pending local notifications per app.
 *
 * - Daily and weekly reminders are one repeating request each (the system keeps them
 *   through reboots and follows the phone's clock in a new time zone).
 * - Every two weeks, and the daily reading reminder (whose text changes each day), are
 *   dated requests for the coming occurrences: a rolling schedule refreshed whenever the
 *   app opens or goes to the background, and when the time zone changes.
 */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, as Date.getDay()

export type Repeat =
  | { kind: "daily" }
  | { kind: "weekly"; weekday: Weekday }
  | { kind: "biweekly"; weekday: Weekday; anchor: string }; // a civil date on that weekday

export type HourKey =
  "office-of-readings" | "morning" | "midmorning" | "midday" | "midafternoon" | "evening" | "night";

/** The Hours in their order, at their customary times (each adjustable). */
export const HOURS: { key: HourKey; hour: number; minute: number }[] = [
  { key: "office-of-readings", hour: 6, minute: 0 },
  { key: "morning", hour: 7, minute: 0 },
  { key: "midmorning", hour: 9, minute: 0 },
  { key: "midday", hour: 12, minute: 0 },
  { key: "midafternoon", hour: 15, minute: 0 },
  { key: "evening", hour: 18, minute: 0 },
  { key: "night", hour: 21, minute: 0 },
];

export type ReminderKind = "general" | "rosary" | "chaplet" | "prayer" | "hour";

export type Reminder = {
  id: string;
  kind: ReminderKind;
  enabled: boolean;
  hour: number;
  minute: number;
  repeat: Repeat;
  prayer?: { type: string; slug: string; title: string };
  hourKey?: HourKey;
};

export type ReadingDay = { date: string; celebration: string | null };

export const MAX_PENDING = 60;
export const ROSARY_PATH = "/guides/how-to-pray-the-rosary";
export const CHAPLET_PATH = "/guides/how-to-pray-the-divine-mercy-chaplet";
export const READINGS_HOUR = 8;

export type Request = {
  id: string;
  /** The screen the tap opens. */
  url: string;
  kind: ReminderKind | "readings";
  reminderId?: string;
  trigger:
    | { type: "daily"; hour: number; minute: number }
    | { type: "weekly"; weekday: number; hour: number; minute: number } // 1 = Sunday
    | { type: "date"; at: number };
  date?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
/*
 * Hermes keeps the time zone it started with: after the phone moves to another zone, `new Date(y, m, d, h)`
 * and `getHours()` still answer in the old zone until the app is closed. So every wall-clock time here is
 * worked out in the phone's zone by name (`tz`, read fresh from the system) through Intl, and the local Date
 * methods are only the fallback when no zone is given or Intl cannot answer.
 */
type Wall = { y: number; m: number; d: number; h: number; min: number; s: number };
const formats = new Map<string, Intl.DateTimeFormat>();
function wallIn(t: number, tz: string): Wall | null {
  try {
    let f = formats.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour12: false,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      formats.set(tz, f);
    }
    const p: Record<string, number> = {};
    for (const part of f.formatToParts(new Date(t))) p[part.type] = Number(part.value);
    const w = {
      y: p.year ?? NaN,
      m: p.month ?? NaN,
      d: p.day ?? NaN,
      h: (p.hour ?? NaN) % 24,
      min: p.minute ?? NaN,
      s: p.second ?? NaN,
    };
    return Object.values(w).every(Number.isFinite) ? w : null;
  } catch {
    return null;
  }
}

/** The civil date (YYYY-MM-DD) of `d` in the zone `tz` (the engine's own zone when none is given). */
export function civil(d: Date, tz?: string): string {
  const w = tz ? wallIn(d.getTime(), tz) : null;
  if (w) return `${w.y}-${pad(w.m)}-${pad(w.d)}`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `date` + `days` as a civil date, by calendar arithmetic (no zone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const u = new Date(Date.UTC(y, m - 1, d + days));
  return `${u.getUTCFullYear()}-${pad(u.getUTCMonth() + 1)}-${pad(u.getUTCDate())}`;
}

/** The instant when the clock on the wall in `tz` reads `date` `hour`:`minute`. */
export function at(date: string, hour: number, minute: number, tz?: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  if (tz) {
    const wall = Date.UTC(y, m - 1, d, hour, minute, 0, 0);
    const offset = (t: number) => {
      const w = wallIn(t, tz);
      return w ? Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - Math.floor(t / 1000) * 1000 : null;
    };
    const o1 = offset(wall);
    const o2 = o1 === null ? null : offset(wall - o1);
    if (o1 !== null && o2 !== null) return new Date(wall - o2);
  }
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

export function pathFor(r: Reminder): string {
  switch (r.kind) {
    case "rosary":
      return ROSARY_PATH;
    case "chaplet":
      return CHAPLET_PATH;
    case "prayer":
      return r.prayer ? `/prayers/${r.prayer.slug}` : "/";
    case "hour":
      return `/hours/${r.hourKey ?? "morning"}`;
    default:
      return "/";
  }
}

/** The next `count` occurrences of an every-two-weeks reminder after `now`. */
export function biweeklyDates(
  r: Reminder & { repeat: { kind: "biweekly" } },
  now: Date,
  count: number,
  tz?: string,
): Date[] {
  const out: Date[] = [];
  const first = at(r.repeat.anchor, r.hour, r.minute, tz);
  const DAY = 86_400_000;
  // Whole weeks between the anchor and today, rounded down to an even number.
  let weeks = Math.floor((now.getTime() - first.getTime()) / (7 * DAY));
  weeks = weeks < 0 ? 0 : weeks - (weeks % 2);
  for (let w = weeks; out.length < count && w < weeks + 2 * (count + 2); w += 2) {
    const d = at(addDays(r.repeat.anchor, w * 7), r.hour, r.minute, tz);
    if (d.getTime() > now.getTime()) out.push(d);
  }
  return out;
}

/**
 * The requests to schedule, nearest first within each group, capped at MAX_PENDING:
 * repeating reminders, then the reading days ahead, then every-two-weeks occurrences.
 */
export function planSchedule(
  reminders: Reminder[],
  readings: { enabled: boolean; days: ReadingDay[] },
  now: Date,
  tz?: string,
): Request[] {
  const repeating: Request[] = [];
  const dated: Request[] = [];
  for (const r of reminders) {
    if (!r.enabled) continue;
    const url = pathFor(r);
    if (r.repeat.kind === "daily") {
      repeating.push({
        id: `r:${r.id}`,
        url,
        kind: r.kind,
        reminderId: r.id,
        trigger: { type: "daily", hour: r.hour, minute: r.minute },
      });
    } else if (r.repeat.kind === "weekly") {
      repeating.push({
        id: `r:${r.id}`,
        url,
        kind: r.kind,
        reminderId: r.id,
        trigger: { type: "weekly", weekday: r.repeat.weekday + 1, hour: r.hour, minute: r.minute },
      });
    } else {
      for (const d of biweeklyDates(r as Reminder & { repeat: { kind: "biweekly" } }, now, 4, tz)) {
        dated.push({
          id: `r:${r.id}:${civil(d, tz)}`,
          url,
          kind: r.kind,
          reminderId: r.id,
          trigger: { type: "date", at: d.getTime() },
        });
      }
    }
  }
  const readingReqs: Request[] = [];
  if (readings.enabled) {
    for (const day of readings.days) {
      const when = at(day.date, READINGS_HOUR, 0, tz);
      if (when.getTime() <= now.getTime()) continue;
      readingReqs.push({
        id: `readings:${day.date}`,
        url: "/",
        kind: "readings",
        date: day.date,
        trigger: { type: "date", at: when.getTime() },
      });
    }
  }
  const byTime = (a: Request, b: Request) =>
    (a.trigger.type === "date" ? a.trigger.at : 0) - (b.trigger.type === "date" ? b.trigger.at : 0);
  readingReqs.sort(byTime);
  dated.sort(byTime);
  return [...repeating, ...readingReqs.slice(0, 7), ...dated].slice(0, MAX_PENDING);
}

/** Pure and tested: the civil dates of the week to download from `today`. */
export function weekFrom(today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i));
}

/** True when fewer than three reading days are saved from today on (time to fetch a week). */
export function readingsNeedRefresh(days: ReadingDay[], today: string): boolean {
  return days.filter((d) => d.date >= today).length < 3;
}
