/**
 * Dioceses whose parish map is a Google My Maps map: its KML export
 * (https://www.google.com/maps/d/kml?mid=<id>&forcekml=1; robots.txt allows /maps/d/) gives
 * each placemark's fields as ExtendedData (Name / Street or Address / City / State / Zip or
 * Zipcode / Phone / Website) and, when the map has them, its point.
 */
import { EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";
import { decodeHtmlEntities } from "./text";
import { NOT_A_PARISH_NAME } from "./wpsl";

export interface KmlSource {
  key: string;
  jurisdiction: string;
  stateCode: string;
  mapId: string;
  /** The diocese's page that embeds the map (the official source of record). */
  listUrl: string;
  termsUrl: string;
  box: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

export const KML_SOURCES: Record<string, KmlSource> = {
  "us-archdiocese-san-antonio": {
    key: "us-archdiocese-san-antonio",
    jurisdiction: "Archdiocese of San Antonio",
    stateCode: "TX",
    mapId: "1T41txtQyLyuzWA6UONYMy6HgOFZT0PA",
    listUrl: "https://www.archsa.org/parishes/",
    termsUrl: "https://www.archsa.org/robots.txt",
    box: { minLat: 28.0, maxLat: 30.7, minLon: -100.7, maxLon: -97.4 },
  },
  "us-diocese-brooklyn": {
    key: "us-diocese-brooklyn",
    jurisdiction: "Diocese of Brooklyn",
    stateCode: "NY",
    mapId: "1k31-an3WpERaNZfoD9oqcYV6Q8s",
    listUrl: "https://www.dioceseofbrooklyn.org/parishes/",
    termsUrl: "https://www.dioceseofbrooklyn.org/robots.txt",
    box: { minLat: 40.54, maxLat: 40.82, minLon: -74.06, maxLon: -73.69 },
  },
};

export function kmlUrl(source: KmlSource): string {
  return `https://www.google.com/maps/d/kml?mid=${source.mapId}&forcekml=1`;
}

function strip(text: string): string {
  return decodeHtmlEntities(text.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " "));
}

function fields(placemark: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of placemark.matchAll(/<Data name="([^"]+)">\s*<value>([\s\S]*?)<\/value>/g)) {
    const v = strip(m[2]!);
    if (v) out.set(m[1]!.toLowerCase(), v);
  }
  return out;
}

const pick = (f: Map<string, string>, ...keys: string[]) => {
  for (const k of keys) {
    const v = f.get(k);
    if (v) return v;
  }
  return null;
};

export function parseKmlPlacemarks(kml: string, source: KmlSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  const seen = new Set<string>();
  // Placemarks in a schools folder are not parishes.
  const schoolSpans: Array<[number, number]> = [];
  for (const f of kml.matchAll(/<Folder>\s*<name>([\s\S]*?)<\/name>([\s\S]*?)<\/Folder>/g)) {
    if (/school/i.test(f[1]!)) schoolSpans.push([f.index!, f.index! + f[0].length]);
  }
  for (const m of kml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
    if (schoolSpans.some(([a, b]) => m.index! >= a && m.index! < b)) continue;
    const p = m[1]!;
    const f = fields(p);
    const name =
      pick(f, "name", "parish", "parish name", "title") ??
      strip(/<name>([\s\S]*?)<\/name>/.exec(p)?.[1] ?? "");
    const street = pick(f, "street", "address", "street address");
    const city = pick(f, "city", "town");
    const zip =
      /\d{5}/.exec(pick(f, "zipcode", "zip", "zip code", "postal code") ?? "")?.[0] ?? null;
    if (!name || !street || !city || !zip || NOT_A_PARISH_NAME.test(name)) continue;
    const key = `${name}|${street}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const point = /<Point>\s*<coordinates>\s*([-\d.]+),([-\d.]+)/.exec(p);
    const website = pick(f, "website", "url", "web site");
    out.push({
      officialId: `${source.key}:${key
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 80)}`,
      sourceUrl: source.listUrl,
      name,
      street,
      city,
      stateCode: (pick(f, "state") ?? source.stateCode).slice(0, 2).toUpperCase(),
      postalCode: zip,
      phone: pick(f, "phone", "telephone", "phone number"),
      email: null,
      website: website && /^https?:\/\//i.test(website) ? website : null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
      latitude: point && Number.isFinite(Number(point[2])) ? Number(point[2]) : null,
      longitude: point && Number.isFinite(Number(point[1])) ? Number(point[1]) : null,
    });
  }
  return out;
}
