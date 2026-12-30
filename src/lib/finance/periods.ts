import { formatDay, formatWhen } from "@/components/admin/local-time";

/**
 * Finance days, months and years, all counted in Eastern time: the totals, the filters, the
 * reports and the times written beside them, so a gift made late on the 31st is in the same
 * month wherever it is shown, and whichever time zone the reader or the server is in.
 */
export const FINANCE_TIME_ZONE = "America/New_York";

/** From inclusive, to exclusive; null is open. */
export type Range = { from: Date | null; to: Date | null };
export type CalendarDay = { year: number; month: number; day: number };

export const ALL_TIME: Range = { from: null, to: null };

function zoneParts(at: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: FINANCE_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const out: Record<string, number> = {};
  for (const part of parts) if (part.type !== "literal") out[part.type] = Number(part.value);
  return out;
}

function offsetMs(at: Date): number {
  const p = zoneParts(at);
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - (at.getTime() - at.getUTCMilliseconds());
}

/** The instant an Eastern date begins. A month past 12 or a day past the month's end rolls on. */
export function midnight(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMs(new Date(guess));
  return new Date(guess - offsetMs(new Date(first)));
}

/** The Eastern date of an instant. */
export function calendarDay(at: Date): CalendarDay {
  const { year, month, day } = zoneParts(at);
  return { year: year!, month: month!, day: day! };
}

export function monthRange(year: number, month: number): Range {
  return { from: midnight(year, month, 1), to: midnight(year, month + 1, 1) };
}

export function yearRange(year: number): Range {
  return { from: midnight(year, 1, 1), to: midnight(year + 1, 1, 1) };
}

/** A date as a form's date field writes it ("2026-12-03"), or null when it is not one. */
export function parseDay(value: string | null | undefined): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const real = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && real.getUTCMonth() === month - 1 && real.getUTCDate() === day
    ? { year, month, day }
    : null;
}

/** Two typed dates, both included. */
export function dayRange(from: CalendarDay | null, to: CalendarDay | null): Range {
  return {
    from: from && midnight(from.year, from.month, from.day),
    to: to && midnight(to.year, to.month, to.day + 1),
  };
}

/** "December 2026". */
export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** "Dec 3, 3:14 PM", Eastern; another year than now's is named. */
export function easternWhen(at: Date, now: Date = new Date()): string {
  return formatWhen(at, { now, timeZone: FINANCE_TIME_ZONE });
}

/** "Dec 3", Eastern. */
export function easternDay(at: Date, now: Date = new Date()): string {
  return formatDay(at, { now, timeZone: FINANCE_TIME_ZONE });
}

/** "Dec 5": the day a deposit is due. Stripe names a date, as midnight UTC, so it is read in UTC. */
export function bankDay(at: Date, now: Date = new Date()): string {
  return formatDay(at, { now, timeZone: "UTC" });
}

/** "2026-12-03 15:14", Eastern, for a file. */
export function easternStamp(at: Date): string {
  const p = zoneParts(at);
  const two = (value: number | undefined) => String(value).padStart(2, "0");
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`;
}
