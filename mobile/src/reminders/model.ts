import type { ItemType } from "@/api/types";
import { addDays, daysFrom, weekdayOf, type Weekday } from "@/i18n/civil";
import { pathForItem, SEGMENT_TYPES } from "@/routes/links";

/**
 * Reminders (owner items 18-20 and 33), kept on the phone only. Pure and tested: the
 * schedule turns the reminders into the notification requests the system keeps for the app
 * (planSchedule says how all of them fit in what it takes).
 *
 * - Daily and weekly reminders are one repeating request each (the system keeps them
 *   through reboots and follows the phone's clock in a new time zone).
 * - Every two weeks, a novena's days, and the daily reading reminder (whose text changes each
 *   day) are dated requests for the coming occurrences: a rolling schedule refreshed whenever
 *   the app opens or goes to the background, and when the time zone changes.
 */
export { addDays, daysFrom, weekdayOf, type Weekday };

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

/**
 * The item a "prayer" reminder prays (Reminder.prayer). 1.5: with the item's id where it is known,
 * so that a reminder whose slug has gone finds the item again (/items/by-id, src/offline/moves.ts).
 */
export type PrayedItem = { type: string; slug: string; title: string; id?: string };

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

/**
 * The daily readings as a prayer of My Content: on, its reminder (absent = on), the days kept on
 * the phone, and whether the member's Church has none (then there is nothing to be reminded of).
 */
export type ReadingsPlan = {
  enabled: boolean;
  notify?: boolean;
  days: ReadingDay[];
  unavailable?: boolean;
};

/**
 * How many notifications the system keeps waiting for one app: iOS the 64 that come first (it
 * drops the others without a word); Android refuses an app's 501st alarm, and its own libraries
 * need a few.
 */
export const PENDING_MAX = { ios: 64, android: 480 } as const;
/** The dated reminders of these days are in the system whatever else is (a fortnight and a day). */
export const SURE_DAYS = 15;
/** How far ahead dated reminders are given to the system when there is room. */
export const AHEAD_DAYS = 60;
/** How far ahead those of every two weeks are, in the room that is left after that. */
export const FAR_DAYS = 182;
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
  kind: ReminderKind | "readings" | "several";
  reminderId?: string;
  trigger:
    | { type: "daily"; hour: number; minute: number }
    | { type: "weekly"; weekday: number; hour: number; minute: number } // 1 = Sunday
    | { type: "date"; at: number };
  /** A dated one's civil day. */
  date?: string;
  /** Its time of day. */
  hour: number;
  minute: number;
  /** What it is for, earliest first, where one notice is for more than one (`together`). */
  several?: Request[];
  /** Dated, and its reminder goes on after it. */
  endless?: boolean;
  /** Nothing more of its reminder is in the system after it: it says to open the app. */
  last?: boolean;
};

/** A reminder's request in the system: the dated ones (every two weeks, a novena) by their day. */
export function requestId(r: Pick<Reminder, "id">, date?: string): string {
  return date ? `r:${r.id}:${date}` : `r:${r.id}`;
}

/** Whether a reminder is in the system by its days, not as one request that repeats. */
export function isDated(r: Pick<Reminder, "repeat" | "until">): boolean {
  return r.repeat.kind === "biweekly" || r.until !== undefined;
}

const pad = (n: number) => String(n).padStart(2, "0");
/*
 * Hermes keeps the time zone it started with: after the phone moves to another zone, `new Date(y, m, d, h)`
 * and `getHours()` still answer in the old zone until the app is closed. So every wall-clock time here is
 * worked out in the phone's zone by name (`tz`, read fresh from the system) through Intl, and the local Date
 * methods are only the fallback when no zone is given or Intl cannot answer (nowhere else: see civil.ts).
 */
/* eslint-disable no-restricted-syntax */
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

