/**
 * Text helpers shared by the official-source adapters: HTML entities decoded (numeric and
 * the named ones directory pages use), and the sites that are not a parish's own website.
 */

const NAMED: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  middot: "·",
  bull: "•",
  copy: "©",
  reg: "®",
  deg: "°",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  iacute: "í",
  oacute: "ó",
  ograve: "ò",
  uacute: "ú",
  ntilde: "ñ",
  ccedil: "ç",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  szlig: "ß",
};

/** Every HTML entity decoded (repeatedly, for "&amp;ndash;"), whitespace collapsed. */
export function decodeHtmlEntities(text: string): string {
  let out = text;
  for (let i = 0; i < 3; i++) {
    const next = out
      .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
      .replace(/&([a-z]+);/gi, (m, name: string) => NAMED[name.toLowerCase()] ?? m);
    if (next === out) break;
    out = next;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** A telephone number with dashes and spaces as people write them ("(302) 652–0743" → "-"). */
export function cleanPhone(phone: string | null): string | null {
  if (!phone) return null;
  const v = decodeHtmlEntities(phone).replace(/[‐-―−]/g, "-");
  return /\d{3}\D*\d{4}/.test(v) ? v : null;
}

/** Directories and listings that are not the parish's own site. */
const AGGREGATORS = [
  "catholicmasses.org",
  "masstimes.org",
  "catholicmasstime.org",
  "discovermass.com",
  "gcatholic.org",
  "thecatholicdirectory.com",
  "catholicdirectory.org",
  "yelp.com",
  "google.com",
  "goo.gl",
  "mapquest.com",
  "yellowpages.com",
  "churchfinder.com",
  "faithstreet.com",
  "usccb.org",
];

/** True when a website is an aggregator's page, not the parish's own site. */
export function isAggregatorSite(url: string | null): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return AGGREGATORS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

const STREET_WORDS: Record<string, string> = {
  northwest: "nw",
  northeast: "ne",
  southwest: "sw",
  southeast: "se",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  avenue: "ave",
  street: "st",
  road: "rd",
  drive: "dr",
  boulevard: "blvd",
  lane: "ln",
  place: "pl",
  court: "ct",
  highway: "hwy",
  parkway: "pkwy",
};

/** A street line folded for comparison ("1315 36th Street Northwest" = "1315 36th St., NW"). */
export function streetKey(street: string): string {
  return street
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => STREET_WORDS[w] ?? w)
    .join(" ");
}

/** The street's name without its house number ("3165 Paulskirk Drive" → "paulskirk dr"). */
export function streetName(street: string): string {
  return streetKey(street).replace(/^[a-z]?-?\d+[a-z]?(?:-\d+)?\s+/, "");
}

/** True when a line names a building on a street: a house number, and not a post-office box. */
export function isStreetAddress(street: string): boolean {
  return /^[A-Z]?-?\d/i.test(street.trim()) && !/\bP\.?\s?O\.?\s*Box\b|\bBox\s+\d/i.test(street);
}

/**
 * Whether an official street may replace the one a row holds. It must name a building
 * (a house number, not a post-office box or a name). From a directory of parish OFFICES
 * (`officeDirectory`, e.g. the Archdiocese of Washington's, which lists rectories), a
 * NUMBERED street we hold is replaced only by the same street (another number is a
 * correction). Elsewhere the diocese's church address wins, as the owner asked.
 */
export function mayReplaceStreet(
  ours: string | null,
  official: string,
  opts: { officeDirectory?: boolean } = {},
): boolean {
  if (!isStreetAddress(official)) return false;
  if (!opts.officeDirectory || !ours || !/^[A-Z]?-?\d/i.test(ours.trim())) return true;
  return streetName(ours) === streetName(official);
}
