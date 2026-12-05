/**
 * The Archdiocese of Philadelphia: its parish finder is an ArcGIS web map (item
 * 23d35d606b8c426b9350ea3915210f9b) whose "Church Location" layers give each church's point
 * and a link to the archdiocese's own parish page (archphila.org/parish/<slug>/). That page
 * gives the church's address (#parishaddress) apart from the rectory's (#fulladdress), the
 * rectory telephone and email, and the parish's website.
 */
import { decodeCfEmail, EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";
import { decodeHtmlEntities } from "./text";

export const ARCHPHILA_SOURCE = {
  key: "us-archdiocese-philadelphia",
  jurisdiction: "Archdiocese of Philadelphia",
  stateCode: "PA",
  webMapUrl:
    "https://www.arcgis.com/sharing/rest/content/items/23d35d606b8c426b9350ea3915210f9b/data?f=json",
  listUrl: "https://www.archphila.org/find-a-parish/",
  termsUrl: "https://archphila.org/robots.txt",
  box: { minLat: 39.7, maxLat: 40.7, minLon: -75.8, maxLon: -74.7 },
} as const;

/** Web Mercator (EPSG:3857) to latitude and longitude. */
export function fromWebMercator(x: number, y: number): { lat: number; lon: number } {
  const lon = (x / 6378137) * (180 / Math.PI);
  const lat = (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) * (180 / Math.PI);
  return { lat, lon };
}

export interface ChurchLink {
  url: string;
  lat: number | null;
  lon: number | null;
}

/** The church pages and points the web map's "Church Location" layers give. */
export function archphilaChurchLinks(webMap: unknown): ChurchLink[] {
  const out = new Map<string, ChurchLink>();
  const layers = ((webMap as { operationalLayers?: unknown[] })?.operationalLayers ?? []) as Array<{
    title?: string;
    featureCollection?: { layers?: Array<{ featureSet?: { features?: unknown[] } }> };
  }>;
  for (const layer of layers) {
    if (!/^Church Location/i.test(layer.title ?? "")) continue;
    for (const fc of layer.featureCollection?.layers ?? []) {
      for (const f of (fc.featureSet?.features ?? []) as Array<{
        attributes?: Record<string, unknown>;
        geometry?: { x?: number; y?: number };
      }>) {
        const web = String(f.attributes?.web ?? "").trim();
        if (!/^https?:\/\/(?:www\.)?archphila\.org\/parish\/[a-z0-9-]+\/?$/i.test(web)) continue;
        const url = web.replace(/^http:/, "https:").replace(/\/?$/, "/");
        const g = f.geometry;
        const point =
          typeof g?.x === "number" && typeof g?.y === "number" ? fromWebMercator(g.x, g.y) : null;
        out.set(url, { url, lat: point?.lat ?? null, lon: point?.lon ?? null });
      }
    }
  }
  return [...out.values()].sort((a, b) => a.url.localeCompare(b.url));
}

function plain(fragment: string): string {
  return decodeHtmlEntities(fragment.replace(/<[^>]+>/g, " "));
}

function labelled(html: string, label: string): string | null {
  const m = new RegExp(`<b>${label}:</b></span>\\s*<span>([\\s\\S]*?)</span>\\s*</div>`, "i").exec(
    html,
  );
  return m ? m[1]! : null;
}

export function parseArchphilaParish(html: string, link: ChurchLink): OfficialParishRecord | null {
  const name = plain(
    /<div class="entry-content parish-content">\s*<h2>([\s\S]*?)<\/h2>/.exec(html)?.[1] ?? "",
  );
  const line = plain(/<span id="parishaddress">([\s\S]*?)<\/span>/.exec(html)?.[1] ?? "");
  // "208 N Narberth Ave., Narberth, PA 19072" or just "401 Brookline Blvd., Havertown": the
  // church's own line. A ZIP only on the rectory's line is not taken for the church.
  // "215 East County Line Road Warminster, PA 18974" runs street and town together: the
  // street is given whole with no town (city ""), and the verification script splits the
  // town off with our row's town (splitStreetFromTown) or leaves the row out.
  const joined = /^([^,]+?),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?\s*$/.exec(line);
  const m = joined
    ? [line, joined[1]!, "", joined[2]!, joined[3]!]
    : /^(.+?),\s*([^,]+?)(?:,\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?)?\s*$/.exec(line);
  if (!name || !m) return null;
  const phoneRaw = labelled(html, "Rectory Phone");
  const emailRaw = labelled(html, "Rectory Email") ?? "";
  const cf = /data-cfemail="([0-9a-f]+)"/i.exec(emailRaw)?.[1];
  const site = /href="(https?:\/\/[^"]+)"/i.exec(labelled(html, "Web Site") ?? "")?.[1] ?? null;
  return {
    officialId: `${ARCHPHILA_SOURCE.key}:${/\/parish\/([a-z0-9-]+)\//i.exec(link.url)?.[1] ?? name}`,
    sourceUrl: link.url,
    name,
    street: m[1]!.trim(),
    city: m[2]!.trim(),
    stateCode: m[3] ?? ARCHPHILA_SOURCE.stateCode,
    postalCode: m[4] ?? "", // none stated for the church: the postal code stays unconfirmed
    phone: phoneRaw ? plain(phoneRaw) || null : null,
    email: cf ? decodeCfEmail(cf) : null,
    website: site,
    diocese: EASTERN_CHURCH_NAME.test(name) ? null : ARCHPHILA_SOURCE.jurisdiction,
    latitude: link.lat,
    longitude: link.lon,
  };
}
