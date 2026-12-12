/**
 * One parish's website checked against its own address and several independent signals
 * (owner, 2026-12-05: "very efficient and smart … multiple ways to check if the website is
 * correct").
 *
 * Reads the website we hold, then at most three of the same site's contact, visit, about,
 * office or Mass-times pages (or the site's home for a deep link to a site no other listing
 * shares), stopping as soon as it has what it needs. Each page is reduced to its facts as
 * it is read and its HTML dropped. The website is confirmed only when:
 *
 *   - a page shows the parish's house number beside its street, with its postal code or
 *     town near it, in the visible text or in its structured data (schema.org JSON-LD), and
 *     that page is not a list of many places (on any site, shared or not);
 *   - AND at least one more signal agrees that tells this parish from its neighbours
 *     (site-signals.ts): its phone number, its name in the title or headings, or (on a site
 *     no other listing shares) a map point within 200 m. The diocese named and an email
 *     address at the site's own domain are kept as evidence but never enough: every page of
 *     a diocese names it, and almost every site has an address at its own domain (review,
 *     2026-12-05: those two confirmed a different chapel at a cathedral's address);
 *   - AND, on a site several listings share (a diocese's site, a parish family's site) or
 *     reached by a redirect to another site, the parish's name is on the site;
 *   - AND nothing counts against it: a parked or for-sale domain, a builder's placeholder
 *     or a server's default page, a deep link that now lands on a shared site's home (a
 *     generic page), another house number on our street, or a sign the community is not in
 *     communion with Rome (the communion lane decides those; this check only declines);
 *   - AND the site is not a directory, map, travel, heritage or social-media site.
 *
 * A re-check of a confirmed website first asks for the confirming page conditionally
 * (If-None-Match / If-Modified-Since): a 304 keeps the confirmation for one request.
 *
 * The fetcher is passed in (`SafeFetcher` in production, a fake in tests).
 */
import { assessCommunionFromText } from "@/lib/admin-worker/communion-verifier";

import type { Conditional, FetchResult } from "./safe-fetch";
import {
  contactLinks,
  distinctiveNameWords,
  findAddressOnPage,
  isDirectoryPage,
  needsBrowser,
  pageNamesParishLoosely,
  pageTextParts,
  streetOnFile,
  type AddressOnPage,
} from "./site-address";
import {
  botChallenge,
  deadSiteReason,
  mergedOrClosed,
  dioceseOnPage,
  emailAtSiteDomain,
  MAP_RADIUS_M,
  nameInHeadings,
  nearestMapPoint,
  phoneOnPage,
} from "./site-signals";
import { AGGREGATORS } from "./text";

/**
 * Sites that are never a parish's own: directories and Mass-times listings, maps, travel
 * and heritage catalogues, encyclopedias and social media (read in the directory's
 * website values, 2026-12-05). A parish's page there is about the parish, not by it.
 */
export const NOT_A_PARISH_SITE: readonly string[] = [
  ...AGGREGATORS,
  "facebook.com",
  "fb.com",
  "fb.me",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "linktr.ee",
  "linkedin.com",
  "wikipedia.org",
  "wikimedia.org",
  "wikidata.org",
  "wikiwand.com",
  "openstreetmap.org",
  "tripadvisor.com",
  "mapcarta.com",
  "foursquare.com",
  "dokostola.sk",
  "egliseinfo.be",
  "messes.info",
  "msze.info",
  "turistautak.hu",
  "iluoghidelsilenzio.it",
  "lombardiabeniculturali.it",
  "chieseitaliane.chiesacattolica.it",
  "beweb.chiesacattolica.it",
  "monumentum.fr",
  "fotopolska.eu",
  "polska-org.pl",
  "kulturdb.de",
  "aragonmudejar.com",
  "sacrimonti.org",
  "zabytek.pl",
  // Communities not in communion with Rome (the SSPX's French district site): never confirmed.
  "laportelatine.org",
  "fsspx.org",
  "sspx.org",
  // Mass-times directories found in the review and the measuring runs.
  "msze.info",
  "orarimesse.it",
  "horariodemissa.com.br",
  "parafie.pl",
  "massschedules.com",
];

/** Hosts under a listed domain that ARE a parish's own site (a free Google site). */
const OWN_SITE_HOSTS = new Set(["sites.google.com"]);

