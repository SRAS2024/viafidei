/**
 * Calendar systems and the two Paschalia.
 *
 * - Gregorian Easter: the anonymous Gregorian (Meeus/Jones/Butcher) computus, the same
 *   algorithm as `easterSunday` in liturgical-calendar.ts.
 * - Julian Paschalion: Meeus' Julian computus, which gives Pascha as a Julian calendar
 *   date; it is converted to the Gregorian civil date through the Julian Day Number
 *   (13 days later from 1 March 1900 to 28 February 2100).
 *
 * Checked against printed dates: the Syro-Malabar Commission for Liturgy's table of
 * Easter 2026-2030 (Gregorian) and the Ukrainian Greek Catholic Pascha of 12 April 2026
 * (Julian); see tests/content/calendar-paschalion.test.ts.
 *
 * Pure, no imports. Dates are civil dates at UTC midnight, like the rest of the engine.
 */

export type Paschalion = "gregorian" | "julian";

/** Julian Day Number of a proleptic Gregorian civil date. */
export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/** Julian Day Number of a Julian calendar date. */
export function julianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}

/** The Gregorian civil date (UTC midnight) of a Julian Day Number. */
export function jdnToDate(jdn: number): Date {
  // JDN 2440588 is 1970-01-01.
  return new Date((jdn - 2440588) * 86_400_000);
}

/** Gregorian Easter Sunday. */
export function gregorianEaster(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

/** Pascha by the Julian Paschalion, as a Gregorian civil date. */
export function julianPascha(year: number): Date {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  return jdnToDate(julianToJdn(year, month, day));
}

export function paschaFor(year: number, paschalion: Paschalion): Date {
  return paschalion === "julian" ? julianPascha(year) : gregorianEaster(year);
}
