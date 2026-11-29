/**
 * Parish finders that list each church as <div class="pf-item" data-lat data-lng data-title
 * data-address data-phone data-website data-url> (the Archdiocese of New York's
 * /parish-finder/). The title is "Parish: Church"; the address is one comma-separated line
 * ("470, Westchester Avenue, Crestwood Gardens, City of Yonkers, Westchester County, New
 * York, 10707, United States"). Only entries whose line starts with a house number give a
 * street that can be confirmed.
 */
import { EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";
import { NOT_A_PARISH_NAME } from "./wpsl";

export interface PfItemsSource {
  key: string;
  jurisdiction: string;
  stateCode: string;
  stateName: string;
  listUrl: string;
  termsUrl: string;
  box: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

export const PF_ITEMS_SOURCES: Record<string, PfItemsSource> = {
  "us-archdiocese-new-york": {
    key: "us-archdiocese-new-york",
    jurisdiction: "Archdiocese of New York",
    stateCode: "NY",
    stateName: "New York",
    listUrl: "https://www.archny.org/parish-finder/",
    termsUrl: "https://www.archny.org/robots.txt",
    box: { minLat: 40.45, maxLat: 42.2, minLon: -74.8, maxLon: -73.4 },
  },
};

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\sdata-${name}="([^"]*)"`).exec(tag);
  const v = m ? decode(m[1]!) : "";
  return v || null;
}

/** "470, Westchester Avenue, …, City of Yonkers, Westchester County, New York, 10707, …". */
export function splitPfAddress(
  line: string,
  stateName: string,
): { street: string; city: string; zip: string } | null {
  const parts = line
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 4 || !/^\d+[A-Za-z]?(?:-\d+)?$/.test(parts[0]!)) return null;
  const zipAt = parts.findIndex((p) => /^\d{5}(?:-\d{4})?$/.test(p));
  if (zipAt < 0) return null;
  const stateAt = parts.lastIndexOf(stateName, zipAt);
  const before = parts.slice(2, stateAt > 0 ? stateAt : zipAt).filter((p) => !/\bCounty$/.test(p));
  const town = before[before.length - 1];
  if (!town) return null;
  return {
    street: `${parts[0]} ${parts[1]}`,
    city: town.replace(/^(?:City|Town|Village) of /, ""),
    zip: parts[zipAt]!.slice(0, 5),
  };
}

export function parsePfItems(html: string, source: PfItemsSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  for (const m of html.matchAll(/<div class="pf-item"([^>]*)>/g)) {
    const tag = m[1]!;
    const title = attr(tag, "title");
    const line = attr(tag, "address");
    if (!title || !line) continue;
    // "Parish: Church" names the church; a title without a colon is the church itself.
    const name = title.includes(":") ? title.slice(title.lastIndexOf(":") + 1).trim() : title;
    if (!name || NOT_A_PARISH_NAME.test(name)) continue;
    const address = splitPfAddress(line, source.stateName);
    if (!address) continue;
    const lat = Number(attr(tag, "lat"));
    const lon = Number(attr(tag, "lng"));
    const website = attr(tag, "website");
    out.push({
      officialId: `${source.key}:${attr(tag, "id") ?? name}`,
      sourceUrl: attr(tag, "url") ?? source.listUrl,
      name,
      street: address.street,
      city: address.city,
      stateCode: source.stateCode,
      postalCode: address.zip,
      phone: attr(tag, "phone"),
      email: null,
      website: website && /^https?:\/\//i.test(website) ? website : null,
      diocese: EASTERN_CHURCH_NAME.test(title) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/**
 * The Archdiocese of Washington's directory (adw.org/parish-directory/): each parish is a
 * `div.parish-listing__school.marker[data-lat][data-lng]` with its name (h4 a) and one line
 * "Address: 12700 Lanham Severn Road Bowie, MD, 20720" whose street and town are not
 * separated. The record keeps the whole "street town" in `street` and an empty `city`;
 * scripts/parishes/verify-diocese.ts splits it with the matched row's own town and drops
 * a row that does not split.
 */
export const ADW_SOURCE = {
  key: "us-archdiocese-washington",
  jurisdiction: "Archdiocese of Washington",
  stateCode: "MD",
  listUrl: "https://adw.org/parish-directory/",
  termsUrl: "https://adw.org/robots.txt",
  box: { minLat: 38.0, maxLat: 39.4, minLon: -77.4, maxLon: -76.2 },
} as const;

export function parseAdwListing(html: string): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  for (const m of html.matchAll(
    /<div class="parish-listing__school marker" data-lat="([^"]*)" data-lng="([^"]*)">([\s\S]*?)<\/p>/g,
  )) {
    const body = m[3]!;
    const href = /<a href="([^"]+)"/.exec(body)?.[1] ?? null;
    const name = decode(/<h4[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/.exec(body)?.[1] ?? "");
    const line = decode(
      (/Address:<\/em>([\s\S]*)$/.exec(body)?.[1] ?? "").replace(/<[^>]+>/g, " "),
    );
    const parts = /^(\d.+?),\s*([A-Z]{2}),?\s+(\d{5})/.exec(line);
    if (!name || !parts || NOT_A_PARISH_NAME.test(name)) continue;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    out.push({
      officialId: `${ADW_SOURCE.key}:${href ? href.replace(/\/$/, "").split("/").pop() : name}`,
      sourceUrl: href ?? ADW_SOURCE.listUrl,
      name,
      street: parts[1]!.trim(), // "street town": split later with the matched row's town
      city: "",
      stateCode: parts[2]!,
      postalCode: parts[3]!,
      phone: null,
      email: null,
      website: null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : ADW_SOURCE.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/** "12700 Lanham Severn Road Bowie" + "Bowie" → "12700 Lanham Severn Road"; null otherwise. */
export function splitStreetFromTown(streetAndTown: string, town: string): string | null {
  const t = town.trim();
  if (!t) return null;
  const re = new RegExp(`^(\\d.*\\S)\\s+${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  return re.exec(streetAndTown.trim())?.[1] ?? null;
}
