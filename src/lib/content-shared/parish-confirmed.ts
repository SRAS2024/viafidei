/**
 * Which of a parish's details may be shown (owner item 10, 2026-11-28).
 *
 * The directory came almost entirely from OpenStreetMap, and its street lines and
 * postal codes are often Nominatim's guesses (a parent street with no number, a
 * computed postcode). The owner asked that every listing be checked against the
 * parish's or its diocese's own pages and that whatever cannot be confirmed be
 * withheld. So a detail reaches a reader ONLY when its name is in the payload's
 * `verifiedFields` list, which the verification writer (and migrations such as 0191)
 * stamps beside the confirmed values. The list holds field names only: the sources
 * and dates of each check stay in the internal `ParishFieldVerification` table and
 * never enter the payload, which reaches signed-in readers' JSON.
 *
 * What every listing still shows: the name, the designation and the town (city,
 * state or region, country). An unconfirmed listing offers a Maps search for
 * "<name>, <town>" instead of directions.
 *
 * Every surface reads through here: the parish page and directory cards
 * (ParishCard via `publicParishDetails`), the SQL list projection
 * (`toParishItem`, `parishSearchSql`), and the API presenter
 * (`src/lib/api-v1/present/parish.ts`).
 */

/** The details that are withheld until confirmed. */
export const CONFIRMABLE_PARISH_FIELDS = [
  "address",
  "postalCode",
  "location",
  "phone",
  "email",
  "website",
  "diocese",
  "massTimes",
  "confessionTimes",
] as const;

export type ConfirmableParishField = (typeof CONFIRMABLE_PARISH_FIELDS)[number];

/** The payload key holding the names of the confirmed fields. */
export const VERIFIED_FIELDS_KEY = "verifiedFields";

/** The names of a parish's confirmed fields, read from its payload (or a projected list). */
export function confirmedParishFields(source: unknown): ReadonlySet<string> {
  const list = Array.isArray(source)
    ? source
    : source && typeof source === "object"
      ? (source as Record<string, unknown>)[VERIFIED_FIELDS_KEY]
      : null;
  if (!Array.isArray(list)) return new Set();
  return new Set(list.filter((v): v is string => typeof v === "string"));
}

/**
 * The confirmed fields that only an official source confirms: all but "website", which the
 * worker may also confirm on its own when the parish's site shows the parish's address
 * (the address-match lane, src/lib/admin-worker/parish-website-match.ts). A listing whose
 * only confirmed field is its website has not been checked against an official directory:
 * the deploy loader still applies an official file's rows to it, and the lanes that spare
 * officially confirmed listings (merges, address research, communion checks) do not spare
 * it. scripts/apply-parish-verifications.js keeps the same rule; a test holds them equal.
 */
export function officiallyConfirmedFields(source: unknown): ReadonlySet<string> {
  const all = confirmedParishFields(source);
  return new Set([...all].filter((field) => field !== "website"));
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export interface PublicParishDetails {
  /** Always shown: the town. */
  city: string | null;
  state: string | null;
  country: string | null;
  countryCode: string | null;
  /** Shown only when confirmed. */
  address: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  diocese: string | null;
  /** True when the street address is confirmed, so directions may be offered. */
  addressConfirmed: boolean;
}

/** A parish's details as a reader may see them: unconfirmed ones are null. */
export function publicParishDetails(
  values: Record<string, unknown>,
  verifiedFields: unknown = values[VERIFIED_FIELDS_KEY],
): PublicParishDetails {
  const confirmed = confirmedParishFields(verifiedFields);
  const pick = (key: ConfirmableParishField, field = key) =>
    confirmed.has(key) ? text(values[field]) : null;
  const located = confirmed.has("location");
  const address = pick("address");
  return {
    city: text(values.city),
    state: text(values.state),
    country: text(values.country),
    countryCode: text(values.countryCode),
    address,
    postalCode: pick("postalCode"),
    latitude: located ? num(values.latitude) : null,
    longitude: located ? num(values.longitude) : null,
    phone: pick("phone"),
    email: pick("email"),
    website: pick("website"),
    diocese: pick("diocese"),
    addressConfirmed: address !== null,
  };
}

/** "<name>, <town>" — what an unconfirmed listing's Maps search looks for. */
export function parishMapsSearchQuery(
  name: string,
  place: { city?: string | null; state?: string | null; country?: string | null },
): string {
  return [name, text(place.city), text(place.state), text(place.country)]
    .filter(Boolean)
    .join(", ");
}

/** Maps search links (not directions) for a query. */
export function mapsSearchUrls(query: string): { appleMapsUrl: string; googleMapsUrl: string } {
  const q = encodeURIComponent(query);
  return {
    appleMapsUrl: `https://maps.apple.com/?q=${q}`,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`,
  };
}

/** The OpenStreetMap credit its licence (ODbL) asks for wherever its data is shown. */
export const OSM_ATTRIBUTION = {
  text: "Map data © OpenStreetMap contributors",
  url: "https://www.openstreetmap.org/copyright",
} as const;

/** True when a parish record came from OpenStreetMap. */
export function parishFromOpenStreetMap(
  payload: Record<string, unknown> | null | undefined,
): boolean {
  const ref = text(payload?.sourceRef);
  if (ref && /^(?:osm|node|way|relation)[:/]/i.test(ref)) return true;
  const citations = payload?.citations;
  return (
    Array.isArray(citations) &&
    citations.some((c) => typeof c === "string" && /openstreetmap\.org/i.test(c))
  );
}
