/**
 * Dioceses whose parish finder is the WP Store Locator plugin (its JSON feed
 * /wp-admin/admin-ajax.php?action=store_search answers the nearest N parishes to a
 * point, with address, city, state, zip, phone, email, url and coordinates). The feed
 * caps each answer, so a source is read as a grid of searches across its area and the
 * answers are merged by the plugin's own id.
 */
import { EASTERN_CHURCH_NAME } from "./dosafl";
import type { OfficialParishRecord } from "./match";

export interface WpslSource {
  key: string;
  jurisdiction: string;
  stateCode: string;
  /** The site's origin, e.g. https://www.archbalt.org */
  origin: string;
  listUrl: string;
  termsUrl: string;
  box: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  /** Grid spacing in degrees. */
  step: number;
}

export const WPSL_SOURCES: Record<string, WpslSource> = {
  "us-archdiocese-baltimore": {
    key: "us-archdiocese-baltimore",
    jurisdiction: "Archdiocese of Baltimore",
    stateCode: "MD",
    origin: "https://www.archbalt.org",
    listUrl: "https://www.archbalt.org/find-a-parish/",
    termsUrl: "https://www.archbalt.org/robots.txt",
    box: { minLat: 38.8, maxLat: 39.8, minLon: -79.5, maxLon: -75.9 },
    step: 0.25,
  },
  "us-diocese-buffalo": {
    key: "us-diocese-buffalo",
    jurisdiction: "Diocese of Buffalo",
    stateCode: "NY",
    origin: "https://www.buffalodiocese.org",
    listUrl: "https://www.buffalodiocese.org/find-a-parish/",
    termsUrl: "https://www.buffalodiocese.org/robots.txt",
    box: { minLat: 41.9, maxLat: 43.4, minLon: -79.8, maxLon: -77.9 },
    step: 0.25,
  },
};

/** The searches that cover a source's area. */
export function wpslSearchUrls(source: WpslSource): string[] {
  const urls: string[] = [];
  for (let lat = source.box.minLat; lat <= source.box.maxLat + 1e-9; lat += source.step) {
    for (let lon = source.box.minLon; lon <= source.box.maxLon + 1e-9; lon += source.step) {
      urls.push(
        `${source.origin}/wp-admin/admin-ajax.php?action=store_search&lat=${lat.toFixed(3)}` +
          `&lng=${lon.toFixed(3)}&max_results=100&search_radius=25`,
      );
    }
  }
  return urls;
}

const STATES: Record<string, string> = { maryland: "MD", "new york": "NY", delaware: "DE" };

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value
    .replace(/&#0?39;|&#8217;/g, "'")
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "–")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return v || null;
}

/** Entries of a finder that are not parishes or their churches. */
export const NOT_A_PARISH_NAME =
  /\b(?:school|academy|college|university|high school|elementary|preparatory|center|centre|office|ministry|cemetery|retreat|hospital)\b/i;

/**
 * The church an entry names. "Christ Our Hope [2008] – St. Matthias Worship Site" is the St.
 * Matthias church of Christ Our Hope parish (the directory lists churches); "St. Vincent de
 * Paul (merged with St. Leo)" and "St. Anthony Of Padua [1891]" carry notes, not names.
 */
export function wpslChurchName(full: string): string {
  const site = /^.+?\s*–\s*(.+?)\s+Worship Site$/i.exec(full);
  const name = site ? site[1]! : full;
  return name
    .replace(/\s*(?:\([^)]*\)|\[[^\]]*\])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** One feed answer's parishes as official records (a parenthetical note is not the name). */
export function parseWpslStores(stores: unknown, source: WpslSource): OfficialParishRecord[] {
  if (!Array.isArray(stores)) return [];
  const out: OfficialParishRecord[] = [];
  for (const s of stores as Array<Record<string, unknown>>) {
    const full = clean(s.store);
    const name = full ? wpslChurchName(full) : null;
    const street = clean(s.address);
    const city = clean(s.city);
    const zip = /^\d{5}/.exec(clean(s.zip) ?? "")?.[0] ?? null;
    if (!name || !street || !city || !zip) continue;
    if (NOT_A_PARISH_NAME.test(name)) continue;
    const state = clean(s.state) ?? "";
    const email = clean(s.email);
    const url = clean(s.url);
    const lat = Number(s.lat);
    const lon = Number(s.lng);
    out.push({
      officialId: `${source.key}:${String(s.id)}`,
      sourceUrl: source.listUrl,
      name,
      // A post-office box in either line is the mailing address, not the church's.
      street: [street, clean(s.address2)]
        .filter((part): part is string => Boolean(part) && !/\bP\.?\s?O\.?\s*Box\b/i.test(part!))
        .join(", "),
      city,
      stateCode: /^[A-Z]{2}$/.test(state)
        ? state
        : (STATES[state.toLowerCase()] ?? source.stateCode),
      postalCode: zip,
      phone: clean(s.phone),
      email: email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email.toLowerCase() : null,
      website: url && /^https?:\/\//i.test(url) ? url : null,
      diocese: EASTERN_CHURCH_NAME.test(name) ? null : source.jurisdiction,
      latitude: Number.isFinite(lat) && lat !== 0 ? lat : null,
      longitude: Number.isFinite(lon) && lon !== 0 ? lon : null,
    });
  }
  return out;
}