/** True when a URL's host is one of NOT_A_PARISH_SITE (or under it). */
export function isNotAParishSite(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return true;
  }
  if (OWN_SITE_HOSTS.has(host)) return false;
  return NOT_A_PARISH_SITE.some((d) => host === d || host.endsWith(`.${d}`));
}

export type WebsiteOutcome =
  | "confirmed"
  | "single-signal"
  | "no-address-match"
  | "address-differs"
  | "name-missing"
  | "directory-page"
  | "generic-page"
  | "parked"
  | "placeholder"
  | "hijacked"
  | "merged"
  | "moved-away"
  | "bot-challenge"
  | "tls-error"
  | "budget"
  | "communion-doubt"
  | "needs-browser"
  | "no-street-on-file"
  | "denied-host"
  | "robots-disallowed"
  | "unreachable"
  | "http-error"
  | "not-html"
  | "giving-redirect"
  | "blocked-address"
  | "bad-url";

export interface ParishForCheck {
  name: string;
  website: string;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  phone?: string | null;
  diocese?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** The signals found, kept as each confirmation's evidence. */
export interface WebsiteSignals {
  /** Where the address was read: the visible text or the page's structured data. */
  address: "text" | "structured-data" | null;
  phone: boolean;
  nameInHeadings: boolean;
  diocese: boolean;
  /** The nearest map point to the parish, in metres, when one is within 1 km. */
  mapMetres: number | null;
  emailDomain: boolean;
}

export interface WebsiteCheck {
  outcome: WebsiteOutcome;
  /** Where the website we hold finally led (after redirects). */
  finalUrl: string | null;
  /** The page the address was found on. */
  page: string | null;
  locality: "postal" | "town" | null;
  /** False when the house number matched only up to a letter ("4" on file, "4A" on the site). */
  exactNumber: boolean | null;
  nameFound: boolean;
  excerpt: string | null;
  pagesRead: number;
  httpStatus: number | null;
  detail: string;
  signals: WebsiteSignals;
  /** How many signals besides the address agreed (strong and weak). */
  supporting: number;
  /** How many of them tell this parish from its neighbours (phone, name in headings, map). */
  strong: number;
  /** What counted against the site (negative signals), if anything. */
  negatives: string[];
  /** The confirming page's validators, for the next conditional re-check. */
  validators: { page: string; etag: string | null; lastModified: string | null } | null;
  /** True when a conditional re-check found the confirming page unchanged (304). */
  unchanged: boolean;
}

export interface HtmlFetcher {
  fetchHtml(url: string, conditional?: Conditional): Promise<FetchResult>;
}

/** An earlier confirmation, for a conditional re-check. */
export interface PreviousConfirmation {
  page: string;
  etag: string | null;
  lastModified: string | null;
  signals: WebsiteSignals | null;
}

function failureOutcome(res: Extract<FetchResult, { ok: false }>): WebsiteOutcome {
  switch (res.reason) {
    case "robots-disallowed":
      return "robots-disallowed";
    case "giving-redirect":
      return "giving-redirect";
    case "not-html":
      return "not-html";
    case "blocked-address":
      return "blocked-address";
    case "bad-url":
      return "bad-url";
    case "http-error":
      return "http-error";
    case "tls-error":
      return "tls-error";
    case "budget":
      return "budget";
    default:
      return "unreachable"; // timeout, refused, too many redirects, host backed off
  }
}

function hostKey(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

const NO_SIGNALS: WebsiteSignals = {
  address: null,
  phone: false,
  nameInHeadings: false,
  diocese: false,
  mapMetres: null,
  emailDomain: false,
};

/** At most this many pages besides the website's own page. */
const MORE_PAGES = 3;

/** What one page shows, kept after its HTML is dropped. */
interface PageFacts {
  url: string;
  etag: string | null;
  lastModified: string | null;
  text: string;
  address: (AddressOnPage & { source: "text" | "structured-data" }) | null;
  directory: boolean;
  nameInBody: boolean;
  nameInHeadings: boolean;
  phone: boolean;
  diocese: boolean;
  mapMetres: number | null;
  emailDomain: boolean;
}

/** Signals that tell one parish from another (the map only on a site no one else shares). */
function strongCount(s: WebsiteSignals, sharedHost: boolean): number {
  return Number(s.phone) + Number(s.nameInHeadings) + Number(s.mapMetres !== null && !sharedHost);
}

function supportingCount(s: WebsiteSignals): number {
  return (
    Number(s.phone) +
    Number(s.nameInHeadings) +
    Number(s.diocese) +
    Number(s.mapMetres !== null) +
    Number(s.emailDomain)
  );
}

/** Check one parish's website. `sharedHost`: another listing holds a website on this host. */
export async function checkParishWebsite(
  parish: ParishForCheck,
  fetcher: HtmlFetcher,
  opts: { sharedHost: boolean; previous?: PreviousConfirmation | null },
): Promise<WebsiteCheck> {
  const result = (outcome: WebsiteOutcome, rest: Partial<WebsiteCheck> = {}): WebsiteCheck => ({
    outcome,
    finalUrl: null,
    page: null,
    locality: null,
    exactNumber: null,
    nameFound: false,
    excerpt: null,
    pagesRead: 0,
    httpStatus: null,
    detail: outcome,
    signals: NO_SIGNALS,
    supporting: 0,
    strong: 0,
    negatives: [],
    validators: null,
    unchanged: false,
    ...rest,
  });
  if (isNotAParishSite(parish.website)) {
    return result("denied-host", { detail: "not a parish's own site" });
  }
  if (!streetOnFile(parish.address)) {
    return result("no-street-on-file", { detail: "the address on file has no house number" });
  }

  // A confirmed website's re-check: its confirming page, asked conditionally.
  const prev = opts.previous;
  if (prev?.page && (prev.etag || prev.lastModified)) {
    const again = await fetcher.fetchHtml(prev.page, {
      etag: prev.etag,
      lastModified: prev.lastModified,
    });
    if (again.ok && again.notModified) {
      const signals = prev.signals ?? NO_SIGNALS;
      return result("confirmed", {
        finalUrl: again.url,
        page: prev.page,
        pagesRead: 1,
        signals,
        supporting: supportingCount(signals),
        strong: strongCount(signals, opts.sharedHost),
        validators: {
          page: prev.page,
          etag: again.etag ?? prev.etag,
          lastModified: again.lastModified ?? prev.lastModified,
        },
        unchanged: true,
        detail: "the confirming page is unchanged (304)",
      });
    }
  }

  const first = await fetcher.fetchHtml(parish.website);
  if (!first.ok) {
    return result(failureOutcome(first), {
      finalUrl: first.url,
      httpStatus: first.status ?? null,
      detail: first.detail,
    });
  }
  if (isNotAParishSite(first.url)) {
    return result("denied-host", {
      finalUrl: first.url,
      pagesRead: 1,
      detail: "redirects to a site that is not a parish's own",
    });
  }

  if (botChallenge(first.html)) {
    return result("bot-challenge", {
      finalUrl: first.url,
      pagesRead: 1,
      detail: "the site answered with a bot check (not attempted)",
    });
  }

  const place = { address: parish.address, city: parish.city, postalCode: parish.postalCode };
  const finalHost = hostKey(first.url);
  const crossSite = finalHost !== hostKey(parish.website);
  const needName = opts.sharedHost || crossSite;

  const factsOf = (
    url: string,
    html: string,
    etag: string | null,
    lastModified: string | null,
  ): PageFacts => {
    const { body, structured } = pageTextParts(html);
    const inText = findAddressOnPage(body, place);
    const inData = inText ? null : structured ? findAddressOnPage(structured, place) : null;
    const address = inText
      ? { ...inText, source: "text" as const }
      : inData
        ? { ...inData, source: "structured-data" as const }
        : null;
    const text = structured ? `${body} ${structured}` : body;
    const map = nearestMapPoint(html, parish.latitude, parish.longitude);
    return {
      url,
      etag,
      lastModified,
      text,
      address,
      // A list of many places proves nothing about which one is the site's own, on any site.
      directory: Boolean(address) && isDirectoryPage(body, parish.postalCode),
      nameInBody: pageNamesParishLoosely(text, parish.name),
      nameInHeadings: nameInHeadings(html, parish.name),
      phone: phoneOnPage(text, parish.phone),
      diocese: dioceseOnPage(text, parish.diocese),
      mapMetres: map !== null && map <= MAP_RADIUS_M ? Math.round(map) : null,
      emailDomain: emailAtSiteDomain(html, url),
    };
  };

  const pages: PageFacts[] = [
    factsOf(first.url, first.html, first.etag ?? null, first.lastModified ?? null),
  ];
  const common = () => ({ finalUrl: first.url, pagesRead: pages.length });

  // Signs against, on the site's own page.
  const dead = deadSiteReason(pages[0]!.text);
  if (dead) {
    return result(dead, {
      ...common(),
      negatives: [dead],
      detail:
        dead === "parked"
          ? "a parked or for-sale domain"
          : dead === "hijacked"
            ? "the domain now carries spam (a taken-over domain)"
            : "a placeholder or default page",
    });
  }
  // The website now leads to another site that does not even name the parish: a taken-over
  // domain, or a parish that moved under someone else's name.
  if (crossSite && !pages[0]!.nameInBody && !pages[0]!.nameInHeadings) {
    return result("moved-away", {
      ...common(),
      negatives: ["moved-away"],
      detail: `the website now leads to ${finalHost}, which does not name the parish`,
    });
  }
  const stored = new URL(parish.website);
  const landed = new URL(first.url);
  if (opts.sharedHost && stored.pathname.length > 1 && landed.pathname.length <= 1) {
    return result("generic-page", {
      ...common(),
      negatives: ["generic-page"],
      detail: "the parish's page now leads to the shared site's home",
    });
  }

  const signalsOf = (list: PageFacts[]): WebsiteSignals => {
    const withAddress = list.find((p) => p.address && !p.directory);
    const maps = list.map((p) => p.mapMetres).filter((m): m is number => m !== null);
    return {
      address: withAddress?.address?.source ?? null,
      phone: list.some((p) => p.phone),
      nameInHeadings: list.some((p) => p.nameInHeadings),
      diocese: list.some((p) => p.diocese),
      mapMetres: maps.length > 0 ? Math.min(...maps) : null,
      emailDomain: list.some((p) => p.emailDomain),
    };
  };
  const satisfied = () => {
    const s = signalsOf(pages);
    return (
      Boolean(s.address) &&
      strongCount(s, opts.sharedHost) >= 1 &&
      (!needName || pages.some((p) => p.nameInBody))
    );
  };

  if (!satisfied()) {
    const candidates = contactLinks(first.html, first.url, MORE_PAGES);
    // A deep link to a site of its own: the site's home usually carries the address.
    if (!opts.sharedHost && landed.pathname.length > 1 && candidates.length < MORE_PAGES) {
      candidates.push(landed.origin + "/");
    }
    for (const url of candidates) {
      if (satisfied()) break;
      const res = await fetcher.fetchHtml(url);
      if (!res.ok || res.notModified || hostKey(res.url) !== finalHost) continue;
      if (botChallenge(res.html)) break;
      pages.push(factsOf(res.url, res.html, res.etag ?? null, res.lastModified ?? null));
    }
  }

  const signals = signalsOf(pages);
  const supporting = supportingCount(signals);
  const strong = strongCount(signals, opts.sharedHost);
  const nameFound = pages.some((p) => p.nameInBody);
  const base = { ...common(), nameFound, signals, supporting, strong };

  const communion = assessCommunionFromText(pages.map((p) => p.text).join(" \n "));
  if (communion.status === "not-in-communion") {
    return result("communion-doubt", {
      ...base,
      negatives: ["communion"],
      detail: communion.reason,
    });
  }
  const match = pages.find((p) => p.address && !p.directory);
  if (!match) {
    if (pages.some((p) => p.directory)) {
      return result("directory-page", {
        ...base,
        negatives: ["directory"],
        detail: "the address is only on a list of many places",
      });
    }
    if (needsBrowser(first.html, pages[0]!.text)) {
      return result("needs-browser", { ...base, detail: "the site is built in the browser" });
    }
    // The site gives our street and place with another house number: the address on file
    // may be wrong (reported for the owner's address work, never confirmed). Only when the
    // site is plainly this parish's (its phone or its name in the headings), so the list
    // holds likely corrections.
    for (const p of signals.phone || signals.nameInHeadings ? pages : []) {
      const other = findAddressOnPage(p.text, place, { anyNumber: true });
      if (other) {
        return result("address-differs", {
          ...base,
          page: p.url,
          locality: other.locality,
          excerpt: other.excerpt,
          negatives: ["another-address"],
          detail: `the site gives number ${other.number} on the street on file`,
        });
      }
    }
    return result("no-address-match", {
      ...base,
      detail: "no page read shows the address on file",
    });
  }
  const found = match.address!;
  const evidence = {
    ...base,
    page: match.url,
    locality: found.locality,
    exactNumber: found.exactNumber,
    excerpt: found.excerpt,
    validators: { page: match.url, etag: match.etag, lastModified: match.lastModified },
  };
  if (needName && !nameFound) {
    return result("name-missing", {
      ...evidence,
      detail: crossSite
        ? "the website leads to another site, which shows the address but not the parish's name"
        : "a shared site shows the address but not the parish's name",
    });
  }
  if (strong < 1) {
    return result("single-signal", {
      ...evidence,
      detail:
        "the address matches, but nothing on the site tells this parish from another (no phone, name in the headings or map pin)",
    });
  }
  // A page that says this parish merged or closed may now speak for another parish.
  if (mergedOrClosed(pages.map((p) => p.text).join(" \n "), distinctiveNameWords(parish.name))) {
    return result("merged", {
      ...evidence,
      negatives: ["merged-or-closed"],
      detail: "the site says the parish has merged or closed",
    });
  }
  const named = [
    signals.phone && "phone",
    signals.nameInHeadings && "name in the headings",
    signals.diocese && "diocese",
    signals.mapMetres !== null && `map point ${signals.mapMetres} m away`,
    signals.emailDomain && "email at the site's domain",
  ].filter(Boolean);
  return result("confirmed", {
    ...evidence,
    detail:
      `house number, street and ${found.locality} (${found.source}) on ${match.url}` +
      (found.exactNumber ? "" : ` (number written ${found.number})`) +
      `; also ${named.join(", ")}`,
  });
}

/** The check recorded for a parish not read because its site refused an earlier one. */
export function notReadCheck(outcome: WebsiteOutcome, detail: string): WebsiteCheck {
  return {
    outcome,
    finalUrl: null,
    page: null,
    locality: null,
    exactNumber: null,
    nameFound: false,
    excerpt: null,
    pagesRead: 0,
    httpStatus: null,
    detail,
    signals: NO_SIGNALS,
    supporting: 0,
    strong: 0,
    negatives: [],
    validators: null,
    unchanged: false,
  };
}

/** What a website's health check found. */
export type WebsiteHealth = "healthy" | "hijacked" | "parked" | "moved-away" | "unknown" | "budget";

/**
 * Is a confirmed website still the parish's working site? One page (plus robots.txt): a
 * domain taken over by spam (`hijacked`), a parked or for-sale domain (`parked`), or a
 * redirect to another site that does not name the parish (`moved-away`) are verdicts that
 * hide a website whoever confirmed it. A site that is down, walled off or a placeholder is
 * `unknown`: never a reason to hide anything.
 */
export async function checkWebsiteHealth(
  parish: { name: string; website: string },
  fetcher: HtmlFetcher,
): Promise<{ status: WebsiteHealth; finalUrl: string | null; detail: string }> {
  if (isNotAParishSite(parish.website)) {
    return { status: "unknown", finalUrl: null, detail: "not a parish's own site" };
  }
  const first = await fetcher.fetchHtml(parish.website);
  if (!first.ok) {
    return {
      status: first.reason === "budget" ? "budget" : "unknown",
      finalUrl: first.url,
      detail: first.detail,
    };
  }
  if (first.notModified || botChallenge(first.html)) {
    return { status: "unknown", finalUrl: first.url, detail: "not read (a bot check)" };
  }
  const { body, structured } = pageTextParts(first.html);
  const text = structured ? `${body} ${structured}` : body;
  const dead = deadSiteReason(text);
  if (dead === "hijacked" || dead === "parked") {
    return {
      status: dead,
      finalUrl: first.url,
      detail:
        dead === "parked"
          ? `a parked or for-sale domain at ${hostKey(first.url)}`
          : `spam at ${hostKey(first.url)} (a taken-over domain)`,
    };
  }
  const crossSite = hostKey(first.url) !== hostKey(parish.website);
  if (
    crossSite &&
    !isNotAParishSite(first.url) &&
    !pageNamesParishLoosely(text, parish.name) &&
    !nameInHeadings(first.html, parish.name)
  ) {
    return {
      status: "moved-away",
      finalUrl: first.url,
      detail: `now leads to ${hostKey(first.url)}, which does not name the parish`,
    };
  }
  if (dead) return { status: "unknown", finalUrl: first.url, detail: "a placeholder page" };
  return { status: "healthy", finalUrl: first.url, detail: "working" };
}
