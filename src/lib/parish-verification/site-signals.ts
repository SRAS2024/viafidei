/**
 * The signals besides the address that say a website is the parish's own (owner,
 * 2026-12-05: "multiple ways to check if the website is correct"). Pure functions over one
 * page, run once while the page is read so its HTML can be dropped at once:
 *
 *   - phone: the parish's phone number on the page (digits compared, any punctuation);
 *   - name in the title or headings (<title>, h1–h3, og:site_name / og:title);
 *   - diocese: the diocese on file named on the page (its distinctive words beside a word
 *     for diocese in the directory's languages);
 *   - map: a map link or embed, JSON-LD geo or geo meta tag within 1 km of the parish;
 *   - email: an address on the page at the site's own domain.
 *
 * And the signs against: a parked or for-sale domain, a site builder's placeholder or a
 * server's default page.
 */
import { metresBetween } from "./match";
import { foldWords, pageNamesParishLoosely } from "./site-address";
import { decodeHtmlEntities } from "./text";

/**
 * The title, headings and site name of a page, as text. A bounded scan: each opening tag
 * looks at most 2,000 characters ahead for its end, at most 2,000 tags are tried, and only
 * the first 50 headings count.
 */
export function headingsText(html: string): string {
  const parts: string[] = [];
  const open = /<(title|h1|h2|h3)\b/gi;
  let attempts = 0;
  for (let m = open.exec(html); m && parts.length < 50 && attempts < 2000; m = open.exec(html)) {
    attempts++;
    const tag = m[1]!.toLowerCase();
    const window = html.slice(m.index, m.index + 2000);
    const gt = window.indexOf(">");
    if (gt < 0) continue;
    const close = window.toLowerCase().indexOf(`</${tag}`, gt);
    if (close < 0) continue;
    parts.push(window.slice(gt + 1, close).replace(/<[^>]{0,500}>/g, " "));
    open.lastIndex = m.index + close;
  }
  const meta =
    /<meta\b[^>]{0,500}property=["']og:(?:site_name|title)["'][^>]{0,500}content=["']([^"']{0,300})["']/gi;
  for (let m = meta.exec(html), n = 0; m && n < 10; m = meta.exec(html), n++) parts.push(m[1]!);
  return decodeHtmlEntities(parts.join(" , "));
}

/** True when the page's title or headings name the parish. */
export function nameInHeadings(html: string, name: string): boolean {
  return pageNamesParishLoosely(headingsText(html), name);
}

/**
 * The digits of a phone number worth comparing: the last nine (enough to tell numbers apart
 * whatever country prefix or trunk zero a site writes), or null for fewer than seven.
 */
export function phoneKey(phone: unknown): string | null {
  if (typeof phone !== "string") return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.slice(-9);
}

/** True when the page shows the parish's phone number. */
export function phoneOnPage(text: string, phone: unknown): boolean {
  const key = phoneKey(phone);
  if (!key) return false;
  for (const m of text.matchAll(/\+?\(?\d[\d\s().\/–-]{5,22}\d/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= key.length && digits.endsWith(key)) return true;
    // A number written with an extension or two numbers run together: look inside.
    if (digits.length > key.length && digits.includes(key)) return true;
  }
  return false;
}

const DIOCESE_WORDS = new Set([
  "diocese",
  "archdiocese",
  "eparchy",
  "archeparchy",
  "ordinariate",
  "dioecese",
  "diozese",
  "erzdiozese",
  "bistum",
  "erzbistum",
  "diecezja",
  "archidiecezja",
  "diocesi",
  "arcidiocesi",
  "diocese",
  "archidiocese",
  "diocesis",
  "arquidiocesis",
  "diocese",
  "arquidiocese",
  "dieceza",
  "arcidieceze",
  "dieceze",
  "biskupstvi",
  "egyhazmegye",
  "bisdom",
  "aartsbisdom",
  "metropolia",
  "eparchia",
]);
const DIOCESE_FILLER = new Set([
  ...DIOCESE_WORDS,
  "of",
  "the",
  "de",
  "di",
  "do",
  "da",
  "del",
  "von",
  "roman",
  "catholic",
  "saint",
  "st",
]);

/** True when the page names the diocese on file ("Diocese of Orlando" → orlando + diocese). */
export function dioceseOnPage(text: string, diocese: unknown): boolean {
  if (typeof diocese !== "string" || !diocese.trim()) return false;
  const own = foldWords(diocese).filter((w) => w.length >= 3 && !DIOCESE_FILLER.has(w));
  if (own.length === 0) return false;
  const words = foldWords(text);
  const page = new Set(words);
  if (!own.every((w) => page.has(w))) return false;
  return words.some((w) => DIOCESE_WORDS.has(w));
}

/** Coordinates a page gives: map links and embeds, JSON-LD geo, geo meta tags. */
export function coordinatesOnPage(html: string): Array<{ latitude: number; longitude: number }> {
  const out: Array<{ latitude: number; longitude: number }> = [];
  const push = (a: string, b: string) => {
    const latitude = Number(a);
    const longitude = Number(b);
    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180 &&
      !(latitude === 0 && longitude === 0)
    ) {
      out.push({ latitude, longitude });
    }
  };
  const num = String.raw`(-?\d{1,3}\.\d{3,12})`;
  const patterns = [
    new RegExp(String.raw`@${num},${num}`, "g"), // google.com/maps/@lat,lng
    new RegExp(String.raw`!3d${num}!4d${num}`, "g"), // Google embed pb=…!3dlat!4dlng
    new RegExp(
      String.raw`[?&;](?:amp;)?(?:q|ll|query|center|daddr|destination)=${num}(?:,|%2C)\s?${num}`,
      "gi",
    ),
    new RegExp(String.raw`mlat=${num}(?:&|&amp;)mlon=${num}`, "g"), // openstreetmap.org
    new RegExp(String.raw`"latitude"\s*:\s*"?${num}"?\s*,\s*"longitude"\s*:\s*"?${num}`, "g"), // JSON-LD
    new RegExp(
      String.raw`name=["'](?:geo\.position|ICBM)["'][^>]{0,300}content=["']${num}[;,]\s?${num}`,
      "gi",
    ),
  ];
  for (const re of patterns) for (const m of html.matchAll(re)) push(m[1]!, m[2]!);
  // Google's embed writes longitude first (!2d lng !3d lat).
  for (const m of html.matchAll(new RegExp(String.raw`!2d${num}!3d${num}`, "g")))
    push(m[2]!, m[1]!);
  return out.slice(0, 50);
}

/** The nearest map point on the page to the parish, in metres, or null. */
export function nearestMapPoint(
  html: string,
  latitude: unknown,
  longitude: unknown,
): number | null {
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  let best: number | null = null;
  for (const p of coordinatesOnPage(html)) {
    const d = metresBetween(
      { lat: latitude, lon: longitude },
      { lat: p.latitude, lon: p.longitude },
    );
    if (best === null || d < best) best = d;
  }
  return best;
}

/**
 * How near a map point must be to count as the parish's own pin: 200 m (1 km covers
 * several parishes in any old town; a neighbour 377 m away matched in Kraków's review).
 */
export const MAP_RADIUS_M = 200;

function registrable(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

/**
 * Hosting platforms and webmail: an address there says nothing about a site that platform
 * hosts (support@someplatform.com in the footer of stmary.someplatform.com).
 */
const PLATFORM_DOMAINS = new Set([
  "wixsite.com",
  "wix.com",
  "squarespace.com",
  "weebly.com",
  "wordpress.com",
  "blogspot.com",
  "google.com",
  "sites.google.com",
  "ecatholic.com",
  "parishesonline.com",
  "diocesan.com",
  "jimdo.com",
  "jimdosite.com",
  "webnode.com",
  "strikingly.com",
  "godaddysites.com",
  "square.site",
  "site123.com",
  "yolasite.com",
  "webflow.io",
  "github.io",
  "netlify.app",
  "gmail.com",
  "outlook.com",
  "hotmail.com",
  "yahoo.com",
  "icloud.com",
  "aol.com",
  "wp.pl",
  "onet.pl",
  "o2.pl",
  "interia.pl",
  "gmx.de",
  "web.de",
  "t-online.de",
  "libero.it",
]);

/**
 * True when the page shows an email address at the site's own domain: the same host, a
 * mail subdomain of it, or its parent domain when that is not a hosting platform. Linear:
 * each "@" is looked at with a bounded local part and domain around it.
 */
export function emailAtSiteDomain(html: string, siteUrl: string): boolean {
  let host: string;
  try {
    host = registrable(new URL(siteUrl).hostname);
  } catch {
    return false;
  }
  let checked = 0;
  for (let at = html.indexOf("@"); at >= 0 && checked < 500; at = html.indexOf("@", at + 1)) {
    checked++;
    const left = /[A-Za-z0-9._%+-]{1,64}$/.exec(html.slice(Math.max(0, at - 64), at));
    if (!left) continue;
    const right = /^([A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24})/.exec(html.slice(at + 1, at + 280));
    if (!right) continue;
    const domain = registrable(right[1]!);
    if (domain === host || domain.endsWith(`.${host}`)) return true;
    if (host.endsWith(`.${domain}`) && !PLATFORM_DOMAINS.has(domain)) return true;
  }
  return false;
}

const PARKED =
  /\b(?:this domain (?:name )?(?:is|may be) for sale|buy this domain|domain (?:is )?for sale|the domain [\w.-]+ is for sale|parked (?:free|domain|by)|domain parking|hugedomains|sedoparking|dan\.com\/buy|afternic|bodis\.com|this domain has expired|renew (?:this|your) domain)\b/i;
const PLACEHOLDER =
  /\b(?:welcome to nginx|apache2? (?:ubuntu |debian )?default page|it works!|default web site page|just another wordpress site|hello world!|site not found|there isn'?t a github pages site here|this site can'?t be reached|account suspended|website (?:is )?(?:coming soon|under construction)|under construction|coming soon|index of \/)\b/i;

/** Words of the spam that fills taken-over expired domains (gambling, pills, escorts). */
const HIJACKED =
  /\b(?:slot gacor|slot online|slot resmi|slot terpercaya|situs slot|situs judi|situs resmi|judi online|judi bola|togel|toto (?:macau|sgp|hk)|dewi\d{1,3}|gacor|maxwin|scatter hitam|mahjong ways|pragmatic play|sabung ayam|casino online|online casino|sportsbook|bandar (?:bola|togel|judi)|poker online|escort service|viagra|cialis|essay writing service|replica watches|payday loans?|bitcoin casino|buy sarms|sarms for sale|peptides for sale|anabolic steroids)\b/i;

/**
 * Why a page is not a working site, or null: a domain taken over by spam (at any length),
 * a parked or for-sale domain, or a builder's placeholder or a server's default page (only
 * on a short page: a parish site may well say "coming soon" about an event).
 */
export function deadSiteReason(text: string): "hijacked" | "parked" | "placeholder" | null {
  if (HIJACKED.test(text)) return "hijacked";
  if (PARKED.test(text)) return "parked";
  if (text.replace(/\s+/g, " ").length < 1500 && PLACEHOLDER.test(text)) return "placeholder";
  return null;
}

const CHALLENGE =
  /checking (?:that you(?:'|’)re not a robot|your browser)|confirm you(?:'|’)re not a robot|verify(?:ing)? you are (?:human|a human)|just a moment\.\.\.|attention required! \| cloudflare|ddos[- ]?protection|cf-browser-verification|challenge-platform|captcha-delivery|are you a robot|access denied.{0,40}bot|antyddos/i;

/**
 * True when a page is a bot check (an anti-DDoS or CAPTCHA wall) instead of the site: the
 * site does not want automated readers just now. Never attempted; the parish is tried again
 * later and the site is left alone for the rest of the run.
 */
export function botChallenge(html: string): boolean {
  return CHALLENGE.test(html.slice(0, 20_000));
}

const MERGED =
  /merged with|has merged|now part of|has closed|was closed|closed in \d{4}|no longer (?:a parish|active|open|holds? mass)|zosta[lł]a zlikwidowana|zusammengelegt|aufgel[oö]st|fusionn[ée]e|soppressa|accorpata|fusionada|suprimida/i;

/**
 * True when a page says a parish has merged or closed near the parish's own name (within
 * about 200 characters): its site may now speak for another parish.
 */
export function mergedOrClosed(text: string, distinctive: readonly string[]): boolean {
  if (distinctive.length === 0) return false;
  const re = new RegExp(MERGED.source, "gi");
  let n = 0;
  for (let m = re.exec(text); m && n < 20; m = re.exec(text), n++) {
    const around = foldWords(text.slice(Math.max(0, m.index - 200), m.index + 200));
    if (distinctive.some((w) => around.includes(w))) return true;
  }
  return false;
}
