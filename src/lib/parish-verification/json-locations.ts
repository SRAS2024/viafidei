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

/**
 * WP Google Map Gold / WP Maps Pro (a common maps plugin) embeds its markers as
 * `"places":[{id, title, address, location:{lat, lng, city, state, postal_code,
 * extra_fields:{website, email, phone}}}]`.
 */
export interface WpgmpSource extends Omit<JsonLocationsSource, "variable"> {
  format: "wpgmp";
}

export const WPGMP_SOURCES: Record<string, WpgmpSource> = {
  "us-diocese-tyler": {
    key: "us-diocese-tyler",
    format: "wpgmp",
    jurisdiction: "Diocese of Tyler",
    stateCode: "TX",
    listUrl: "https://www.dioceseoftyler.org/parishes/",
    termsUrl: "https://www.dioceseoftyler.org/robots.txt",
    box: { minLat: 30.3, maxLat: 33.9, minLon: -96.6, maxLon: -93.5 },
  },
};

/** The array after `"places":` in a page, or []. */
export function wpgmpPlaces(html: string): unknown[] {
  const at = html.indexOf('"places":[');
  return at < 0
    ? []
    : embeddedArray(`let places = ${html.slice(at + '"places":'.length)}`, "places");
}

export function parseWpgmpPlaces(html: string, source: WpgmpSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  for (const raw of wpgmpPlaces(html)) {
    const e = raw as Record<string, unknown>;
    const loc = (e.location ?? {}) as Record<string, unknown>;
    const extra = (loc.extra_fields ?? {}) as Record<string, unknown>;
    const name = text(e.title);
    const street = text(e.address);
    const city = text(loc.city);
    const zip = /^\d{5}/.exec(text(loc.postal_code) ?? "")?.[0];
    if (!name || !street || !city || !zip || NOT_A_PARISH_NAME.test(name)) continue;
    if (!/^\d/.test(street)) continue; // a street line names one building only with a number
    const site = text(extra.website);
    const email = text(extra.email);
    const lat = Number(loc.lat);
    const lon = Number(loc.lng);
    out.push({
      officialId: `${source.key}:${String(e.id)}`,
      sourceUrl: source.listUrl,
      name,
      street,
      city,
      stateCode: text(loc.state) ?? source.stateCode,
      postalCode: zip,
      phone: text(extra.phone),
      email: email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email.toLowerCase() : null,
      website: site && /^https?:\/\//i.test(site) ? site : null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/**
 * Parish-school locators that assign `pslPlacesObject.parishes = [{name, address, city, lat,
 * lng, id, type}]`, the address one line "25741 W. 13th St. N., Garden Plain, Kansas 67050"
 * (the Diocese of Wichita). They give no telephone or website.
 */
export interface PslSource extends Omit<JsonLocationsSource, "variable"> {
  format: "psl";
  stateName: string;
}

export const PSL_SOURCES: Record<string, PslSource> = {
  "us-diocese-wichita": {
    key: "us-diocese-wichita",
    format: "psl",
    jurisdiction: "Diocese of Wichita",
    stateCode: "KS",
    stateName: "Kansas",
    listUrl: "https://www.cdowk.org/find-a-parish/",
    termsUrl: "https://www.cdowk.org/robots.txt",
    box: { minLat: 36.9, maxLat: 38.9, minLon: -98.6, maxLon: -94.6 },
  },
};

export function parsePslParishes(html: string, source: PslSource): OfficialParishRecord[] {
  const at = html.indexOf("pslPlacesObject.parishes = [");
  if (at < 0) return [];
  const list = embeddedArray(
    `let parishes = ${html.slice(at + "pslPlacesObject.parishes = ".length)}`,
    "parishes",
  );
  const out: OfficialParishRecord[] = [];
  for (const raw of list) {
    const e = raw as Record<string, unknown>;
    if (text(e.type) && text(e.type) !== "parish") continue;
    const full = text(e.name);
    const line = text(e.address);
    const city = text(e.city);
    if (!full || !line || !city) continue;
    // "St. Mary - Aleppo": the parish, then where it is.
    const name = full.replace(/\s+-\s+[^-]+$/, "").trim();
    const m = new RegExp(`^(\\d[^,]*),\\s*(.+?),\\s*${source.stateName}\\s+(\\d{5})`).exec(line);
    if (!m || NOT_A_PARISH_NAME.test(name)) continue;
    const lat = Number(e.lat);
    const lon = Number(e.lng);
    out.push({
      officialId: `${source.key}:${String(e.id)}`,
      sourceUrl: source.listUrl,
      name,
      street: m[1]!.trim(),
      city: m[2]!.trim(),
      stateCode: source.stateCode,
      postalCode: m[3]!,
      phone: null,
      email: null,
      website: null,
      diocese: EASTERN_CHURCH_NAME.test(full) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/**
 * GEO my WP maps (`"locations":[{ID, title, lat, lng, info_window_content}]`): the info
 * window's text holds the address ("504 E Benton St, Windsor, MO 65360, USA"); the title may
 * add a note ("St. Bartholomew (Mission of Holy Rosary, Clinton)"). No telephone or website.
 */
export interface GmwSource extends Omit<JsonLocationsSource, "variable"> {
  format: "gmw";
}

export const GMW_SOURCES: Record<string, GmwSource> = {
  "us-diocese-kansas-city-st-joseph": {
    key: "us-diocese-kansas-city-st-joseph",
    format: "gmw",
    jurisdiction: "Diocese of Kansas City–St. Joseph",
    stateCode: "MO",
    listUrl: "https://www.kcsjcatholic.org/parishes/",
    termsUrl: "https://www.kcsjcatholic.org/robots.txt",
    box: { minLat: 38.0, maxLat: 40.7, minLon: -95.8, maxLon: -92.8 },
  },
};

export function parseGmwLocations(html: string, source: GmwSource): OfficialParishRecord[] {
  const at = html.indexOf('"locations":[');
  if (at < 0) return [];
  const list = embeddedArray(`let l = ${html.slice(at + '"locations":'.length)}`, "l");
  const out: OfficialParishRecord[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const e = raw as Record<string, unknown>;
    const full = text(e.title);
    const window = text(String(e.info_window_content ?? "").replace(/<[^>]+>/g, " "));
    if (!full || !window) continue;
    const name = full.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const m = /(\d[^,]*?),\s*([^,]+?),\s*([A-Z]{2})\s+(\d{5})/.exec(window);
    if (!m || !name || NOT_A_PARISH_NAME.test(name)) continue;
    const id = String(e.ID ?? e.object_id ?? name);
    if (seen.has(id)) continue;
    seen.add(id);
    const lat = Number(e.lat);
    const lon = Number(e.lng);
    out.push({
      officialId: `${source.key}:${id}`,
      sourceUrl: source.listUrl,
      name,
      street: m[1]!.trim(),
      city: m[2]!.trim(),
      stateCode: m[3]!,
      postalCode: m[4]!,
      phone: null,
      email: null,
      website: null,
      diocese: EASTERN_CHURCH_NAME.test(full) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}

/**
 * Drupal Leaflet maps (`"features":[{lat, lon, entity_id, popup:{value: HTML}}]`): the popup
 * holds the church's name (field-name), its address (`<p class="address">street<br>City, ST
 * ZIP<br></p>`), website and telephone fields (the Dioceses of Gaylord and Gary).
 */
export interface LeafletSource extends Omit<JsonLocationsSource, "variable"> {
  format: "leaflet";
}

export const LEAFLET_SOURCES: Record<string, LeafletSource> = {
  "us-diocese-gaylord": {
    key: "us-diocese-gaylord",
    format: "leaflet",
    jurisdiction: "Diocese of Gaylord",
    stateCode: "MI",
    listUrl: "https://www.dioceseofgaylord.org/find-a-parish/",
    termsUrl: "https://www.dioceseofgaylord.org/robots.txt",
    box: { minLat: 43.8, maxLat: 45.9, minLon: -86.5, maxLon: -82.9 },
  },
  "us-diocese-gary": {
    key: "us-diocese-gary",
    format: "leaflet",
    jurisdiction: "Diocese of Gary",
    stateCode: "IN",
    listUrl: "https://www.dcgary.org/find-a-church/",
    termsUrl: "https://www.dcgary.org/robots.txt",
    box: { minLat: 40.9, maxLat: 41.8, minLon: -87.6, maxLon: -86.4 },
  },
};

function strip(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseLeafletFeatures(html: string, source: LeafletSource): OfficialParishRecord[] {
  const out: OfficialParishRecord[] = [];
  const seen = new Set<string>();
  let from = 0;
  for (;;) {
    const at = html.indexOf('"features":[', from);
    if (at < 0) break;
    from = at + 12;
    const list = embeddedArray(`let f = ${html.slice(at + '"features":'.length)}`, "f");
    for (const raw of list) {
      const e = raw as Record<string, unknown>;
      const popup = String(((e.popup ?? {}) as Record<string, unknown>).value ?? "");
      if (!popup) continue;
      const nameHtml = /field--name-field-name[^>]*>([\s\S]*?)<\/div>/.exec(popup)?.[1] ?? "";
      const name = strip(nameHtml);
      const addr = /<p class="address"[^>]*>([\s\S]*?)<\/p>/.exec(popup)?.[1] ?? "";
      const lines = addr
        .split(/<br\s*\/?>/i)
        .map(strip)
        .filter(Boolean);
      const place = /^(.+?),\s*([A-Z]{2})\s+(\d{5})/.exec(lines[lines.length - 1] ?? "");
      const street = lines.length >= 2 ? lines.slice(0, -1).join(", ") : null;
      if (!name || !street || !place || !/^\d/.test(street) || NOT_A_PARISH_NAME.test(name))
        continue;
      const id = String(e.entity_id ?? name);
      if (seen.has(id)) continue;
      seen.add(id);
      const site = /field--name-field-website[\s\S]*?href="([^"]+)"/.exec(popup)?.[1] ?? null;
      const phone =
        strip(
          /field--name-field-phone[\s\S]*?field--item[^>]*>([\s\S]*?)<\/div>/.exec(popup)?.[1] ??
            "",
        ) || null;
      const lat = Number(e.lat);
      const lon = Number(e.lon);
      out.push({
        officialId: `${source.key}:${id}`,
        sourceUrl: source.listUrl,
        name,
        street,
        city: place[1]!,
        stateCode: place[2]!,
        postalCode: place[3]!,
        phone,
        email: null,
        website: site && /^https?:\/\//i.test(site) ? site : null,
        diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
        latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
        longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
      });
    }
  }
  return out;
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
