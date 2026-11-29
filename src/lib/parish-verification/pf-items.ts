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
