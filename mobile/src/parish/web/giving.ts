/**
 * Giving pages never open inside the app (the owner's "no giving in the apps"; App Review
 * 3.2.2(iv): funds are collected outside the app). A parish's own giving page, or its giving
 * provider, opens in the browser with "Opens in your browser" said first (DESIGN-1.1 §6.5).
 *
 * `isGiving(u)` is true when the host is a giving provider (rule 1), when a path segment or
 * a query parameter's name or value is a giving word in one of the twelve languages (rule
 * 2), or when the host is a parish's giving portal on its own domain ("give.holyname.org",
 * rule 3: the first label of a host of three or more labels is exactly a giving word). A
 * false positive (a "Stewardship" page) only opens in the browser, which is acceptable.
 * Pure and tested (__tests__/giving.test.ts); the page guard (guard.ts) carries the same
 * lists.
 */
import { hostIs } from "./hosts";
import type { ParsedUrl } from "./url";

/** Rule 1: giving providers (the host or any subdomain of it). */
export const GIVING_HOSTS = [
  // Church giving
  "pushpay.com",
  "tithe.ly",
  "givelify.com",
  "give.lv",
  "faithdirect.net",
  "osvhub.com",
  "osvonlinegiving.com",
  "weshareonline.org",
  "eservicepayments.com",
  "givecentral.org",
  "vancopayments.com",
  "vanco.com",
  "onlinegiving.org",
  "parishgiving.org.uk",
  "easytithe.com",
  "securegive.com",
  "kindrid.com",
  "faithstreet.com",
  "ministrybrands.com",
  "ourparishgiving.com",
  "parishpay.com",
  "giving.planningcenteronline.com",
  // Payments
  "paypal.com",
  "paypal.me",
  "venmo.com",
  "cash.app",
  "zellepay.com",
  // Fundraising
  "donorbox.org",
  "givebutter.com",
  "givesmart.com",
  "classy.org",
  "gofundme.com",
  "justgiving.com",
  "networkforgood.com",
  "everydayhero.com",
  "enthuse.com",
  "canadahelps.org",
  "givealittle.co.nz",
  "chimp.net",
  "benevity.org",
  "blackbaud.com",
  "bbms.blackbaud.com",
  // Checkout pages (and Stripe's card fields, which only ever take a payment)
  "js.stripe.com",
  "donate.stripe.com",
  "buy.stripe.com",
  "checkout.stripe.com",
  "square.link",
  "checkout.square.site",
  "squareup.com",
] as const;

/**
 * Rule 2's words (a whole segment, or a word of it between hyphens, underscores or other
 * punctuation), after decoding, lowercasing and stripping diacritics. churchcenter.com and
 * subsplash.com are giving only on such a path, which this rule decides.
 */
export const GIVING_WORDS = [
  "give",
  "giving",
  "online-?giving",
  "e-?giving",
  "donat(?:e|es|ion|ions)",
  "tith(?:e|es|ing)",
  "offertory",
  "offerings?",
  "stewardship",
  "contribut(?:e|ion|ions)",
  "support-us",
  "donar",
  "donacion(?:es)?",
  "diezmo",
  "ofrendas?",
  "faire-un-don",
  "dons?",
  "quete",
  "donazion[ei]",
  "offert[ae]",
  "dona",
  "spenden?",
  "kollekte",
  "doar",
  "doacao",
  "doacoes",
  "dizimo",
  "ofertas?",
  "darowizn[ay]",
  "wesprzyj",
  "ofiara",
  "taca",
  "quyen-gop",
  "dang-hien",
  "ung-ho",
  "abuloy",
  "ikapu",
  "handog",
  "헌금",
  "기부",
  "봉헌",
  "奉献",
  "奉獻",
  "捐款",
  "捐赠",
  "捐贈",
] as const;

/** Rule 3: a host's first label that names a giving portal ("give.holyname.org"). */
export const GIVING_SUBDOMAINS = [
  "give",
  "giving",
  "egiving",
  "onlinegiving",
  "donate",
  "donation",
  "donations",
  "tithe",
  "tithes",
  "tithing",
  "offering",
  "offerings",
  "offertory",
  "stewardship",
] as const;

/** The words as one pattern over a normalized piece ("parish-online-giving"). */
export const GIVING_WORD_PATTERN = `(?:^|-)(?:${GIVING_WORDS.join("|")})(?:-|$)`;
const GIVING_WORD = new RegExp(GIVING_WORD_PATTERN);

/** Pure: a URL piece as rule 2 reads it: decoded, lowercase, no diacritics, "-" between words. */
export function normalizePiece(piece: string): string {
  let s = piece.replace(/\+/g, " ");
  try {
    s = decodeURIComponent(s);
  } catch {
    // A stray "%": read it as written.
  }
  s = s.toLowerCase();
  try {
    // Accents come off; Hangul, taken apart by NFD, is put back together by NFC.
    s = s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .normalize("NFC");
  } catch {
    // Without normalize, accented letters stay (the plain words still match).
  }
  return s
    .replace(/[đð]/g, "d")
    .replace(/ł/g, "l")
    .replace(/ø/g, "o")
    .replace(/[\s!-/:-@[-`{-~]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Pure: one piece (a path segment, a query name or value) is a giving word. */
export function isGivingWord(piece: string): boolean {
  const n = normalizePiece(piece);
  return n.length > 0 && GIVING_WORD.test(n);
}

/** Pure: rule 1, a giving provider. */
export function isGivingHost(host: string): boolean {
  return GIVING_HOSTS.some((h) => hostIs(host, h));
}

/** Pure: rules 1–3 on a parsed http(s) address. */
export function isGiving(u: Pick<ParsedUrl, "hostname" | "pathname" | "search">): boolean {
  if (isGivingHost(u.hostname)) return true;
  const labels = u.hostname.split(".");
  if (labels.length > 2 && (GIVING_SUBDOMAINS as readonly string[]).includes(labels[0] ?? "")) {
    return true;
  }
  if (u.pathname.split("/").some((seg) => seg && isGivingWord(seg))) return true;
  const query = u.search.replace(/^\?/, "");
  if (!query) return false;
  return query.split("&").some((pair) => {
    const eq = pair.indexOf("=");
    const name = eq === -1 ? pair : pair.slice(0, eq);
    const value = eq === -1 ? "" : pair.slice(eq + 1);
    return isGivingWord(name) || isGivingWord(value);
  });
}
