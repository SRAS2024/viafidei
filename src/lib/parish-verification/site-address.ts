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

/** Words that say "this is a street line" (a street's type, in the directory's languages). */
const STREET_TYPES = new Set([
  "st",
  "street",
  "str",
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
  "way",
  "cir",
  "ter",
  "trl",
  "ul",
  "ulica",
  "al",
  "aleja",
  "os",
  "osiedle",
  "plac",
  "rynek",
  "via",
  "viale",
  "vle",
  "piazza",
  "pza",
  "piazzale",
  "corso",
  "largo",
  "rue",
  "chemin",
  "bd",
  "allee",
  "impasse",
  "quai",
  "cours",
  "calle",
  "avenida",
  "avda",
  "paseo",
  "camino",
  "carrera",
  "rua",
  "travessa",
  "praca",
  "alameda",
  "estrada",
  "platz",
  "weg",
  "gasse",
  "ring",
  "utca",
  "ut",
  "ter",
  "nam",
  "namestie",
  "namesti",
  "trieda",
  "cesta",
  "ulice",
  "laan",
  "plein",
  "straat",
]);

/**
 * Words after which a number is not a house number, and which end a street: a suite, unit,
 * apartment, floor or post-office box ("100 Main St Suite 5", "PO Box 59, Main Street").
 */
