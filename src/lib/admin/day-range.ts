/**
 * Days as an admin means them. The console shows every time in the reader's own zone
 * (src/components/admin/LocalTime.tsx), so the day typed into a filter is a day there too: the
 * form sends the browser's zone along, and without it the days are UTC's.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDay(value: string): boolean {
  const parts = DAY.exec(value);
  if (!parts) return false;
  const at = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}

/** The zone if this server knows it, else UTC. */
export function knownZone(value: string | undefined): string {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

/** How far that zone's clocks are ahead of UTC at that moment. */
function aheadMs(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  return (
    Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
      part("second"),
    ) - at
  );
}

/** When that day begins in the zone, `plus` days on. */
function dayStart(day: string, timeZone: string, plus = 0): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const midnight = Date.UTC(year, month - 1, date + plus);
  // Twice, because the clocks may change between the guess and the day's beginning.
  const guess = midnight - aheadMs(midnight, timeZone);
  return new Date(midnight - aheadMs(guess, timeZone));
}

/** From the beginning of the first day to the end of the last; a day that is none is left out. */
export function dayRange(
  from: string | undefined,
  to: string | undefined,
  timeZone: string,
): { from?: Date; before?: Date } {
  return {
    ...(from && isDay(from) ? { from: dayStart(from, timeZone) } : {}),
    ...(to && isDay(to) ? { before: dayStart(to, timeZone, 1) } : {}),
  };
}
