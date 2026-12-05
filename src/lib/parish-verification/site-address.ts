/**
 * Does a parish's own website show the parish's address? (owner, 2026-12-05: "always be
 * trying to match a website to each given parish by verification of address").
 *
 * Pure functions over page text, so every rule is unit-tested without a network:
 *
 *   - `streetOnFile` splits the address we hold into its house number and its street's
 *     words. Only a line with a house number can be matched (a street alone is shared by
 *     every building on it).
 *   - `findAddressOnPage` looks for that number next to that street on a page, written in
 *     either order ("59 Main Street", "Moniuszki 14", OpenStreetMap's "1 Ichostraße"),
 *     with street types, directions and particles ignored in every language the
 *     directory holds ("St."/"Street", "Str."/"Straße", "ul.", "rue", "Avda."), and the
 *     town or postal code within a short reach of it. A village address whose street IS
 *     the town ("Marcinki 28a" in Marcinki) needs the postal code.
 *   - `pageNamesParishLoosely` asks whether a page names the parish by a distinctive word
 *     (its patron or title: "Brigid", "Wojciecha"), not by "Saint" or "Church".
 *   - `isDirectoryPage` tells a diocese's list of parishes (many postal codes of the same
 *     shape) from a parish's own page.
 *
 * Folding: NFKD with marks stripped and ł/ß/æ… transliterated (`foldToAsciiLatin`), the
 * apostrophe dropped ("Mary's" = "Marys"), German and Dutch street suffixes split
 * ("Hauptstraße" = "Hauptstr." = "haupt"). Non-Latin scripts fold to their digits only, so
 * a Cyrillic or Greek address is never matched (it stays unconfirmed, never wrongly
 * confirmed).
 */
import { foldToAsciiLatin } from "@/lib/admin-worker/parish-address";

import { decodeHtmlEntities } from "./text";

/** Words that type, orient or join a street in the directory's languages: never compared. */
const STREET_FILLER = new Set([
  // English
  "st",
  "street",
  "rd",
  "road",
  "ave",
  "avenue",
  "av",
  "dr",
  "drive",
  "blvd",
  "boulevard",
  "ln",
  "lane",
  "pl",
  "place",
  "ct",
  "court",
  "sq",
  "square",
  "hwy",
  "highway",
  "pkwy",
  "parkway",
  "cir",
  "circle",
  "ter",
  "terrace",
  "trl",
  "trail",
  "way",
  "rte",
  "route",
  "hwy",
  "pike",
  "north",
  "south",
  "east",
  "west",
  "northeast",
  "northwest",
  "southeast",
  "southwest",
  "ne",
  "nw",
  "se",
  "sw",
  "of",
  "the",
  "and",
  "saint",
  "suite",
  "ste",
  "unit",
  // German, Dutch
  "str",
  "strasse",
  "straat",
  "weg",
  "gasse",
  "platz",
  "allee",
  "am",
  "an",
  "im",
  "in",
  "der",
  "die",
  "das",
  "dem",
  "den",
  "von",
  "zu",
  "zum",
  "zur",
  "van",
  "het",
  "laan",
  "plein",
  "sankt",
  // French
  "rue",
  "chemin",
  "ch",
  "bd",
  "allee",
  "impasse",
  "imp",
  "route",
  "quai",
  "cours",
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "et",
  // Italian, Spanish, Portuguese
  "via",
  "viale",
  "vle",
  "piazza",
  "pza",
  "piazzale",
  "corso",
  "largo",
  "vicolo",
  "contrada",
  "localita",
  "loc",
  "calle",
  "c",
  "avenida",
  "avda",
  "plaza",
  "pza",
  "paseo",
  "camino",
  "carrera",
  "cra",
  "cr",
  "rua",
  "r",
  "travessa",
  "tv",
  "praca",
  "alameda",
  "estrada",
  "rodovia",
  "di",
  "da",
  "dei",
  "della",
  "delle",
  "del",
  "do",
  "dos",
  "das",
  "y",
  "e",
  "san",
  "santa",
  "santo",
  "sao",
  // Polish, Slovak, Czech, Slovenian, Hungarian
  "ul",
  "ulica",
  "ulice",
  "al",
  "aleja",
  "aleje",
  "os",
  "osiedle",
  "plac",
  "rynek",
  "nam",
  "namestie",
  "namesti",
  "trieda",
  "cesta",
  "utca",
  "ut",
  "u",
  "ter",
  "sw",
  "sv",
  "i",
  "w",
  "z",
  "na",
]);

