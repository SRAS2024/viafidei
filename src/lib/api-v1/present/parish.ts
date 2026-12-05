/**
 * presentParish: the ONE place a parish leaves the server through the API
 * (docs/api-v1.md §6). Lists, near-me, search, detail, favorites and offline
 * bundles all call it, so a field the parish verification lane withholds (an
 * address not confirmed against an official source, say) disappears from every
 * endpoint by changing `PUBLIC_PARISH_FIELDS` / `withheld()` here alone.
 *
 * Today it shows what the website's parish page shows: the name (transliterated
 * with the original beside it where the script is not the reader's), the
 * designation, the postal address and the coordinates for directions, and, for the
 * apps' Parish tab, the parish's own website once that address is confirmed. Phone,
 * diocese and Mass / confession times are withheld until each is confirmed.
 */
import {
  parishAddressLines,
  parishDesignationLabel,
  parishDirectionsAddress,
  parishTextLanguage,
} from "@/lib/content-shared/parish";
import {
  OSM_ATTRIBUTION,
  mapsSearchUrls,
  parishFromOpenStreetMap,
  parishMapsSearchQuery,
  publicParishDetails,
  type PublicParishDetails,
} from "@/lib/content-shared/parish-confirmed";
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
  /** payload.verifiedFields, when the row is a projected list row. */
  verifiedFields?: unknown;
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
  /** Only when the street address is confirmed (parish-confirmed.ts). */
  directions: { query: string; appleMapsUrl: string; googleMapsUrl: string } | null;
  /** An unconfirmed listing's "Look it up in Maps": a search for "<name>, <town>". */
  mapsSearch: { query: string; appleMapsUrl: string; googleMapsUrl: string } | null;
  attribution: { text: string; url: string } | null;
  /**
   * The parish's own website, only when its address is confirmed (`website` in
   * verifiedFields, parish-confirmed.ts): what the apps' Parish tab shows. `secure`
   * is false for a site without https (the apps then open it in the browser).
   */
  website: ApiParishWebsite | null;
}

export interface ApiParishWebsite {
  /** An absolute http(s) address. */
  url: string;
  /** Its host, lowercase (punycode for a name in another script). */
  host: string;
  secure: boolean;
}

/**
 * A confirmed website as the apps receive it: an absolute http(s) address (a bare
 * "www.parish.org" is read as https), or null when the stored value is not one.
 */
export function presentParishWebsite(value: string | null): ApiParishWebsite | null {
  const raw = value?.trim();
  if (!raw || raw.length > 2048 || /\s/.test(raw)) return null;
  const absolute = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`;
  let u: URL;
  try {
    u = new URL(absolute);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!u.hostname.includes(".") || u.username || u.password) return null;
  return { url: u.href, host: u.hostname.toLowerCase(), secure: u.protocol === "https:" };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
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
  return parishFromOpenStreetMap(source.payload ?? null);
}

/**
 * The row's details as a reader may see them: anything not confirmed against an
 * official source is null (owner item 10). Every value below reads through this.
 */
function shownDetails(source: ParishSource): PublicParishDetails {
  const keys = [
    "address",
    "postalCode",
    "city",
    "state",
    "country",
    "countryCode",
    "latitude",
    "longitude",
    "phone",
    "email",
    "website",
    "diocese",
  ] as const;
  const values: Record<string, unknown> = {};
  for (const key of keys) values[key] = field(source, key as keyof ParishSource & string);
  return publicParishDetails(values, source.verifiedFields ?? source.payload?.verifiedFields);
}

interface Prepared {
  source: ParishSource;
  locale: Locale;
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
      locale,
      title,
      original,
      country: text(local?.country) ?? text(field(source, "country")),
      countryCode: text(local?.countryCode) ?? text(field(source, "countryCode")),
    };
  });
}

function locationOf(source: ParishSource): { lat: number; lon: number } | null {
  const { latitude: lat, longitude: lon } = shownDetails(source);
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
    designationLabel: parishDesignationLabel(designation, p.locale),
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
  const shown = shownDetails(source);
  const parts = {
    address: shown.address,
    postalCode: shown.postalCode,
    city: shown.city,
    state: shown.state,
    country: prepared.country,
    countryCode: prepared.countryCode,
  };
  const addressLines = parishAddressLines(parts);
  const location = locationOf(source);
  // Directions only to a confirmed address or building; otherwise a Maps search.
  const query = !shown.addressConfirmed
    ? null
    : location
      ? `${location.lat},${location.lon}`
      : parishDirectionsAddress({ ...parts, country: shown.country });
  const named = encodeURIComponent(prepared.title);
  const searchQuery = query
    ? null
    : parishMapsSearchQuery(prepared.title, { ...parts, country: prepared.country });
  return {
    name: prepared.title,
    nameOriginal: prepared.original,
    nameLang: parishTextLanguage(prepared.original ?? prepared.title, prepared.countryCode) ?? null,
    designation,
    designationLabel: parishDesignationLabel(designation, locale),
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
    mapsSearch: searchQuery ? { query: searchQuery, ...mapsSearchUrls(searchQuery) } : null,
    attribution: fromOpenStreetMap(source) ? { ...OSM_ATTRIBUTION } : null,
    website: presentParishWebsite(shown.website),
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

/**
 * A parish's one-line subtitle in the reader's language: its designation, its town with
 * the country's name in that language, and its diocese when confirmed ("Parroquia ·
 * Baltimore, MD, Estados Unidos · Archdiocese of Baltimore"). The stored subtitle is
 * English; the API detail shows this one.
 */
export async function presentParishSubtitle(source: ParishSource, locale: Locale): Promise<string> {
  const [p] = await prepare([source], locale);
  const designation = text(field(source, "designation")) ?? "parish";
  const shown = shownDetails(source);
  const place = [text(field(source, "city")), text(field(source, "state")), p?.country]
    .filter(Boolean)
    .join(", ");
  return [parishDesignationLabel(designation, locale), place || null, shown.diocese]
    .filter(Boolean)
    .join(" · ");
}
