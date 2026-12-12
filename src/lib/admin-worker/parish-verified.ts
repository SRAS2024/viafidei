/**
 * Parish details confirmed by hand against the parish's and its diocese's own pages.
 *
 * The directory's rows come from OpenStreetMap and Nominatim, whose computed addresses
 * are sometimes wrong (Blessed Trinity, Jacksonville, was live as "Oregan Lane …
 * 33216", a parent street and a computed postcode, until migration 0191). A row listed
 * here keeps the confirmed values whatever a lane proposes: every protected update has
 * them put back (content-protection.ts), the monthly refresh does not replace them from
 * a scrape (parish-refresh.ts), and the dedup, address-research and website lanes never
 * unpublish the row (parish-refresh.ts, parish-address-research.ts,
 * parish-website-verification.ts). Migration 0191 stores the same values; a test keeps
 * the two equal.
 *
 * Kept in code, not in the payload: verification sources and dates are internal and
 * the stored payload reaches signed-in readers' JSON (/api/saved/parishes).
 */

import {
  VERIFIED_FIELDS_KEY,
  confirmedParishFields,
  officiallyConfirmedFields,
} from "@/lib/content-shared/parish-confirmed";

/**
 * The payload keys a set of confirmed fields locks. A confirmed street locks the town
 * it stands in too; "location" is the coordinate pair; the list of confirmed names is
 * itself locked, so no lane can drop a confirmation.
 */
export function lockedPayloadKeys(confirmed: Iterable<string>): Set<string> {
  const keys = new Set<string>();
  for (const name of confirmed) {
    if (name === "location") {
      keys.add("latitude");
      keys.add("longitude");
    } else {
      keys.add(name);
    }
    if (name === "address" || name === "postalCode") {
      for (const k of ["city", "state", "country", "countryCode"]) keys.add(k);
    }
  }
  if (keys.size > 0) keys.add(VERIFIED_FIELDS_KEY);
  return keys;
}

export interface VerifiedParish {
  /** The confirmed values, as the payload stores them (with `verifiedFields`). */
  fields: Readonly<Record<string, string | number | readonly string[]>>;
  /** The pages each value was read from. */
  sources: readonly string[];
  /** When they were last read (YYYY-MM-DD). */
  checkedOn: string;
}

export const VERIFIED_PARISHES: ReadonlyMap<string, VerifiedParish> = new Map([
  [
    "blessed-trinity-catholic-church-jacksonville",
    {
      fields: {
        address: "10472 Beach Boulevard",
        city: "Jacksonville",
        state: "Florida",
        postalCode: "32246",
        country: "United States",
        countryCode: "US",
        phone: "(904) 641-1414",
        email: "office@btccjax.org",
        website: "https://btccjax.org",
        diocese: "Diocese of St. Augustine",
        designation: "parish",
        // The church building (OpenStreetMap way 429919351, building=church, on the
        // parish grounds on Beach Boulevard); the address point of 10472 Beach
        // Boulevard (node 8691932082) is 240 m south, by the school.
        latitude: 30.28597796362,
        longitude: -81.54194211731,
        // Migration 0160 stamps the same list on the row (parish-confirmed.ts).
        verifiedFields: [
          "address",
          "postalCode",
          "location",
          "phone",
          "email",
          "website",
          "diocese",
        ],
      },
      sources: [
        "https://btccjax.org",
        "https://dosafl.com/parish/blessed-trinity-catholic-church/",
        "https://www.openstreetmap.org/way/429919351",
      ],
      checkedOn: "2026-11-28",
    },
  ],
]);

/** The confirmed details of a parish, or null when none are recorded. */
export function verifiedParish(slug: string | null | undefined): VerifiedParish | null {
  return slug ? (VERIFIED_PARISHES.get(slug) ?? null) : null;
}

/**
 * True when a lane must never unpublish this parish on its own judgment: it is listed
 * here, or its stored payload records a field confirmed against an official source
 * (`verifiedFields`, written only by the verification writer and migrations). A website
 * the worker confirmed by the parish's own address (and nothing else) does not count.
 */
export function isVerifiedParish(
  slug: string | null | undefined,
  payload?: Record<string, unknown> | null,
): boolean {
  return verifiedParish(slug) !== null || officiallyConfirmedFields(payload ?? null).size > 0;
}

/** The payload keys no lane may change on this parish. */
function lockedKeysFor(
  slug: string | null | undefined,
  current: Record<string, unknown> | null | undefined,
): Set<string> {
  const keys = lockedPayloadKeys(confirmedParishFields(current ?? null));
  const verified = verifiedParish(slug);
  if (verified) for (const key of Object.keys(verified.fields)) keys.add(key);
  return keys;
}

/**
 * A proposed parish payload with every confirmed value put back: the code-listed
 * values first, then whatever the stored row has confirmed (`current`). Only the
 * verification writer passes `{ verification: true }`, which lets it change them.
 */
export function withVerifiedParishFields(
  slug: string | null | undefined,
  proposed: Record<string, unknown>,
  current?: Record<string, unknown> | null,
  opts: { verification?: boolean } = {},
): Record<string, unknown> {
  const verified = verifiedParish(slug);
  const confirmedNow = confirmedParishFields(current ?? null);
  if (opts.verification || (!verified && confirmedNow.size === 0)) return proposed;
  const out = { ...proposed };
  if (current) {
    for (const key of lockedPayloadKeys(confirmedNow)) {
      if (key in current) out[key] = current[key];
      else delete out[key];
    }
  }
  return verified ? { ...out, ...verified.fields } : out;
}

/** A lane's changes without the ones that would move a confirmed value. */
export function withoutVerifiedParishChanges<T extends Record<string, unknown>>(
  slug: string | null | undefined,
  changes: T,
  current?: Record<string, unknown> | null,
): Partial<T> {
  const locked = lockedKeysFor(slug, current);
  if (locked.size === 0) return changes;
  const kept: Partial<T> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (!locked.has(key)) (kept as Record<string, unknown>)[key] = value;
  }
  return kept;
}