/** Administrative words a town is written with in the directory but rarely on a parish's page. */
const TOWN_FILLER = new Set([
  "gmina",
  "city",
  "town",
  "of",
  "village",
  "municipio",
  "comune",
  "gemeinde",
  "stadt",
  "markt",
  "obec",
  "mesto",
  "commune",
  "ville",
  "freguesia",
  "distrito",
  "the",
]);

/** Ordinal street names written in words ("First Street" = "1st St"). */
const ORDINAL_WORDS: Record<string, string> = {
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
};

/**
 * Text folded to comparable words: apostrophes dropped, marks stripped, German and Dutch
 * street suffixes split off ("hauptstrasse" → "haupt str"), ordinals in figures.
 */
export function foldWords(value: string | null | undefined): string[] {
  const folded = foldToAsciiLatin((value ?? "").replace(/['’`´]/g, ""));
  if (!folded) return [];
  const out: string[] = [];
  for (const word of folded.split(" ")) {
    const compound = /^([a-z]{3,}?)(strasse|straat|str)$/.exec(word);
    if (compound) {
      out.push(compound[1]!, "str");
      continue;
    }
    out.push(word === "strasse" || word === "straat" ? "str" : (ORDINAL_WORDS[word] ?? word));
  }
  return out;
}

/** A street word worth comparing: not a type, direction, particle or lone letter. */
function isStreetWord(word: string): boolean {
  return word.length > 1 && !STREET_FILLER.has(word) && !/^\d+$/.test(word);
}

export interface StreetOnFile {
  /** The house number as folded words ("28a" → ["28a"]; "45-14" → ["45", "14"]). */
  number: string[];
  /** The street's own words ("Stanisława Moniuszki" → ["stanislawa", "moniuszki"]). */
  street: string[];
}

const HOUSE_NUMBER = String.raw`\d{1,6}[a-z]?(?:\s?[-/]\s?\d{1,5}[a-z]?)?`;
const NUMBER_FIRST = new RegExp(String.raw`^\s*(${HOUSE_NUMBER})[,\s]+(.+?)\s*$`, "i");
const NUMBER_LAST = new RegExp(String.raw`^\s*(.+?)[,\s]+(${HOUSE_NUMBER})\s*$`, "i");

/**
 * The house number and street words of the address we hold, or null when it names no
 * building (no number, a post-office box, a number alone, an intersection).
 */
export function streetOnFile(address: string | null | undefined): StreetOnFile | null {
  const line = decodeHtmlEntities(address ?? "").trim();
  if (
    !line ||
    /\bP\.?\s?O\.?\s*Box\b|\bBox\s+\d|\bPostfach\b|\bApartado\b|\bskrytka\b/i.test(line)
  ) {
    return null;
  }
  if (/\s(?:&|and|at|y|und|et)\s/i.test(line)) return null; // an intersection names no building
  // "1st Street" starts with an ordinal, not a house number.
  const first = /^\d+(?:st|nd|rd|th)\b/i.test(line) ? null : NUMBER_FIRST.exec(line);
  const match = first ?? NUMBER_LAST.exec(line);
  if (!match) return null;
  const [numberText, streetText] = first ? [match[1]!, match[2]!] : [match[2]!, match[1]!];
  const number = foldWords(numberText);
  const street = foldWords(streetText).filter(isStreetWord);
  if (number.length === 0 || street.length === 0) return null;
  return { number, street };
}

/** The town's words, without the administrative words around it ("gmina Morawica" → morawica). */
export function townWords(city: string | null | undefined): string[] {
  return foldWords(city).filter((w) => w.length > 1 && !TOWN_FILLER.has(w));
}

/** The postal code's spellings as folded words: "032 32" → [["032","32"], ["03232"]]. */
function postalForms(postalCode: string | null | undefined): string[][] {
  const words = foldWords(postalCode);
  if (words.length === 0 || !words.some((w) => /\d/.test(w))) return [];
  const joined = words.join("");
  return words.length > 1 ? [words, [joined]] : [words];
}

function sequenceAt(tokens: readonly string[], at: number, seq: readonly string[]): boolean {
  if (at < 0 || at + seq.length > tokens.length) return false;
  for (let k = 0; k < seq.length; k++) if (tokens[at + k] !== seq[k]) return false;
  return true;
}

/**
 * Where the house number we hold stands at `at` on the page: the index after it, or -1.
 * Whole words only ("1590" is never "59"). A letter after the number may be written apart
 * ("28 a") and may be present on one side only ("4" on file, "4A" on the site: one
 * building, its entrance lettered); `exact` says whether it was the same.
 */
function numberAt(
  tokens: readonly string[],
  at: number,
  number: readonly string[],
): { end: number; exact: boolean } | null {
  if (sequenceAt(tokens, at, number)) return { end: at + number.length, exact: true };
  const head = number.slice(0, -1);
  if (!sequenceAt(tokens, at, head)) return null;
  const last = number[number.length - 1]!;
  const k = at + head.length;
  const t = tokens[k];
  if (t === undefined) return null;
  const ours = /^(\d+)([a-z]?)$/.exec(last);
  const theirs = /^(\d+)([a-z]?)$/.exec(t);
  if (!ours || !theirs || ours[1] !== theirs[1]) return null;
  if (ours[2] && !theirs[2]) {
    // "28a" on file: the site's "28 a" (same) or plain "28" (lettering left off).
    const next = tokens[k + 1];
    if (next === ours[2]) return { end: k + 2, exact: true };
    return { end: k + 1, exact: false };
  }
  // "4" on file, "4a" on the site (attached only: "59 E 10th" is a direction, not a letter).
  return { end: k + 1, exact: false };
}

/** Up to `count` street words walking away from `from` in direction `step` (fillers skipped). */
function streetWordsFrom(tokens: readonly string[], from: number, step: 1 | -1, count: number) {
  const words: string[] = [];
  let firstWord: string | null = null;
  for (let i = from, seen = 0; i >= 0 && i < tokens.length && seen < count + 4; i += step, seen++) {
    const t = tokens[i]!;
    if (/^\d+$/.test(t)) break; // another number ends the street ("50th" does not)
    if (!isStreetWord(t)) continue;
    if (firstWord === null) firstWord = t;
    words.push(t);
    if (words.length >= count + 1) break;
  }
  return { words, firstWord };
}

/** True when the street words beside a number are ours (in any order of the line). */
function streetBeside(
  tokens: readonly string[],
  start: number,
  end: number,
  street: readonly string[],
): boolean {
  const need = street.length === 1 ? 1 : Math.ceil(street.length / 2);
  for (const [from, step] of [
    [end, 1],
    [start - 1, -1],
  ] as const) {
    // A range written around ours ("Grüne Strasse 23-25" for our 25, "25-27 Main St" for
    // our 25): the other end of the range is stepped over.
    let at = from;
    const ours = Number(/^\d+/.exec(tokens[start] ?? "")?.[0] ?? NaN);
    const near = tokens[at];
    if (near && /^\d+$/.test(near) && Math.abs(Number(near) - ours) <= 30) at += step;
    const { words, firstWord } = streetWordsFrom(tokens, at, step, street.length);
    // The word next to the number must be one of ours ("14 Moniuszki", "Moniuszki 14"),
    // and at least half of our street's words must be there ("St. Moniuszki 14" for our
    // "Stanisława Moniuszki 14"; every word when the street has one).
    if (!firstWord || !street.includes(firstWord)) continue;
    const present = street.filter((w) => words.includes(w)).length;
    if (present >= need) return true;
  }
  return false;
}

/** How near (in words) the town or postal code must be to the street line. */
const LOCALITY_REACH = 30;

export interface AddressOnPage {
  /** Whether the town or the postal code confirmed the place. */
  locality: "postal" | "town";
  /** False when the number differs only by a letter ("4" on file, "4A" on the page). */
  exactNumber: boolean;
  /** The house number as the page writes it (folded). */
  number: string;
  /** About 160 characters of the page around the address, for the internal record. */
  excerpt: string;
}

/**
 * Where a page shows the parish's address: its house number beside its street, and its
 * postal code (or, when the street is not the town's own name, its town) within reach.
 * With `anyNumber`, where it shows our street and place with ANY house number (used only
 * to report "the site gives another address", never to confirm).
 */
export function findAddressOnPage(
  pageText: string,
  place: { address: string | null; city: string | null; postalCode: string | null },
  opts: { anyNumber?: boolean } = {},
): AddressOnPage | null {
  const street = streetOnFile(place.address);
  if (!street) return null;
  const tokens = foldWords(pageText);
  if (tokens.length === 0) return null;
  const town = townWords(place.city);
  const postal = postalForms(place.postalCode);
  const postalWords = new Set(postal.flat());
  // A village address ("Marcinki 28a" in Marcinki): its street words are the town's, so the
  // town proves nothing and the postal code must be there.
  const streetIsTown = town.length > 0 && street.street.every((w) => town.includes(w));
  let near: AddressOnPage | null = null;
  for (let i = 0; i < tokens.length; i++) {
    let hit: { end: number; exact: boolean } | null;
    if (opts.anyNumber) {
      // The same street with another number: report it, never confirm on it.
      // (not a year, "© 2026", nor the postal code beside the street)
      hit =
        /^\d+[a-z]?$/.test(tokens[i]!) &&
        !/^(?:19|20)\d\d$/.test(tokens[i]!) &&
        !postalWords.has(tokens[i]!)
          ? { end: i + 1, exact: false }
          : null;
    } else {
      hit = numberAt(tokens, i, street.number);
    }
    if (!hit) continue;
    const end = hit.end;
    if (!streetBeside(tokens, i, end, street.street)) continue;
    const lo = Math.max(0, i - LOCALITY_REACH);
    const hi = Math.min(tokens.length, end + LOCALITY_REACH);
    let locality: AddressOnPage["locality"] | null = null;
    for (let j = lo; j < hi && !locality; j++) {
      if (postal.some((p) => sequenceAt(tokens, j, p))) locality = "postal";
      else if (
        !streetIsTown &&
        town.length > 0 &&
        sequenceAt(tokens, j, town) &&
        // the town's words must not be the street's own words at this spot
        (j >= end || j + town.length <= i - street.street.length)
      ) {
        locality = "town";
      }
    }
    if (!locality) continue;
    const found = {
      locality,
      exactNumber: hit.exact,
      number: tokens.slice(i, end).join(" "),
      excerpt: excerptAround(pageText, tokens.slice(i, end).join(" "), street.street),
    };
    if (hit.exact || opts.anyNumber) return found;
    near ??= found; // a lettered form: kept unless an exact one follows
  }
  return near;
}

/**
 * About 160 characters of the page around the address: the first place in the original
 * text where the house number stands with one of the street's words beside it.
 */
function excerptAround(pageText: string, number: string, street: readonly string[]): string {
  const text = pageText.replace(/\s+/g, " ");
  const digits = /^\d+/.exec(number)?.[0] ?? number;
  const re = new RegExp(`(?<!\\d)${digits}(?!\\d)`, "g");
  let centre = -1;
  for (const m of text.matchAll(re)) {
    const around = foldWords(text.slice(Math.max(0, m.index! - 80), m.index! + 80));
    if (street.some((w) => around.includes(w))) {
      centre = m.index!;
      break;
    }
  }
  if (centre < 0) return "";
  return text
    .slice(Math.max(0, centre - 60), centre + 100)
    .replace(/(?:\s*,\s*){2,}/g, ", ")
    .replace(/^[\s,]+|[\s,]+$/g, "");
}

/** Words that name what a church is, not which one: never enough to say a page names it. */
const NAME_GENERIC = new Set([
  "saint",
  "sankt",
  "santa",
  "santo",
  "santi",
  "sainte",
  "sant",
  "sint",
  "church",
  "parish",
  "catholic",
  "roman",
  "chapel",
  "cathedral",
  "basilica",
  "shrine",
  "mission",
  "kirche",
  "pfarrkirche",
  "pfarrei",
  "filialkirche",
  "wallfahrtskirche",
  "kapelle",
  "dom",
  "munster",
  "eglise",
  "paroisse",
  "chapelle",
  "cathedrale",
  "basilique",
  "chiesa",
  "parrocchia",
  "cappella",
  "duomo",
  "santuario",
  "iglesia",
  "parroquia",
  "capilla",
  "igreja",
  "paroquia",
  "capela",
  "matriz",
  "kosciol",
  "parafia",
  "kaplica",
  "katedra",
  "bazylika",
  "sanktuarium",
  "kostol",
  "farnost",
  "kaplnka",
  "chram",
  "kostel",
  "templom",
  "plebania",
  "cerkiew",
  "kerk",
  "parochie",
  "kapel",
  "swietego",
  "swietej",
  "swietych",
  "najswietszej",
  "svateho",
  "svatej",
  "svatych",
  "holy",
  "heilig",
  "heilige",
  "heiligen",
  "blessed",
  "notre",
  "dame",
  "nostra",
  "signora",
  "nuestra",
  "senora",
  "nossa",
  "senhora",
  "lady",
  "our",
  "ours",
  "with",
  "and",
  "della",
  "delle",
  "dello",
  "degli",
]);

/** The words that tell this parish from others: its patron, its title ("brigid", "wojciecha"). */
export function distinctiveNameWords(name: string): string[] {
  return [...new Set(foldWords(name).filter((w) => w.length >= 4 && !NAME_GENERIC.has(w)))];
}

/**
 * Whether a page names the parish: one of its distinctive words, as a whole word ("Parafia
 * św. Wojciecha" for our "Kościół pw. Świętego Wojciecha"), and at least a third of them
 * when the name has many. A name with no distinctive word ("Catholic Church") is never
 * found, so a check that needs the name cannot pass on it.
 */
export function pageNamesParishLoosely(pageText: string, name: string): boolean {
  const words = distinctiveNameWords(name);
  if (words.length === 0) return false;
  const page = new Set(foldWords(pageText));
  const present = words.filter((w) => page.has(w)).length;
  return present >= Math.max(1, Math.ceil(words.length / 3));
}

/**
 * A page listing many places (a diocese's parish list, a Mass-times table): more than
 * `limit` distinct postal codes shaped like ours, each written as an address writes it
 * (a town after it, "99-400 Łowicz", or a state before it, "AL 35205"). Four-digit numbers
 * that read as years (1900–2099) are not counted. Its addresses prove nothing about which
 * of them is the site's own.
 */
export function isDirectoryPage(pageText: string, postalCode: string | null, limit = 8): boolean {
  const ours = (postalCode ?? "").trim();
  if (!ours || !/\d/.test(ours)) return false;
  const shape = ours
    .replace(/[A-Za-z]/g, "[A-Za-z]")
    .replace(/\d/g, "\\d")
    .replace(/\s+/g, "\\s?");
  const townAfter = new RegExp(`(?<![\\w-])(${shape})(?=,?\\s{1,3}\\p{Lu}\\p{L})`, "gu");
  const stateBefore = new RegExp(`(?<=\\b[A-Z]{2},?\\s{1,3})(${shape})(?![\\w])`, "gu");
  const seen = new Set<string>();
  for (const re of [townAfter, stateBefore]) {
    for (const m of pageText.matchAll(re)) {
      const code = m[1]!.replace(/\s/g, "").toUpperCase();
      if (/^(?:19|20)\d\d$/.test(code)) continue;
      seen.add(code);
      if (seen.size > limit) return true;
    }
  }
  return false;
}

/**
 * A page's readable text: tags and styles removed, scripts removed except structured data
 * (JSON-LD often carries the parish's PostalAddress), entities decoded.
 */
export function pageText(html: string): string {
  const { body, structured } = pageTextParts(html);
  return structured ? `${body} ${structured}` : body;
}

/** A page's visible text and its structured data (JSON-LD) apart. */
export function pageTextParts(html: string): { body: string; structured: string } {
  const structured = [
    ...html.matchAll(
      /<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ]
    .map((m) =>
      m[1]!
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\\//g, "/")
        .replace(/\\n/g, " ")
        .replace(/[{}[\]"]/g, " "),
    )
    .join(" ");
  const body = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    // "12<sup>th</sup>" is one word, "12th".
    .replace(/<\/?sup\b[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, " , ")
    .replace(/<\/(?:p|div|li|td|tr|h\d|address|span)>/gi, " , ")
    .replace(/<[^>]+>/g, " ");
  return { body: decodeHtmlEntities(body), structured: decodeHtmlEntities(structured) };
}

/**
 * True when a page is built in the browser: almost no readable text but a script-built
 * shell ("enable JavaScript", an empty root element). Such sites need a headless browser,
 * which this check does not run.
 */
export function needsBrowser(html: string, text: string): boolean {
  if (text.replace(/\s+/g, "").length >= 400) return false;
  return (
    /<script\b/i.test(html) &&
    (/enable javascript|javascript (?:is )?required|requires javascript/i.test(html) ||
      /<div[^>]+id=["'](?:root|app|__next|___gatsby)["'][^>]*>\s*<\/div>/i.test(html) ||
      text.replace(/\s+/g, "").length < 120)
  );
}

/** Words that mark a giving or payment flow: never followed. */
export const GIVING_PATTERN =
  /(?:\b|_|-)(?:give|giving|donat\w*|donation|tithe|tithing|offertory|stewardship|pay|payment|checkout|cart|spende\w*|spenden|dons?|faire-un-don|offrande|denier|donazion\w*|offerta|donativo|ofrenda|diezmo|dizimo|ofiara|ofiary|darowizn\w*|dar|dary)(?:\b|_|-)|pushpay|givelify|weshare|faithdirect|onlinegiving|osvhub|tithe\.ly|paypal|stripe\.com|donorbox|ecatholic\.com\/give|parishgiving/i;

/** Words that mark the page a parish puts its address on, best first. */
const CONTACT_WORDS: ReadonlyArray<RegExp> = [
  /contact|kontakt|contacto|contato|contatti|contactez|kapcsolat/i,
  /visit|location|directions|find[-_ ]?us|getting[-_ ]?here|anfahrt|wegbeschreibung|dojazd|come[-_ ]?raggiungerci|como[-_ ]?llegar|acces|plan[-_ ]?d/i,
  /about|ueber[-_ ]?uns|uber[-_ ]?uns|o[-_ ]?nas|o[-_ ]?parafii|chi[-_ ]?siamo|quienes|qui[-_ ]?sommes|nossa[-_ ]?paroquia|o[-_ ]?farnosti/i,
  /office|kancelaria|pfarrbuero|pfarrburo|secretar|secreteria|segreteria|staff|impressum|kancelaria/i,
  /mass|schedule|horario|orari|gottesdienst|msze|porzadek|horaires|bohosluzb/i,
];

/** Links on a page to the same site's contact or about pages, best first (at most `max`). */
export function contactLinks(html: string, pageUrl: string, max = 4): string[] {
  let base: URL;
  try {
    base = new URL(pageUrl);
  } catch {
    return [];
  }
  const host = base.hostname.replace(/^www\./, "");
  const found: Array<{ url: string; rank: number }> = [];
  const seen = new Set<string>([base.href.replace(/#.*$/, "")]);
  for (const m of html.matchAll(
    /<a\b[^>]*\bhref\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const href = decodeHtmlEntities(m[1]!);
    const label = decodeHtmlEntities(m[2]!.replace(/<[^>]+>/g, " "));
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (url.hostname.replace(/^www\./, "") !== host) continue;
    if (/\.(?:pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|svg|zip|mp3|mp4|ics)$/i.test(url.pathname)) {
      continue;
    }
    const key = url.href.replace(/#.*$/, "");
    if (seen.has(key) || GIVING_PATTERN.test(key) || GIVING_PATTERN.test(label)) continue;
    const probe = `${url.pathname} ${label}`;
    const rank = CONTACT_WORDS.findIndex((re) => re.test(probe));
    if (rank < 0) continue;
    seen.add(key);
    found.push({ url: key, rank });
  }
  return found
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max)
    .map((f) => f.url);
}
