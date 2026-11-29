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

export interface VerifiedParish {
  /** The confirmed values, as the payload stores them. */
  fields: Readonly<Record<string, string | number>>;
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

/** True when a lane must never unpublish this parish on its own judgment. */
export function isVerifiedParish(slug: string | null | undefined): boolean {
  return verifiedParish(slug) !== null;
}

/** A proposed parish payload with every confirmed value put back. */
export function withVerifiedParishFields(
  slug: string | null | undefined,
  proposed: Record<string, unknown>,
): Record<string, unknown> {
  const verified = verifiedParish(slug);
  return verified ? { ...proposed, ...verified.fields } : proposed;
}

/** A lane's changes without the ones that would move a confirmed value. */
export function withoutVerifiedParishChanges<T extends Record<string, unknown>>(
  slug: string | null | undefined,
  changes: T,
): Partial<T> {
  const verified = verifiedParish(slug);
  if (!verified) return changes;
  const kept: Partial<T> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (!(key in verified.fields)) (kept as Record<string, unknown>)[key] = value;
  }
  return kept;
}
