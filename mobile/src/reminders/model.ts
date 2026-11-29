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
export function civil(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function at(date: string, hour: number, minute: number): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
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
): Date[] {
  const out: Date[] = [];
  const first = at(r.repeat.anchor, r.hour, r.minute);
  const DAY = 86_400_000;
  // Whole weeks between the anchor and today, rounded down to an even number.
  let weeks = Math.floor((now.getTime() - first.getTime()) / (7 * DAY));
  weeks = weeks < 0 ? 0 : weeks - (weeks % 2);
  for (let w = weeks; out.length < count && w < weeks + 2 * (count + 2); w += 2) {
    const d = new Date(first);
    d.setDate(first.getDate() + w * 7);
    d.setHours(r.hour, r.minute, 0, 0);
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
      for (const d of biweeklyDates(r as Reminder & { repeat: { kind: "biweekly" } }, now, 4)) {
        dated.push({
          id: `r:${r.id}:${civil(d)}`,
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
      const when = at(day.date, READINGS_HOUR, 0);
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
  const base = at(today, 12, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return civil(d);
  });
}

/** True when fewer than three reading days are saved from today on (time to fetch a week). */
export function readingsNeedRefresh(days: ReadingDay[], today: string): boolean {
  return days.filter((d) => d.date >= today).length < 3;
}
