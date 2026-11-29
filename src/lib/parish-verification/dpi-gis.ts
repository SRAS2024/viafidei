/**
 * Dioceses whose website is built on Diocesan's platform (cdn.diocesanweb.org) list their
 * parishes in one "dpi_gis" finder page: each parish is an <li class="dpi_gis-poi-list-item">
 * carrying data-name, data-address, data-city, data-statecode, data-zipcode, data-phone,
 * data-email, data-website and the diocese's own coordinates. One adapter reads them all.
 */
import { EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";

export interface DpiGisSource {
  key: string;
  /** "gis": the dpi_gis finder list; "module": the older parish list (div.parish.dpiModuleElement). */
  format?: "gis" | "module";
  jurisdiction: string;
  stateCode: string;
  listUrl: string;
  termsUrl: string;
  /** The area searched for the directory's own rows. */
  box: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

export const DPI_GIS_SOURCES: Record<string, DpiGisSource> = {
  "us-diocese-orlando": {
    key: "us-diocese-orlando",
    jurisdiction: "Diocese of Orlando",
    stateCode: "FL",
    listUrl: "https://www.orlandodiocese.org/find-a-parish/",
    termsUrl: "https://www.orlandodiocese.org/robots.txt",
    box: { minLat: 27.3, maxLat: 29.6, minLon: -82.7, maxLon: -80.3 },
  },
  "us-diocese-venice": {
    key: "us-diocese-venice",
    format: "module",
    jurisdiction: "Diocese of Venice",
    stateCode: "FL",
    listUrl: "https://www.dioceseofvenice.org/find-a-parish/",
    termsUrl: "https://www.dioceseofvenice.org/robots.txt",
    box: { minLat: 25.8, maxLat: 27.7, minLon: -82.9, maxLon: -80.8 },
  },
  "us-diocese-scranton": {
    key: "us-diocese-scranton",
    format: "module",
    jurisdiction: "Diocese of Scranton",
    stateCode: "PA",
    listUrl: "https://www.dioceseofscranton.org/find-a-parish/",
    termsUrl: "https://www.dioceseofscranton.org/robots.txt",
    box: { minLat: 40.5, maxLat: 42.1, minLon: -77.4, maxLon: -74.6 },
  },
  "us-diocese-wilmington": {
    key: "us-diocese-wilmington",
    jurisdiction: "Diocese of Wilmington",
    stateCode: "DE",
    listUrl: "https://www.cdow.org/find-a-parish/",
    termsUrl: "https://www.cdow.org/robots.txt",
    box: { minLat: 37.8, maxLat: 39.9, minLon: -76.4, maxLon: -74.9 },
  },
  "us-archdiocese-hartford": {
    key: "us-archdiocese-hartford",
    jurisdiction: "Archdiocese of Hartford",
    stateCode: "CT",
    listUrl: "https://www.archdioceseofhartford.org/parishes/",
    termsUrl: "https://www.archdioceseofhartford.org/robots.txt",
    box: { minLat: 40.9, maxLat: 42.1, minLon: -73.8, maxLon: -71.7 },
  },
  "us-diocese-st-petersburg": {
    key: "us-diocese-st-petersburg",
    format: "module",
    jurisdiction: "Diocese of St. Petersburg",
    stateCode: "FL",
    listUrl: "https://www.dosp.org/parishes/",
    termsUrl: "https://www.dosp.org/robots.txt",
    box: { minLat: 27.4, maxLat: 29.1, minLon: -83.0, maxLon: -81.9 },
  },
};

function decode(text: string): string {
  return text
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\bdata-${name}="([^"]*)"`).exec(tag);
  const value = m ? decode(m[1]!) : "";
  return value ? value : null;
}

/** Every parish of a dpi_gis finder page as an official record. */
export function parseDpiGisParishes(html: string, source: DpiGisSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<li class="dpi_gis-poi-list-item[^"]*"([^>]*)>/g)) {
    const tag = m[1]!;
    if (attr(tag, "module") !== "parishes") continue;
    const name = attr(tag, "name");
    const street = attr(tag, "address");
    const city = attr(tag, "city");
    const zip = /^\d{5}/.exec(attr(tag, "zipcode") ?? "")?.[0] ?? null;
    if (!name || !street || !city || !zip) continue;
    const id = attr(tag, "id") ?? name;
    if (seen.has(id)) continue;
    seen.add(id);
    const lat = Number(attr(tag, "latitude"));
    const lon = Number(attr(tag, "longitude"));
    const email = attr(tag, "email");
    const website = attr(tag, "website");
    out.push({
      officialId: `${source.key}:${id.replace(/^dpi_gis-parishes-list-item-/, "")}`,
      sourceUrl: source.listUrl,
      name,
      street,
      city,
      stateCode: attr(tag, "statecode") ?? source.stateCode,
      postalCode: zip,
      phone: attr(tag, "phone"),
      email: email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email.toLowerCase() : null,
      website: website && /^https?:\/\//i.test(website) ? website : null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/** The older Diocesan parish list: one div.parish.dpiModuleElement per parish. */
export function parseDpiModuleParishes(html: string, source: DpiGisSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  const starts = [...html.matchAll(/<div class="parish dpiModuleElement"([^>]*)>/g)];
  starts.forEach((m, i) => {
    const tag = m[1]!;
    const body = html.slice(m.index! + m[0].length, starts[i + 1]?.index ?? m.index! + 6000);
    const name = attr(tag, "name");
    const lines = [...body.matchAll(/<div class="address">([^<]*)<\/div>/g)].map((a) =>
      decode(a[1]!),
    );
    // Some sites print the address lines; others keep them only in data attributes.
    const place = /^(.+?),\s*([A-Z]{2})\s+(\d{5})/.exec(lines[1] ?? "");
    const street = lines[0] ?? attr(tag, "address");
    const city = place?.[1] ?? attr(tag, "city");
    const zip = place?.[3] ?? /^\d{5}/.exec(attr(tag, "zipcode") ?? "")?.[0] ?? null;
    if (!name || !street || !city || !zip) return;
    const info = body.slice(0, Math.max(0, body.indexOf("assignmentName")) || 1500);
    const phone =
      /(\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4})/.exec(info.replace(/\d{5}(?:-\d{4})?/g, " "))?.[1] ??
      null;
    const site = attr(tag, "websiteUrl");
    const lat = Number(attr(tag, "latitude"));
    const lon = Number(attr(tag, "longitude"));
    out.push({
      officialId: `${source.key}:${attr(tag, "slug") ?? attr(tag, "id") ?? name}`,
      sourceUrl: source.listUrl,
      name,
      street,
      city,
      stateCode: place?.[2] ?? source.stateCode,
      postalCode: zip,
      phone,
      email: null,
      website: site ? (/^https?:\/\//i.test(site) ? site : `http://${site}`) : null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  });
  return out;
}

/** A Diocesan-platform page in whichever of its two formats the source uses. */
export function parseDiocesanParishes(html: string, source: DpiGisSource): OfficialParishRecord[] {
  return source.format === "module"
    ? parseDpiModuleParishes(html, source)
    : parseDpiGisParishes(html, source);
}
