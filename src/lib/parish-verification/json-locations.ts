/**
 * Finders that embed their parishes as a JSON array in the page (`let locations = [...]`, the
 * Diocese of Cleveland's /find-a-parish/): each entry has type, open, title ("Assumption in
 * Broadview Heights"), address, city, state, zip, lat, lng, phone, site and a contact email.
 */
import { EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";
import { NOT_A_PARISH_NAME } from "./wpsl";

export interface JsonLocationsSource {
  key: string;
  jurisdiction: string;
  stateCode: string;
  listUrl: string;
  termsUrl: string;
  /** The variable the page assigns the array to. */
  variable: string;
  box: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

export const JSON_LOCATIONS_SOURCES: Record<string, JsonLocationsSource> = {
  "us-diocese-cleveland": {
    key: "us-diocese-cleveland",
    jurisdiction: "Diocese of Cleveland",
    stateCode: "OH",
    listUrl: "https://www.dioceseofcleveland.org/find-a-parish/",
    termsUrl: "https://www.dioceseofcleveland.org/robots.txt",
    variable: "locations",
    box: { minLat: 40.6, maxLat: 41.9, minLon: -82.6, maxLon: -80.9 },
  },
};

/** The JSON array a page assigns to `variable`, or [] when absent or unreadable. */
export function embeddedArray(html: string, variable: string): unknown[] {
  const m = new RegExp(`\\b(?:let|var|const)\\s+${variable}\\s*=\\s*\\[`).exec(html);
  if (!m) return [];
  const start = m.index + m[0].length - 1;
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i]!;
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) {
      try {
        const parsed = JSON.parse(html.slice(start, i + 1)) as unknown;
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
  }
  return [];
}

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null;
}

export function parseJsonLocations(
  html: string,
  source: JsonLocationsSource,
): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  for (const raw of embeddedArray(html, source.variable)) {
    const e = raw as Record<string, unknown>;
    if (text(e.type) && text(e.type)!.toLowerCase() !== "parish") continue;
    if (e.open !== undefined && String(e.open) !== "1") continue;
    const city = text(e.city);
    const title = text(e.title);
    if (!title || !city) continue;
    // "Assumption in Broadview Heights": the name, then its town.
    const name = title.replace(/\s+in\s+[^,]+$/i, "").trim();
    const street = [text(e.address), text(e.address2)].filter(Boolean).join(", ");
    const zip = /^\d{5}/.exec(text(e.zip) ?? "")?.[0];
    if (!name || !street || !zip || NOT_A_PARISH_NAME.test(name)) continue;
    const site = text(e.site);
    const email = text(e.contact_email2) ?? text(e.contact_email);
    const lat = Number(e.lat);
    const lon = Number(e.lng);
    out.push({
      officialId: `${source.key}:${String(e.id)}`,
      sourceUrl: source.listUrl,
      name,
      street,
      city,
      stateCode: text(e.state) ?? source.stateCode,
      postalCode: zip,
      phone: text(e.phone),
      email: email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email.toLowerCase() : null,
      website: site && /^https?:\/\//i.test(site) ? site : null,
      diocese: EASTERN_CHURCH_NAME.test(title) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}
