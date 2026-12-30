/**
 * How long somebody has been an admin, as the Admin Users page says it:
 * "Active for 3 weeks", "Active for 1 year 3 months".
 *
 * Pure and import-free, so it is proved on its own (tests/admin-active-for
 * .test.ts) and can be used anywhere a duration is spoken. Written for the
 * owner, who reads the console with VoiceOver: every unit is a whole word
 * ("day", "week", "month", "year"), never an abbreviation a screen reader
 * spells out letter by letter ("3 wk", "1y 3m"), the number before it is a
 * plain numeral VoiceOver reads as a number, and a single unit is singular.
 * The steps, in the owner's words:
 *
 * - under a day: "less than a day";
 * - 1 to 6 days: "1 day" … "6 days";
 * - a week up to a month: "1 week" … "4 weeks" (whole weeks, rounded down);
 * - a month up to a year: "1 month" … "11 months";
 * - a year and more: "1 year", "1 year 3 months", "2 years", "2 years 1 month"
 *   (whole years, then the whole months left over; none when there are none).
 *
 * Months and years are calendar ones, counted in UTC: a month has passed on
 * the same day of the next month, at the same time, or on that month's last
 * day when it is shorter (31 January to 28 February is a month). Weeks and
 * days are 7 and 1 times 24 hours. A start in the future — a clock that ran
 * ahead — reads as "less than a day" rather than as nonsense.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** `since` moved on by `months` calendar months, clamped to the last day of a shorter month. */
function addMonths(since: Date, months: number): Date {
  const year = since.getUTCFullYear();
  const month = since.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(since.getUTCDate(), lastDay),
      since.getUTCHours(),
      since.getUTCMinutes(),
      since.getUTCSeconds(),
      since.getUTCMilliseconds(),
    ),
  );
}

/** Whole calendar months from `since` to `now`; zero when `now` is not after `since`. */
export function wholeMonthsBetween(since: Date, now: Date): number {
  if (now.getTime() <= since.getTime()) return 0;
  let months =
    (now.getUTCFullYear() - since.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - since.getUTCMonth());
  // The month count by the calendar alone can be one ahead of what has
  // passed (the 20th to the 3rd of the next month is not yet a month).
  while (months > 0 && addMonths(since, months).getTime() > now.getTime()) months -= 1;
  return Math.max(0, months);
}

/**
 * The duration from `since` to `now`, in the steps above. `now` is handed in
 * so a page renders one moment throughout and a test needs no clock.
 */
export function activeForLabel(since: Date, now: Date): string {
  const elapsed = now.getTime() - since.getTime();
  if (!Number.isFinite(elapsed) || elapsed < DAY_MS) return "less than a day";

  const days = Math.floor(elapsed / DAY_MS);
  if (days < 7) return plural(days, "day");

  const months = wholeMonthsBetween(since, now);
  if (months === 0) return plural(Math.floor(days / 7), "week");
  if (months < 12) return plural(months, "month");

  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? plural(years, "year") : `${plural(years, "year")} ${plural(rest, "month")}`;
}
