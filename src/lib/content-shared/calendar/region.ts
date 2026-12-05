/**
 * The visitor's region, worked out without asking: the country of their device's time
 * zone (IANA tz database `zone.tab`, one country per zone, plus the older names ICU and
 * CLDR still report; tz-country.json). An explicit choice always wins over it, and the
 * answer always says which it was.
 *
 * A time zone the table cannot place is "unknown": never the United States by default.
 *
 * Nothing leaves the device for this: the browser or the app reads its own time zone.
 */
import table from "./tz-country.json";

const ZONES: Readonly<Record<string, string>> = table.zones;

/** The tz database version the table was made from ("2026f"). */
export const TZDB_VERSION: string = table.tzdb;

/**
 * The United Kingdom's nations (ISO 3166-2), which keep different calendars: England,
 * Wales (the Bishops' Conference of England and Wales gives each its own), Scotland
 * and Northern Ireland (the Irish Bishops' Conference). A time zone says only "GB".
 */
export const GB_NATIONS = ["GB-ENG", "GB-WLS", "GB-SCT", "GB-NIR"] as const;

/**
 * Countries no time zone names but phones and browsers report as a region: Kosovo
 * ("XK", the code iOS, Android and CLDR use); and the United Kingdom's nations.
 */
const EXTRA_COUNTRIES = ["XK", ...GB_NATIONS];

/**
 * A zone name as the platform spells it ("america/new_york" → "America/New_York",
 * "HST" → "Pacific/Honolulu"), or the name itself where Intl does not know it.
 */
function canonicalZone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone;
  } catch {
    return timeZone;
  }
}

/** Zones whose place is a nation of the United Kingdom, not only "GB". */
const ZONE_NATIONS: Readonly<Record<string, string>> = { "Europe/Belfast": "GB-NIR" };

/** ISO 3166-1 alpha-2 country of an IANA time zone, or null when unknown. */
export function countryFromTimeZone(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null;
  if (Object.hasOwn(ZONE_NATIONS, timeZone)) return ZONE_NATIONS[timeZone] ?? null;
  if (Object.hasOwn(ZONES, timeZone)) return ZONES[timeZone] ?? null;
  const canonical = canonicalZone(timeZone);
  return Object.hasOwn(ZONES, canonical) ? (ZONES[canonical] ?? null) : null;
}

/** The device's own time zone, or null where it cannot be read. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/** True for a name the platform's Intl accepts as a time zone. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Hawaii's time zone names (the Diocese of Honolulu; see isUsLocalNormHolyDay). */
const HAWAII_ZONES = new Set(["Pacific/Honolulu", "US/Hawaii"]);

/** True when the device's time zone is Hawaii's. */
export function isHawaiiTimeZone(timeZone: string | null | undefined): boolean {
  return !!timeZone && (HAWAII_ZONES.has(timeZone) || HAWAII_ZONES.has(canonicalZone(timeZone)));
}

/** Every country the calendar knows, as ISO codes, once each. */
export const KNOWN_COUNTRIES: readonly string[] = [
  ...new Set([...Object.values(ZONES), ...EXTRA_COUNTRIES]),
].sort();

const KNOWN = new Set(KNOWN_COUNTRIES);

export function isCountryCode(input: unknown): input is string {
  return typeof input === "string" && KNOWN.has(input);
}

/**
 * Where a region came from: "chosen" (the person or the address), "timeZone" (the
 * device's), "unknown" (a time zone was given but names no country) or "default" (no
 * information at all: the site's long-standing default, the United States).
 */
export type RegionSource = "chosen" | "timeZone" | "unknown" | "default";

/** The country a calendar uses: the chosen one, else the time zone's, else none. */
export function regionFor(
  chosen: string | null | undefined,
  timeZone: string | null | undefined,
): { country: string | null; source: RegionSource } {
  const c = chosen?.toUpperCase();
  if (c && isCountryCode(c)) return { country: c, source: "chosen" };
  if (timeZone) {
    const fromZone = countryFromTimeZone(timeZone);
    return fromZone
      ? { country: fromZone, source: "timeZone" }
      : { country: null, source: "unknown" };
  }
  return { country: null, source: "default" };
}
