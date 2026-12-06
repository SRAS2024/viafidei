import type { ItemType } from "@/api/types";
import { pathForItem, SEGMENT_TYPES } from "@/routes/links";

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
  /**
   * One of the prayers the person prays (My Content's Praying). The Hours are always stored and
   * are only prayed once chosen; every other kind is added by the person and stays enabled.
   */
  enabled: boolean;
  hour: number;
  minute: number;
  repeat: Repeat;
  /**
   * What a "prayer" reminder prays: an item with a page of its own. 1.1 stored only prayers
   * (type "prayer"); since 1.2 also a novena or a devotion ("Pray this daily" on its page), and
   * the type gives the page it opens (pathFor). A missing or unknown type reads as a prayer.
   */
  prayer?: PrayedItem;
  hourKey?: HourKey;
  /**
   * 1.2: false while its reminder is off (no notification): the prayer stays in My Content,
   * at its time, to open and mark complete. Absent = on (every 1.1 reminder).
   */
  notify?: boolean;
  /**
   * 1.2: the last day it comes round (a civil date): a novena is prayed for nine days, so its
   * reminder ends there (NOVENA_DAYS). Absent = it never ends.
   */
  until?: string;
};

/** The item a "prayer" reminder prays (Reminder.prayer). */
export type PrayedItem = { type: string; slug: string; title: string };

/**
 * The kinds of item whose page offers "Pray this daily" (and that Add a prayer offers from the
 * favorites): prayers, novenas and devotions (1.2), and since 1.3 guides and spiritual practices
 * too (the Examination of Conscience prayed each night). The Rosary, the Chaplet and the Hours
 * have reminder kinds of their own.
 */
export const DAILY_ITEM_TYPES: readonly ItemType[] = [
  "prayer",
  "novena",
  "devotion",
  "guide",
  "spiritual-practice",
];

/** 1.3: the guides that are the Rosary and the Chaplet (prayed as reminders of their own kinds). */
export const ROSARY_GUIDE = "how-to-pray-the-rosary";
export const CHAPLET_GUIDE = "how-to-pray-the-divine-mercy-chaplet";

/** Pure and tested: the guide a Rosary or Chaplet reminder prays (null for any other kind). */
export function guideOfKind(kind: ReminderKind): string | null {
  return kind === "rosary" ? ROSARY_GUIDE : kind === "chaplet" ? CHAPLET_GUIDE : null;
}

export function isDailyItemType(type: unknown): type is ItemType {
  return typeof type === "string" && (DAILY_ITEM_TYPES as readonly string[]).includes(type);
}

/** A novena's days: "Pray this novena" prays it for this many days, today the first. */
export const NOVENA_DAYS = 9;

/** Pure and tested: the last day of a novena begun on `start` (a civil date). */
export function novenaEnd(start: string): string {
  return addDays(start, NOVENA_DAYS - 1);
}

/** Pure and tested: whether a reminder with an end (a novena's) is over on the civil date `today`. */
export function hasEnded(r: Pick<Reminder, "until">, today: string): boolean {
  return r.until !== undefined && today > r.until;
}

/** The same reminder without an end (it prays something else now, which has no nine days). */
export function withoutEnd(r: Reminder): Reminder {
  const { until: _until, ...rest } = r;
  return rest;
}

/** Every item type with a page of its own (the website's /<segment>/<slug>). */
const TYPES_WITH_PAGES: ReadonlySet<string> = new Set(Object.values(SEGMENT_TYPES).flat());

/**
 * Pure and tested: the item type a reminder prays, as its page knows it. A type with no page
 * of its own, or none at all, reads as a prayer: 1.1 stored only prayers.
 */
export function prayedItemType(type: unknown): ItemType {
  return typeof type === "string" && TYPES_WITH_PAGES.has(type) ? (type as ItemType) : "prayer";
}

export type ReadingDay = { date: string; celebration: string | null };