const NUMBER_STOP = new Set([
  "suite",
  "ste",
  "unit",
  "apt",
  "apartment",
  "box",
  "skr",
  "skrytka",
  "apartado",
  "cp",
  "lok",
  "lokal",
  "fl",
  "floor",
  "room",
  "rm",
  "bldg",
  "postfach",
  "bp",
  "cx",
  "caixa",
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
  /** A range of house numbers on file ("731-735 North State Street"), inclusive. */
  range?: [number, number];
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
/** Places where "45-14 245th Street" is one Queens-style house number, not a range. */
const HYPHENATED_NUMBER_TOWNS = new Set([
  "queens",
  "flushing",
  "astoria",
  "jamaica",
  "woodside",
  "sunnyside",
  "elmhurst",
  "corona",
  "bayside",
  "whitestone",
  "ridgewood",
  "maspeth",
  "richmond",
  "ozone",
  "howard",
  "rego",
  "kew",
  "forest",
  "glendale",
  "middle",
  "fresh",
  "hollis",
  "rockaway",
  "far",
  "long",
  "jackson",
  "east",
  "college",
  "little",
  "douglaston",
  "oakland",
]);

export function streetOnFile(
  address: string | null | undefined,
  city?: string | null,
): StreetOnFile | null {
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
  // "731-735 North State Street": a range when the second is larger and near, unless the
  // place writes Queens-style numbers ("45-14 245th Street" in Queens).
  if (number.length === 2 && /^\d+$/.test(number[0]!) && /^\d+$/.test(number[1]!)) {
    const lo = Number(number[0]);
    const hi = Number(number[1]);
    const queens =
      number[1]!.length === 2 && foldWords(city).some((w) => HYPHENATED_NUMBER_TOWNS.has(w));
    if (hi > lo && hi - lo <= 60 && !queens) return { number, street, range: [lo, hi] };
  }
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
  range?: [number, number],
): { end: number; exact: boolean } | null {
  if (sequenceAt(tokens, at, number)) return { end: at + number.length, exact: true };
  if (range) {
    // A range on file: any single number inside it ("735 N State St" for "731-735").
    const one = /^(\d+)[a-z]?$/.exec(tokens[at] ?? "");
    const n = one ? Number(one[1]) : NaN;
    return n >= range[0] && n <= range[1] ? { end: at + 1, exact: false } : null;
  }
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
    if (NUMBER_STOP.has(t)) break; // "Suite", "Box": not the street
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
  const street = streetOnFile(place.address, place.city);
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
  let exactFallback: AddressOnPage | null = null;
  for (let i = 0; i < tokens.length; i++) {
    let hit: { end: number; exact: boolean } | null;
    if (opts.anyNumber) {
      // The same street with another number: report it, never confirm on it.
      // (not a year, "© 2026", nor the postal code beside the street)
      const n = /^(\d+)[a-z]?$/.exec(tokens[i]!);
      const inRange =
        n && street.range && Number(n[1]) >= street.range[0] && Number(n[1]) <= street.range[1];
      hit =
        n && !inRange && !/^(?:19|20)\d\d$/.test(tokens[i]!) && !postalWords.has(tokens[i]!)
          ? { end: i + 1, exact: false }
          : null;
    } else {
      hit = numberAt(tokens, i, street.number, street.range);
    }
    if (!hit) continue;
    // A suite, unit or post-office box number is not a house number.
    const before = tokens[i - 1] ?? "";
    if (NUMBER_STOP.has(before) || (before === "o" && tokens[i - 2] === "p")) continue;
    const end = hit.end;
    if (!streetBeside(tokens, i, end, street.street)) continue;
    // The "another number" report looks a little wider (an office address block).
    const reach = opts.anyNumber ? LOCALITY_REACH * 2 : LOCALITY_REACH;
    const lo = Math.max(0, i - reach);
    const hi = Math.min(tokens.length, end + reach);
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
      excerpt: excerptAt(pageText, tokens, i),
    };
    // Prefer a spot that reads as an address: a street type beside the street words, or
    // the postal code within 8 words ("4 Sacred Heart St., 1203 Makati", not the prayer
    // "4. O Sacred Heart" further up the same page).
    const lineLike =
      tokens
        .slice(Math.max(0, i - street.street.length - 3), end + street.street.length + 3)
        .some((t) => STREET_TYPES.has(t)) ||
      postal.some((p) => {
        for (let j = Math.max(0, i - 8); j < Math.min(tokens.length, end + 8); j++) {
          if (sequenceAt(tokens, j, p)) return true;
        }
        return false;
      });
    if ((hit.exact || opts.anyNumber) && lineLike) return found;
    if (hit.exact || opts.anyNumber) exactFallback ??= found;
    else near ??= found; // a lettered form: kept unless an exact one follows
  }
  return exactFallback ?? near;
}

/**
 * About 160 characters of the page around the token that matched: the house number at
 * token `index` is the k-th standalone digit run with those digits in the folded text, and
 * so the k-th in the original text (digits fold to themselves).
 */
function excerptAt(pageText: string, tokens: readonly string[], index: number): string {
  const digits = /^\d+/.exec(tokens[index] ?? "")?.[0];
  if (!digits) return "";
  let k = 0;
  for (let j = 0; j < index; j++) if (/^\d+/.exec(tokens[j]!)?.[0] === digits) k++;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${digits}(?!\\d)`, "gu");
  let centre = -1;
  let seen = 0;
  for (const m of pageText.matchAll(re)) {
    if (seen++ === k) {
      centre = m.index!;
      break;
    }
  }
  if (centre < 0) return "";
  return pageText
    .slice(Math.max(0, centre - 60), centre + 100)
    .replace(/\s+/g, " ")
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
 * `limit` (4) distinct postal codes shaped like ours, each written as an address writes it
 * (a town after it, "99-400 Łowicz", or a state before it, "AL 35205"). Four-digit numbers
 * that read as years (1900–2099) are not counted. Its addresses prove nothing about which
 * of them is the site's own.
 */
export function isDirectoryPage(pageText: string, postalCode: string | null, limit = 4): boolean {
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

/** True when `html` has the tag `name` (any case) starting at `at`. */
function tagAt(html: string, at: number, name: string): boolean {
  if (html.slice(at + 1, at + 1 + name.length).toLowerCase() !== name) return false;
  const next = html[at + 1 + name.length];
  return next === undefined || next === ">" || next === "/" || /\s/.test(next);
}

/** Index just past the next "</name ... >" at or after `from` (any case), or -1. */
function closeTagEnd(html: string, from: number, name: string): number {
  const re = new RegExp(`</${name}\\s*>`, "gi");
  re.lastIndex = from;
  const m = re.exec(html);
  return m ? m.index + m[0].length : -1;
}

function isLdJson(openTag: string): boolean {
  return /application\/ld\+json/i.test(openTag);
}

/**
 * HTML without style blocks, comments and scripts other than JSON-LD (structured data is
 * kept). One pass, linear in the input: every search moves forward. Used before the size
 * cap so a page whose styles and scripts come first still yields its text.
 */
export function stripHeavyHtml(html: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      out.push(html.slice(i));
      break;
    }
    if (html.startsWith("<!--", lt)) {
      out.push(html.slice(i, lt));
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (tagAt(html, lt, "style")) {
      out.push(html.slice(i, lt));
      const end = closeTagEnd(html, lt, "style");
      i = end < 0 ? html.length : end;
      continue;
    }
    if (tagAt(html, lt, "script")) {
      out.push(html.slice(i, lt));
      const gt = html.indexOf(">", lt);
      if (gt < 0) break;
      const end = closeTagEnd(html, gt, "script");
      if (isLdJson(html.slice(lt, gt))) out.push(html.slice(lt, end < 0 ? html.length : end));
      i = end < 0 ? html.length : end;
      continue;
    }
    out.push(html.slice(i, lt + 1));
    i = lt + 1;
  }
  return out.join("");
}

const BLOCK_CLOSERS = new Set([
  "p",
  "div",
  "li",
  "td",
  "tr",
  "address",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

/** A page's visible text and its structured data (JSON-LD) apart. One linear pass. */
export function pageTextParts(html: string): { body: string; structured: string } {
  const body: string[] = [];
  const data: string[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      body.push(html.slice(i));
      break;
    }
    body.push(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const gt = html.indexOf(">", lt);
    if (gt < 0) break; // an unclosed tag: nothing readable after it
    const tag = html.slice(lt + 1, Math.min(gt, lt + 40)).toLowerCase();
    const name = /^\/?([a-z][a-z0-9]*)/.exec(tag)?.[1] ?? "";
    if (name === "script" || name === "style") {
      if (tag.startsWith("/")) {
        i = gt + 1;
        continue;
      }
      const end = closeTagEnd(html, gt, name);
      const inner = html.slice(gt + 1, end < 0 ? html.length : html.lastIndexOf("<", end - 1));
      if (name === "script" && isLdJson(html.slice(lt, gt))) data.push(inner);
      i = end < 0 ? html.length : end;
      continue;
    }
    // "12<sup>th</sup>" is one word, "12th"; a line break or a block's end separates.
    if (name === "sup") body.push("");
    else if (name === "br" || (tag.startsWith("/") && BLOCK_CLOSERS.has(name))) body.push(" , ");
    else body.push(" ");
    i = gt + 1;
  }
  const structured = data
    .join(" ")
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, "/")
    .replace(/\\n/g, " ")
    .replace(/[{}[\]"]/g, " ");
  return { body: decodeHtmlEntities(body.join("")), structured: decodeHtmlEntities(structured) };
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
      /<div[^>]{0,300}id=["'](?:root|app|__next|___gatsby)["'][^>]{0,300}>\s{0,50}<\/div>/i.test(
        html,
      ) ||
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
  // A bounded scan (no pattern spans the page): each "<a" looks at most 2,000 characters
  // ahead for its tag's end and 1,000 for its label; at most 3,000 links are read.
  const open = /<a\b/gi;
  let anchors = 0;
  for (let m = open.exec(html); m && anchors < 3000; m = open.exec(html)) {
    anchors++;
    const tagEnd = html.slice(m.index, m.index + 2000).indexOf(">");
    if (tagEnd < 0) continue;
    const tag = html.slice(m.index, m.index + tagEnd);
    const hrefMatch = /\bhref\s*=\s*["']([^"'#][^"']{0,1999})["']/i.exec(tag);
    if (!hrefMatch) continue;
    const after = m.index + tagEnd + 1;
    const window = html.slice(after, after + 1000);
    const close = window.search(/<\/a\s*>/i);
    const labelHtml = close < 0 ? "" : window.slice(0, close);
    open.lastIndex = after;
    const href = decodeHtmlEntities(hrefMatch[1]!);
    const label = decodeHtmlEntities(labelHtml.replace(/<[^>]{0,500}>/g, " "));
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
