/**
 * The visitor's region, worked out without asking: the country of their device's time
 * zone (IANA tz database `zone.tab`, one country per zone; tz-country.json). An explicit
 * choice always wins over it, and the answer always says which it was.
 *
 * Nothing leaves the device for this: the browser or the app reads its own time zone.
 */
import table from "./tz-country.json";

const ZONES: Record<string, string> = table.zones;

/** The tz database version the table was made from ("2026f"). */
export const TZDB_VERSION: string = table.tzdb;

/** ISO 3166-1 alpha-2 country of an IANA time zone, or null when unknown. */
export function countryFromTimeZone(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null;
  return ZONES[timeZone] ?? null;
}

/** The device's own time zone, or null where it cannot be read. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/** Every country the table knows, as ISO codes, once each. */
export const KNOWN_COUNTRIES: readonly string[] = [...new Set(Object.values(ZONES))].sort();

export function isCountryCode(input: unknown): input is string {
  return typeof input === "string" && /^[A-Z]{2}$/.test(input) && KNOWN_COUNTRIES.includes(input);
}

export type RegionSource = "chosen" | "timeZone" | "default";

/** The country a calendar uses: the chosen one, else the time zone's, else none. */
export function regionFor(
  chosen: string | null | undefined,
  timeZone: string | null | undefined,
): { country: string | null; source: RegionSource } {
  const c = chosen?.toUpperCase();
  if (c && isCountryCode(c)) return { country: c, source: "chosen" };
  const fromZone = countryFromTimeZone(timeZone);
  if (fromZone) return { country: fromZone, source: "timeZone" };
  return { country: null, source: "default" };
}