/** The daily readings as a prayer of My Content: on, its reminder (absent = on) and its days. */
export type ReadingsPlan = { enabled: boolean; notify?: boolean; days: ReadingDay[] };

export const MAX_PENDING = 60;
export const ROSARY_PATH = `/guides/${ROSARY_GUIDE}`;
export const CHAPLET_PATH = `/guides/${CHAPLET_GUIDE}`;
export const READINGS_HOUR = 8;
/** 1.2: the day's readings open on the calendar (it opens on today). */
export const READINGS_PATH = "/calendar";
/** 1.2: a reminder with no page of its own (a moment of prayer) opens My Content. */
export const MY_CONTENT_PATH = "/my-content";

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
      // The item's own page (/prayers/…, /novenas/…, /devotions/…), by its type.
      return r.prayer
        ? (pathForItem({ type: prayedItemType(r.prayer.type), slug: r.prayer.slug }) ??
            `/prayers/${r.prayer.slug}`)
        : "/";
    case "hour":
      return `/hours/${r.hourKey ?? "morning"}`;
    default:
      return MY_CONTENT_PATH;
  }
}

/** Pure: the weekday (0 = Sunday) of a civil date, by calendar arithmetic. */
export function weekdayOf(date: string): Weekday {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday;
}

/** Pure: whole days from civil date `a` to civil date `b` (negative when b is earlier). */
export function daysFrom(a: string, b: string): number {
  const u = (s: string) => {
    const [y, m, d] = s.split("-").map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((u(b) - u(a)) / 86_400_000);
}

/** Pure: does a reminder with this repeat come round on the civil date `date`? */
export function occursOn(repeat: Repeat, date: string): boolean {
  if (repeat.kind === "daily") return true;
  if (weekdayOf(date) !== repeat.weekday) return false;
  if (repeat.kind === "weekly") return true;
  const days = daysFrom(repeat.anchor, date);
  return days >= 0 && days % 14 === 0;
}

/** Pure and tested: does this reminder come round on the civil date `date` (its end kept)? */
export function comesRound(r: Pick<Reminder, "repeat" | "until">, date: string): boolean {
  return occursOn(r.repeat, date) && (r.until === undefined || date <= r.until);
}

/** The coming occurrences of a reminder with an end (a novena's remaining days), after `now`. */
export function datesUntil(r: Reminder & { until: string }, now: Date, tz?: string): Date[] {
  const out: Date[] = [];
  let date = civil(now, tz);
  for (let i = 0; i < 40 && date <= r.until; i++, date = addDays(date, 1)) {
    if (!occursOn(r.repeat, date)) continue;
    const d = at(date, r.hour, r.minute, tz);
    if (d.getTime() > now.getTime()) out.push(d);
  }
  return out;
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
  readings: ReadingsPlan,
  now: Date,
  tz?: string,
): Request[] {
  const repeating: Request[] = [];
  const dated: Request[] = [];
  for (const r of reminders) {
    // Not prayed, or prayed without its reminder (1.2): nothing to schedule.
    if (!r.enabled || r.notify === false) continue;
    const url = pathFor(r);
    if (r.until !== undefined) {
      // A novena's remaining days, each dated: nothing once its nine days are over.
      for (const d of datesUntil(r as Reminder & { until: string }, now, tz)) {
        dated.push({
          id: `r:${r.id}:${civil(d, tz)}`,
          url,
          kind: r.kind,
          reminderId: r.id,
          trigger: { type: "date", at: d.getTime() },
        });
      }
    } else if (r.repeat.kind === "daily") {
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
  if (readings.enabled && readings.notify !== false) {
    for (const day of readings.days) {
      const when = at(day.date, READINGS_HOUR, 0, tz);
      if (when.getTime() <= now.getTime()) continue;
      readingReqs.push({
        id: `readings:${day.date}`,
        url: READINGS_PATH,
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
