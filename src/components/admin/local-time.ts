/**
 * Moments in words, the console's one way of writing a time that the reader
 * sees in their own time zone: "Oct 26, 3:14 PM" (the owner's own example),
 * and a day on its own, "Oct 26". A moment in another year than `now` names
 * the year: "Oct 26, 2025, 3:14 PM".
 *
 * The server does not know the reader's zone, so it writes the words in UTC
 * and says so (`utcWhen`, "Oct 26, 8:14 PM UTC"), and `LocalTime` rewrites
 * them in the browser's own zone once the page is running. The Support area
 * and Admin Users both draw their times this way.
 *
 * Pure, with nothing from React or the server, so the Server Components,
 * `LocalTime` (a Client Component) and the tests share one source.
 */

/** Intl's narrow and no-break spaces (newer ICU puts one before "PM") as plain spaces, so server and browser agree. */
function plainSpaces(value: string): string {
  return value.replace(/[   ]/g, " ");
}

function yearIn(date: Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(date);
}

/** "Oct 26, 3:14 PM" in `timeZone` (the zone of whatever runs it when it is left out). */
export function formatWhen(date: Date, options: { now?: Date; timeZone?: string } = {}): string {
  if (Number.isNaN(date.getTime())) return "an unknown time";
  const now = options.now ?? new Date();
  const sameYear = yearIn(date, options.timeZone) === yearIn(now, options.timeZone);
  const format = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" as const }),
    hour: "numeric",
    minute: "2-digit",
    timeZone: options.timeZone,
  });
  return plainSpaces(format.format(date));
}

/** What the server draws before the browser rewrites it in local time: the same wording, in UTC, saying so. */
export function utcWhen(date: Date, now: Date = new Date()): string {
  return `${formatWhen(date, { now, timeZone: "UTC" })} UTC`;
}

/** "Oct 3", or "Oct 3, 2025" in another year: a day, with no time of day. */
export function formatDay(date: Date, options: { now?: Date; timeZone?: string } = {}): string {
  if (Number.isNaN(date.getTime())) return "an unknown day";
  const now = options.now ?? new Date();
  const sameYear = yearIn(date, options.timeZone) === yearIn(now, options.timeZone);
  return plainSpaces(
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      ...(sameYear ? {} : { year: "numeric" as const }),
      timeZone: options.timeZone,
    }).format(date),
  );
}

/** The day the server draws before the browser rewrites it: the UTC day. */
export function utcDay(date: Date, now: Date = new Date()): string {
  return formatDay(date, { now, timeZone: "UTC" });
}