/** The time on the clock at `d` in the zone `tz` (the engine's own zone when none is given). */
export function clockAt(d: Date, tz?: string): { hour: number; minute: number } {
  const w = tz ? wallIn(d.getTime(), tz) : null;
  return w ? { hour: w.h, minute: w.min } : { hour: d.getHours(), minute: d.getMinutes() };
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
/* eslint-enable no-restricted-syntax */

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

const DAY_MS = 86_400_000;

/**
 * The days from `now` on (today the first, at most `days` more) on which a reminder comes round,
 * with the moment of each; a time already past today is not one of them. `first`: from that many
 * days on.
 */
export function comingTimes(
  r: Pick<Reminder, "hour" | "minute" | "repeat" | "until">,
  now: Date,
  days: number,
  tz?: string,
  first = 0,
): { date: string; at: number }[] {
  const out: { date: string; at: number }[] = [];
  const today = civil(now, tz);
  for (let i = first; i <= days; i++) {
    const date = addDays(today, i);
    if (!comesRound(r, date)) continue;
    const moment = at(date, r.hour, r.minute, tz).getTime();
    if (moment > now.getTime()) out.push({ date, at: moment });
  }
  return out;
}

/** The moment a dated request comes (0 for one that repeats). */
const momentOf = (r: Request): number => (r.trigger.type === "date" ? r.trigger.at : 0);

/**
 * Those requests that come within the same `minutes` of a day (0: each on its own), as one at the
 * time of the first of them, which names them all and opens My Content.
 */
function together(requests: readonly Request[], minutes: number): Request[] {
  if (!minutes) return [...requests];
  const groups = new Map<string, Request[]>();
  for (const r of requests) {
    const { trigger: tr } = r;
    const day =
      tr.type === "date" ? r.date : tr.type === "weekly" ? `weekly-${tr.weekday}` : "daily";
    const key = `${day}:${Math.floor((r.hour * 60 + r.minute) / minutes)}`;
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  return [...groups].map(([key, group]) => {
    if (group.length === 1) return group[0]!;
    const all = [...group].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
    const { trigger, hour, minute, date } = all[0]!;
    return {
      id: `several:${minutes}:${key}`,
      url: MY_CONTENT_PATH,
      kind: "several",
      trigger,
      hour,
      minute,
      date,
      several: all,
    };
  });
}

/**
 * What a notice for several, which rings at the time of the first of them, has still to come today
 * when that time is past: one just added to it was not named this morning.
 */
function restOfToday(notice: Request, now: Date, tz?: string): Request[] {
  const { trigger: tr, several = [] } = notice;
  const today = civil(now, tz);
  if (tr.type === "weekly" && tr.weekday !== weekdayOf(today) + 1) return [];
  if (at(today, notice.hour, notice.minute, tz) > now) return [];
  return several.flatMap((r) => {
    const moment = at(today, r.hour, r.minute, tz);
    const trigger = { type: "date" as const, at: moment.getTime() };
    return moment > now ? [{ ...r, date: today, trigger }] : [];
  });
}

/** How near in time reminders may come for one notice to be for all of them, as it gets tight. */
const TOGETHER_MINUTES = [0, 1, 15, 60, 240, 1440];

/**
 * What the system is given (at most `max`, its own limit), so that every reminder comes however
 * many there are and however long the app stays closed:
 * - a daily or weekly reminder repeats by itself, for ever;
 * - the others are dated, as far ahead as there is room: all of the next SURE_DAYS, then up to
 *   AHEAD_DAYS those of every two weeks (and a novena's) before the readings', then later ones of
 *   every two weeks up to FAR_DAYS. They are given anew whenever the app opens or goes to the
 *   back; the last one of each that has no end says that the app has to be opened for more
 *   (`last`);
 * - where the repeating ones leave no room for the dated ones of the next SURE_DAYS, those that
 *   come at the same minute come as one notice that names them all, and if that is not enough,
 *   those of the same quarter of an hour, and so on: none is ever left out.
 */
export function planSchedule(
  reminders: readonly Reminder[],
  readings: ReadingsPlan,
  now: Date,
  tz?: string,
  max: number = PENDING_MAX.ios,
): Request[] {
  const repeating: Request[] = [];
  const dated: Request[] = [];
  /** Those of every two weeks after AHEAD_DAYS. */
  const later: (() => Request[])[] = [];
  for (const r of reminders) {
    // Not prayed, or prayed without its reminder (1.2): nothing to schedule.
    if (!r.enabled || r.notify === false) continue;
    const { hour, minute } = r;
    const own = { url: pathFor(r), kind: r.kind, reminderId: r.id, hour, minute };
    if (r.until === undefined && r.repeat.kind === "daily") {
      repeating.push({ ...own, id: requestId(r), trigger: { type: "daily", hour, minute } });
    } else if (r.until === undefined && r.repeat.kind === "weekly") {
      const weekday = r.repeat.weekday + 1;
      repeating.push({
        ...own,
        id: requestId(r),
        trigger: { type: "weekly", weekday, hour, minute },
      });
    } else {
      // Every two weeks, or a novena's remaining days: nothing once its nine days are over.
      const endless = r.until === undefined;
      const onDays = (days: number, first?: number): Request[] =>
        comingTimes(r, now, days, tz, first).map((t) => ({
          ...own,
          id: requestId(r, t.date),
          date: t.date,
          trigger: { type: "date", at: t.at },
          endless,
        }));
      dated.push(...onDays(AHEAD_DAYS));
      if (endless) later.push(() => onDays(FAR_DAYS, AHEAD_DAYS + 1));
    }
  }
  if (readings.enabled && readings.notify !== false && !readings.unavailable) {
    const daily = { hour: READINGS_HOUR, minute: 0, repeat: { kind: "daily" } } as const;
    for (const t of comingTimes(daily, now, AHEAD_DAYS, tz)) {
      dated.push({
        id: `readings:${t.date}`,
        url: READINGS_PATH,
        kind: "readings",
        date: t.date,
        hour: READINGS_HOUR,
        minute: 0,
        trigger: { type: "date", at: t.at },
        endless: true,
      });
    }
  }
  const sure = now.getTime() + SURE_DAYS * DAY_MS;
  const byMoment = (a: Request, b: Request) => momentOf(a) - momentOf(b);
  const isSure = (r: Request) => momentOf(r) <= sure;
  for (const minutes of TOGETHER_MINUTES) {
    const kept = together(repeating, minutes);
    const today = kept.flatMap((r) => restOfToday(r, now, tz));
    const ahead = together([...dated, ...today], minutes).sort(byMoment);
    const needed = ahead.filter(isSure).length;
    if (kept.length + needed <= max || minutes === TOGETHER_MINUTES.at(-1)) {
      const room = Math.max(0, max - kept.length);
      const isReadings = (r: Request) => (r.several ?? [r]).every((x) => x.kind === "readings");
      const turn = (r: Request) => (isSure(r) ? 0 : isReadings(r) ? 2 : 1);
      const given = [...ahead].sort((a, b) => turn(a) - turn(b)).slice(0, room);
      if (given.length < room) {
        const far = together(
          later.flatMap((of) => of()),
          minutes,
        );
        given.push(...far.sort(byMoment).slice(0, room - given.length));
      }
      return lastOnes([...kept, ...given.sort(byMoment)]);
    }
  }
  return [];
}

/** The same plan, where the last notice of each reminder that goes on after it says so. */
function lastOnes(plan: Request[]): Request[] {
  const partsOf = (r: Request) => (r.several ?? [r]).filter((x) => x.endless);
  const lastOf = new Map<string, string>();
  for (const r of plan) for (const x of partsOf(r)) lastOf.set(x.reminderId ?? x.kind, r.id);
  const last = new Set(lastOf.values());
  return plan.map((r) => (last.has(r.id) ? { ...r, last: true } : r));
}

/** Pure and tested: the civil dates of the week to download from `today`. */
export function weekFrom(today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i));
}

/**
 * Pure and tested: whether to fetch the week of readings from `today` on: a day of it is not saved
 * (each day the app is opened the week is whole again, for whoever goes away then) or, where the
 * week was had today already, fewer than three days are.
 */
export function readingsNeedRefresh(days: ReadingDay[], today: string, hadToday = false): boolean {
  const saved = new Set(days.map((d) => d.date));
  return weekFrom(today).filter((date) => saved.has(date)).length < (hadToday ? 3 : 7);
}
