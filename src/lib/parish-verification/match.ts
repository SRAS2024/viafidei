/**
 * Matching an official parish record (diocese, eparchy, bishops' conference) to the
 * directory's own listing (owner item 10; plan lanes/parishes-plan.md §4).
 *
 * The official side is the truth for what it states; the directory's row is matched by
 * independent signals and confirmed only when they agree:
 *   - the same name (folded, stop words dropped: `normalizedParishName`) AND the same town;
 *   - plus, where our row has them, the same website host or the same phone number;
 *   - and no rival: exactly one of our rows fits, and it fits no other official record.
 * Anything less is "ambiguous" (reported, never written) or "unmatched".
 */
import { normalizedParishName } from "@/lib/admin-worker/parish-address";

export interface OfficialParishRecord {
  officialId: string;
  sourceUrl: string;
  name: string;
  street: string;
  city: string;
  stateCode: string;
  postalCode: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  /** The official diocese; null for an Eastern Catholic parish a Latin diocese lists. */
  diocese: string | null;
  /** The official address geocoded (US Census Geocoder), when known. */
  latitude?: number | null;
  longitude?: number | null;
}

export interface DirectoryParishRow {
  id: string;
  slug: string;
  title: string;
  payload: Record<string, unknown>;
}

export type MatchVerdict =
  | { kind: "matched"; official: OfficialParishRecord; row: DirectoryParishRow; signals: string[] }
  | {
      kind: "ambiguous";
      official: OfficialParishRecord;
      candidates: DirectoryParishRow[];
      reason: string;
    }
  | { kind: "unmatched"; official: OfficialParishRecord };

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function fold(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "St." / "Saint" / "St" are one word; "Mission" and "Chapel" are not part of a name. */
export function matchName(name: string): string {
  const base = normalizedParishName(name.replace(/\b(?:mission|chapel|shrine)\b/gi, " "));
  return base
    .split(" ")
    .filter(Boolean)
    .filter((w) => !["mission", "chapel", "shrine", "basilica", "cathedral"].includes(w))
    .join(" ");
}

export function websiteHost(url: unknown): string | null {
  try {
    const host = new URL(text(url)).hostname.toLowerCase();
    return host.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function phoneDigits(phone: unknown): string | null {
  const digits = text(phone)
    .replace(/\D/g, "")
    .replace(/^1(?=\d{10}$)/, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

const US_STATES: Record<string, string> = {
  AL: "alabama",
  AK: "alaska",
  AZ: "arizona",
  AR: "arkansas",
  CA: "california",
  CO: "colorado",
  CT: "connecticut",
  DE: "delaware",
  DC: "district of columbia",
  FL: "florida",
  GA: "georgia",
  HI: "hawaii",
  ID: "idaho",
  IL: "illinois",
  IN: "indiana",
  IA: "iowa",
  KS: "kansas",
  KY: "kentucky",
  LA: "louisiana",
  ME: "maine",
  MD: "maryland",
  MA: "massachusetts",
  MI: "michigan",
  MN: "minnesota",
  MS: "mississippi",
  MO: "missouri",
  MT: "montana",
  NE: "nebraska",
  NV: "nevada",
  NH: "new hampshire",
  NJ: "new jersey",
  NM: "new mexico",
  NY: "new york",
  NC: "north carolina",
  ND: "north dakota",
  OH: "ohio",
  OK: "oklahoma",
  OR: "oregon",
  PA: "pennsylvania",
  RI: "rhode island",
  SC: "south carolina",
  SD: "south dakota",
  TN: "tennessee",
  TX: "texas",
  UT: "utah",
  VT: "vermont",
  VA: "virginia",
  WA: "washington",
  WV: "west virginia",
  WI: "wisconsin",
  WY: "wyoming",
  PR: "puerto rico",
  GU: "guam",
};

function sameTown(official: OfficialParishRecord, row: DirectoryParishRow): boolean {
  return fold(text(row.payload.city)) === fold(official.city);
}

function sameState(official: OfficialParishRecord, row: DirectoryParishRow): boolean {
  const state = fold(text(row.payload.state));
  return (
    !state ||
    state === official.stateCode.toLowerCase() ||
    state === (US_STATES[official.stateCode] ?? "")
  );
}

/** Metres between two points (haversine). */
export function metresBetween(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const r = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Within this, our point and the official address are the same place (GNIS points sit off). */
export const SAME_PLACE_M = 1_500;
/** Beyond this, never the same place. */
export const NEVER_SAME_M = 5_000;
/**
 * Beyond SAME_PLACE_M, a match on name and town alone is doubted (the row may be another
 * church of the same name, or an old site); a website or telephone match must back it.
 */

function distanceOf(official: OfficialParishRecord, row: DirectoryParishRow): number | null {
  const lat = row.payload.latitude;
  const lon = row.payload.longitude;
  if (!Number.isFinite(official.latitude) || !Number.isFinite(official.longitude)) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return metresBetween(
    { lat: official.latitude as number, lon: official.longitude as number },
    { lat: lat as number, lon: lon as number },
  );
}

/** Each official record against the rows of its area. */
export function matchOfficialRecords(
  officials: readonly OfficialParishRecord[],
  rows: readonly DirectoryParishRow[],
): MatchVerdict[] {
  const byName = new Map<string, DirectoryParishRow[]>();
  for (const row of rows) {
    const key = matchName(row.title);
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), row]);
  }
  const first = officials.map((official): MatchVerdict => {
    const key = matchName(official.name);
    const host = websiteHost(official.website);
    const phone = phoneDigits(official.phone);
    const named = (byName.get(key) ?? []).filter((r) => sameState(official, r));
    const inTown = named.filter((r) => sameTown(official, r));
    // Our row's own website or phone naming the same parish is as good as the town.
    const byContact = rows.filter(
      (r) =>
        (host !== null && websiteHost(r.payload.website) === host) ||
        (phone !== null && phoneDigits(r.payload.phone) === phone),
    );
    const contactAndName = byContact.filter((r) => matchName(r.title) === key);
    // A row with no town (or another town's name) at the official address's place.
    const near = named.filter((r) => {
      const d = distanceOf(official, r);
      return d !== null && d <= SAME_PLACE_M;
    });
    const pool = inTown.length > 0 ? inTown : contactAndName.length > 0 ? contactAndName : near;
    if (pool.length === 1) {
      const row = pool[0]!;
      const signals = ["name"];
      if (sameTown(official, row)) signals.push("town");
      if (host && websiteHost(row.payload.website) === host) signals.push("website");
      if (phone && phoneDigits(row.payload.phone) === phone) signals.push("phone");
      const d = distanceOf(official, row);
      if (d !== null && d <= SAME_PLACE_M) signals.push("place");
      if (signals.length < 2) {
        return { kind: "ambiguous", official, candidates: pool, reason: "name only" };
      }
      // Name and town alone, but our point is far from the official address: perhaps
      // another church of the same name, or an old site. Not confirmed.
      // Beyond this, not even a shared website or telephone (often one parish office for
      // several churches) makes our point the official church.
      if (d !== null && d > NEVER_SAME_M) {
        return {
          kind: "ambiguous",
          official,
          candidates: pool,
          reason: `${Math.round(d)} m from the official address`,
        };
      }
      if (
        d !== null &&
        d > SAME_PLACE_M &&
        !signals.includes("website") &&
        !signals.includes("phone")
      ) {
        return {
          kind: "ambiguous",
          official,
          candidates: pool,
          reason: `${Math.round(d)} m from the official address`,
        };
      }
      return { kind: "matched", official, row, signals };
    }
    if (pool.length > 1) {
      return {
        kind: "ambiguous",
        official,
        candidates: pool,
        reason: "several rows with this name in town",
      };
    }
    if (named.length > 0) {
      return { kind: "ambiguous", official, candidates: named, reason: "same name, another town" };
    }
    return { kind: "unmatched", official };
  });
  // No row may be confirmed as two official parishes.
  const claims = new Map<string, number>();
  for (const v of first)
    if (v.kind === "matched") claims.set(v.row.id, (claims.get(v.row.id) ?? 0) + 1);
  return first.map((v) =>
    v.kind === "matched" && (claims.get(v.row.id) ?? 0) > 1
      ? {
          kind: "ambiguous",
          official: v.official,
          candidates: [v.row],
          reason: "row claimed twice",
        }
      : v,
  );
}
