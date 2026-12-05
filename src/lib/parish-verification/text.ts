/**
 * Text helpers shared by the official-source adapters: HTML entities decoded (numeric and
 * the named ones directory pages use), and the sites that are not a parish's own website.
 */
import { foldToAsciiLatin, normalizedParishName } from "@/lib/admin-worker/parish-address";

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

/**
 * Directories and listings that are not the parish's own site. The deploy-time loader
 * (scripts/apply-parish-verifications.js) keeps the same list for second sources; a test
 * holds the two equal.
 */
export const AGGREGATORS: readonly string[] = [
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

const STREET_WORD_FORMS: Record<string, string> = {
  so: "s",
  no: "n",
  first: "1st",
  second: "2nd",
  third: "3rd",
  fourth: "4th",
  fifth: "5th",
  sixth: "6th",
  seventh: "7th",
  eighth: "8th",
  ninth: "9th",
  tenth: "10th",
  saint: "st",
  mount: "mt",
  fort: "ft",
  route: "",
  rte: "",
  hwy: "",
  highway: "",
  point: "pt",
};

/**
 * The street's core name, for comparing two lines: no house number, no street-type or
 * direction words, no quotes, state routes joined ("3901 M 65" = "3900 M-65 N";
 * "2188 West Nicholson Hill Road" = "2188 W Nicholson Hill").
 */
export function streetName(street: string): string {
  const words = street
    .toLowerCase()
    .replace(/["“”]/g, "")
    .replace(/['’]s\b/g, "s")
    .replace(/\bu\.?\s?s\.?(?=\s|-|\d)/g, "us")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^[a-z]?\s?\d+[a-z]?(?:\s\d+)?\s+/, "") // the house number
    .split(" ")
    .map((w) => STREET_WORD_FORMS[w] ?? STREET_WORDS[w] ?? w)
    // East/West and the street's type are kept (folded): "223 East Summit" is not
    // "223 West Summit". A line that omits its type still matches by prefix (mayReplaceStreet).
    .filter((w) => w);
  return words.join("");
}

/** True when a street line starts with a house number ("120 North D St"), not "2nd Street". */
export function hasHouseNumber(street: string | null): boolean {
  return (
    Boolean(street) &&
    /^[A-Z]?-?\d+[A-Z]?(?:-\d+)?\s/i.test(street!.trim()) &&
    !/^\d+(?:st|nd|rd|th)\b/i.test(street!.trim())
  );
}

const HOUSE_NUMBER_PREFIX = /^([A-Z]?-?\d+[A-Z]?(?:-\d+)?)\s+/i;

/** The house number a street line starts with, as written ("45-14 245th Street" → "45-14"). */
function leadingHouseNumber(street: string | null): string | null {
  if (!street || !hasHouseNumber(street)) return null;
  return HOUSE_NUMBER_PREFIX.exec(street.trim())?.[1] ?? null;
}

/**
 * True when an official street gives another house number on the numbered street we hold
 * ("35 New Road" → "33 New Rd."). Directories often give the rectory's, the office's or the
 * school's number on the church's street, so the deploy-time loader applies such a row only
 * with a second official or government source (`secondSource`) naming that number as the
 * church; the verification script flags the row ("number-changed") and never adds one.
 */
export function houseNumberChanged(ours: string | null, official: string | null): boolean {
  const a = leadingHouseNumber(ours)?.toLowerCase() ?? null;
  const b = leadingHouseNumber(official)?.toLowerCase() ?? null;
  return a !== null && b !== null && a !== b;
}

/**
 * The street line stored when an official street is confirmed: the official line, unless it
 * is a shortened form of the street we hold ("1114 Willow" for our "1114 Willow Street";
 * "4415 S. Flores" for our "South Flores Street"). Then our fuller street is kept, with the
 * official house number.
 */
export function storedStreetLine(ours: string | null, official: string): string {
  if (!ours || !ours.trim()) return official;
  const a = streetName(ours);
  const b = streetName(official);
  if (!a || !b || a === b || !a.startsWith(b)) return official;
  const number = leadingHouseNumber(official);
  if (!number) return official;
  const street = hasHouseNumber(ours) ? ours.trim().replace(HOUSE_NUMBER_PREFIX, "") : ours.trim();
  return `${number} ${street}`;
}

/**
 * Whether a page names the parish: every word of four letters or more of its name (folded,
 * stop words dropped: `normalizedParishName`) appears on the folded page as a word. One
 * shared word ("mary", "joseph") is not enough, nor a word inside another ("rosemary").
 */
export function pageNamesParish(page: string, parishName: string): boolean {
  const words = normalizedParishName(parishName)
    .split(" ")
    .filter((w) => w.length >= 4);
  if (words.length === 0) return false;
  const text = ` ${foldToAsciiLatin(page)} `;
  return words.every((w) => text.includes(` ${w} `));
}

/** True when a line names a building on a street: a house number, and not a post-office box. */
export function isStreetAddress(street: string): boolean {
  return (
    hasHouseNumber(street) &&
    !/\bP\.?\s?O\.?\s*Box\b|\bBox\s+\d/i.test(street) &&
    !/\s(?:&|and|at)\s/i.test(street) // an intersection names no building
  );
}

/**
 * Whether an official street may replace the one a row holds. It must name a building (a
 * house number, not a post-office box or a name), and a street WITH a house number that we
 * hold is replaced only by the same street (another number is a correction): when the
 * diocese gives a different street, it is not confirmed which is the church (directories
 * often list the parish office), so the address stays unconfirmed. A street we hold without
 * a number is a guess and may be replaced.
 */
export function mayReplaceStreet(ours: string | null, official: string): boolean {
  if (!isStreetAddress(official)) return false;
  if (!hasHouseNumber(ours)) {
    // A street we hold without a number is a guess; the official street may replace it only
    // when it is the same street (one source naming a different street is not enough).
    if (!ours || !ours.trim()) return true;
    const a = streetName(ours);
    const b = streetName(official);
    return !a || a === b || a.startsWith(b) || b.startsWith(a);
  }
  // A line whose every word is a type or direction ("West Street Road") folds to nothing:
  // compare such lines whole, without the house number.
  const whole = (line: string) => streetKey(line).replace(/^[a-z]?-?\d+[a-z]?(?:-\d+)?\s+/, "");
  const a = streetName(ours!) || whole(ours!);
  const b = streetName(official) || whole(official);
  // The same street, or one line a truncation of the other ("20141 de" / "Detroit Rd.").
  return a === b || (Math.min(a.length, b.length) >= 2 && (a.startsWith(b) || b.startsWith(a)));
}
