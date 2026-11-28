/**
 * presentParish: the ONE place a parish leaves the server through the API
 * (docs/api-v1.md §6). Lists, near-me, search, detail, favorites and offline
 * bundles all call it, so a field the parish verification lane withholds (an
 * address not confirmed against an official source, say) disappears from every
 * endpoint by changing `PUBLIC_PARISH_FIELDS` / `withheld()` here alone.
 *
 * Today it shows what the website's parish page shows: the name (transliterated
 * with the original beside it where the script is not the reader's), the
 * designation, the postal address and the coordinates for directions. Phone,
 * website, diocese and Mass / confession times are not shown on the website and
 * are withheld here until each is confirmed.
 */
import {
  parishAddressLines,
  parishDesignationLabel,
  parishDirectionsAddress,
  parishTextLanguage,
} from "@/lib/content-shared/parish";
import type { Locale } from "@/lib/i18n/locales";
import { localizeParishes } from "@/lib/translation/localize";

import { itemUrl } from "../types";

/** What a parish row may carry, from a full item or a projected list row. */
export interface ParishSource {
  id: string;
  slug: string;
  title: string;
  payload?: Record<string, unknown> | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  countryCode?: string | null;
  designation?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distanceMiles?: number;
}

export interface ApiParishSummary {
  id: string;
  type: "parish";
  slug: string;
  title: string;
  titleOriginal: string | null;
  designation: string;
  designationLabel: string | null;
  place: string;
  country: string | null;
  countryCode: string | null;
  url: string;
  location: { lat: number; lon: number } | null;
  distanceKm?: number;
  distanceMiles?: number;
}

export interface ApiParishBody {
  name: string;
  nameOriginal: string | null;
  nameLang: string | null;
  designation: string;
  designationLabel: string | null;
  addressLines: string[];
  addressLang: string | null;
  location: { lat: number; lon: number } | null;
  directions: { query: string; appleMapsUrl: string; googleMapsUrl: string } | null;
  attribution: { text: string; url: string } | null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** A field from the row, or from its payload when the row is a full item. */
function field(source: ParishSource, key: keyof ParishSource & string): unknown {
  const own = source[key];
  if (own !== undefined && own !== null) return own;
  return source.payload?.[key];
}

/** "Transliteration (Original)" → both halves; a name in the reader's script → itself. */
function splitOriginal(shown: string, stored: string): { title: string; original: string | null } {
  if (shown === stored) return { title: shown, original: null };
  const suffix = ` (${stored})`;
  return shown.endsWith(suffix)
    ? { title: shown.slice(0, -suffix.length), original: stored }
    : { title: shown, original: stored };
}

/** True when a parish record came from OpenStreetMap, whose licence asks for credit. */
function fromOpenStreetMap(source: ParishSource): boolean {
  const ref = text(source.payload?.sourceRef);
  if (ref && /^(?:osm|node|way|relation)[:/]/i.test(ref)) return true;
  const citations = source.payload?.citations;
  return (
    Array.isArray(citations) &&
    citations.some((c) => typeof c === "string" && /openstreetmap\.org/i.test(c))
  );
}

interface Prepared {
  source: ParishSource;
  title: string;
  original: string | null;
  country: string | null;
  countryCode: string | null;
}

async function prepare(sources: readonly ParishSource[], locale: Locale): Promise<Prepared[]> {
  const shown = await localizeParishes(
    sources.map((s) => ({
      title: s.title,
      country: text(field(s, "country")),
      countryCode: text(field(s, "countryCode")),
      payload: s.payload ?? {},
    })),
    { locale },
  );
  return sources.map((source, i) => {
    const local = shown[i];
    const { title, original } = splitOriginal(local?.title ?? source.title, source.title);
    return {
      source,
      title,
      original,
      country: text(local?.country) ?? text(field(source, "country")),
      countryCode: text(local?.countryCode) ?? text(field(source, "countryCode")),
    };
  });
}

function locationOf(source: ParishSource): { lat: number; lon: number } | null {
  const lat = num(field(source, "latitude"));
  const lon = num(field(source, "longitude"));
  return lat !== null && lon !== null ? { lat, lon } : null;
}

function summaryOf(p: Prepared): ApiParishSummary {
  const { source } = p;
  const designation = text(field(source, "designation")) ?? "parish";
  const place = [text(field(source, "city")), text(field(source, "state"))]
    .filter(Boolean)
    .join(", ");
  return {
    id: source.id,
    type: "parish",
    slug: source.slug,
    title: p.title,
    titleOriginal: p.original,
    designation,
    designationLabel: parishDesignationLabel(designation),
    place,
    country: p.country,
    countryCode: p.countryCode,
    url: itemUrl("PARISH", source.slug),
    location: locationOf(source),
    ...(typeof source.distanceMiles === "number"
      ? {
          distanceMiles: Math.round(source.distanceMiles * 10) / 10,
          distanceKm: Math.round(source.distanceMiles * 1.609344 * 10) / 10,
        }
      : {}),
  };
}

/** Parish rows for a list, near-me or search answer. */
export async function presentParishSummaries(
  sources: readonly ParishSource[],
  locale: Locale,
): Promise<ApiParishSummary[]> {
  return (await prepare(sources, locale)).map(summaryOf);
}

/** A parish's detail body (§6.2). */
export async function presentParish(source: ParishSource, locale: Locale): Promise<ApiParishBody> {
  const [p] = await prepare([source], locale);
  const prepared = p!;
  const designation = text(field(source, "designation")) ?? "parish";
  const parts = {
    address: text(field(source, "address")),
    postalCode: text(field(source, "postalCode")),
    city: text(field(source, "city")),
    state: text(field(source, "state")),
    country: prepared.country,
    countryCode: prepared.countryCode,
  };
  const addressLines = parishAddressLines(parts);
  const location = locationOf(source);
  const query = location
    ? `${location.lat},${location.lon}`
    : parishDirectionsAddress({ ...parts, country: text(field(source, "country")) });
  const named = encodeURIComponent(prepared.title);
  return {
    name: prepared.title,
    nameOriginal: prepared.original,
    nameLang: parishTextLanguage(prepared.original ?? prepared.title, prepared.countryCode) ?? null,
    designation,
    designationLabel: parishDesignationLabel(designation),
    addressLines,
    addressLang: parishTextLanguage(addressLines.join(" "), prepared.countryCode) ?? null,
    location,
    directions: query
      ? {
          query,
          appleMapsUrl: location
            ? `https://maps.apple.com/?ll=${query}&q=${named}`
            : `https://maps.apple.com/?q=${encodeURIComponent(query)}`,
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        }
      : null,
    attribution: fromOpenStreetMap(source)
      ? {
          text: "Map data © OpenStreetMap contributors",
          url: "https://www.openstreetmap.org/copyright",
        }
      : null,
  };
}

/** The summary of one full parish item, for related lists and favorites. */
export async function presentParishSummary(
  source: ParishSource,
  locale: Locale,
): Promise<ApiParishSummary> {
  const [summary] = await presentParishSummaries([source], locale);
  return summary!;
}
