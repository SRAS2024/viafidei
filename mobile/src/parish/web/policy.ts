/**
 * What the parish web view may load (DESIGN-1.1 §6.4). The Parish tab shows the chosen
 * parish's own website, locked to that site: its registrable domain (an exact host on a site
 * builder; the site's two-segment prefix on sites.google.com), https only. Every other site,
 * every giving page, downloads, email and phone links open outside the app, and only when a
 * person started them: nothing opens another app by itself.
 *
 * Pure and tested (__tests__/parish-policy.test.ts, at least 80 cases). ParishWebView calls
 * `decide` for every load and for the page guard's messages.
 */
import { getDomain } from "tldts";

import { isGiving, isGivingHost } from "./giving";
import { isNeverEmbed, platformOf } from "./hosts";
import { parseUrl, type ParsedUrl } from "./url";

/** The site a load may stay inside. `exact`: that host (and its www.) only. */
export type Scope = { root: string; exact: boolean; pathPrefix: string };

/**
 * Pure: the scope of a parish's website, or null when it never opens in the app (state D′):
 * not http(s), a social or link page, a shortener, a giving host, or a site builder's root.
 */
export function siteScope(websiteUrl: string): Scope | null {
  const u = parseUrl(websiteUrl);
  if (!u || (u.protocol !== "https:" && u.protocol !== "http:")) return null;
  const host = u.hostname.replace(/^www\./, "");
  if (!host || /^\[|^\d+(\.\d+){3}$/.test(host)) return null;
  const platform = platformOf(host);
  if (platform === "sites.google.com") {
    if (host !== platform) return null;
    const segments = u.pathname.split("/").filter(Boolean);
    if (segments.length < 2) return null;
    return {
      root: platform,
      exact: true,
      pathPrefix: `/${segments[0]}/${segments[1]}`,
    };
  }
  if (platform) return host === platform ? null : { root: host, exact: true, pathPrefix: "" };
  if (isNeverEmbed(host) || isGivingHost(host)) return null;
  const domain = getDomain(host, { allowPrivateDomains: true });
  return { root: domain ?? host, exact: false, pathPrefix: "" };
}

function hostMatches(s: Scope, hostname: string): boolean {
  return s.exact
    ? hostname === s.root || hostname === `www.${s.root}`
    : hostname === s.root || hostname.endsWith(`.${s.root}`);
}

/** Pure: `u` is inside one of `scopes`. */
export function inScope(scopes: readonly Scope[], u: Pick<ParsedUrl, "hostname" | "pathname">) {
  return scopes.some((s) => {
    const host = hostMatches(s, u.hostname);
    if (!host || !s.pathPrefix) return host;
    return u.pathname === s.pathPrefix || u.pathname.startsWith(`${s.pathPrefix}/`);
  });
}

/**
 * Pure: the host belongs to one of `scopes`, whatever the path (a message from a frame
 * carries only its origin on Android; a sites.google.com site is then that host).
 */
export function hostInScope(scopes: readonly Scope[], hostname: string): boolean {
  return scopes.some((s) => hostMatches(s, hostname));
}

/**
 * Pure: an address the page guard may ask the app to open outside (a form that leaves the
 * site, a download link): the web, or Mail, Phone, Messages, FaceTime and Maps. Never a
 * script or file address, and never another app's own link.
 */
export function openableOutside(url: string): boolean {
  const u = parseUrl(url);
  if (!u || REFUSED_SCHEMES.has(u.protocol)) return false;
  return u.protocol === "https:" || u.protocol === "http:" || SYSTEM_SCHEMES.has(u.protocol);
}

/** A load as the web view reports it (`isTopFrame` and `hasGesture` on Android: the patch). */
export type LoadRequest = {
  url: string;
  isTopFrame?: boolean;
  navigationType?: string;
  hasGesture?: boolean;
};

export type DecideContext = {
  now: number;
  /** When the page guard last reported a tap or key press (0: never). */
  lastGestureAt: number;
  /** The first page has finished loading (start redirects are over). */
  loadedOnce: boolean;
  platform: "ios" | "android";
};

/** How long after a tap a load still counts as the person's (the page guard's record). */
export const GESTURE_WINDOW_MS = 1000;

/** Pure: the platform itself says a person started this load (a tap or a form). */
function platformInitiated(req: LoadRequest): boolean {
  return (
    req.navigationType === "click" || req.navigationType === "formsubmit" || req.hasGesture === true
  );
}

/** Pure: a person started this load (only such a load may open another app). */
export function userInitiated(req: LoadRequest, ctx: DecideContext): boolean {
  return (
    platformInitiated(req) ||
    (ctx.lastGestureAt > 0 && ctx.now - ctx.lastGestureAt <= GESTURE_WINDOW_MS)
  );
}

const DOWNLOAD_EXTENSIONS = [
  "zip",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "rtf",
  "ics",
  "vcf",
  "apk",
  "dmg",
  "exe",
  "pkg",
  "mp3",
  "m4a",
  "wav",
  "mp4",
  "mov",
] as const;

/**
 * Pure: a file to download, never shown in the app. A PDF (a bulletin) is shown on iOS when
 * it is on the parish's site; Android's WebView cannot show one, so there it opens outside.
 */
export function isFileDownload(u: Pick<ParsedUrl, "pathname">, platform: "ios" | "android") {
  const m = /\.([a-z0-9]{2,5})$/i.exec(u.pathname);
  if (!m) return false;
  const ext = m[1].toLowerCase();
  return (
    (DOWNLOAD_EXTENSIONS as readonly string[]).includes(ext) ||
    (ext === "pdf" && platform === "android")
  );
}

/** Schemes whose apps the system names itself (Mail, Phone, Messages, FaceTime, Maps). */
export const SYSTEM_SCHEMES: ReadonlySet<string> = new Set([
  "mailto:",
  "tel:",
  "sms:",
  "facetime:",
  "facetime-audio:",
  "maps:",
  "geo:",
]);
/** Never loaded and never handed to another app. */
const REFUSED_SCHEMES = new Set(["javascript:", "vbscript:", "file:", "content:"]);

/**
 * The decision: "allow" loads in place; "block" does nothing; `outside` opens that address
 * outside the app; `upgrade` loads the https address instead of the http one (once per
 * address); `widen` is a start redirect to another site (widenScopes decides).
 */
export type Decision =
  "allow" | "block" | { outside: string } | { upgrade: string } | { widen: string };

/** Pure: an Android `intent:` address's https fallback (S.browser_fallback_url), or null. */
export function intentFallback(url: string): string | null {
  const at = url.indexOf("#Intent;");
  if (at === -1) return null;
  for (const part of url.slice(at + 8).split(";")) {
    if (!part.startsWith("S.browser_fallback_url=")) continue;
    let value = part.slice("S.browser_fallback_url=".length);
    try {
      value = decodeURIComponent(value);
    } catch {
      return null;
    }
    const u = parseUrl(value);
    return u && u.protocol === "https:" ? u.href : null;
  }
  return null;
}

/**
 * Pure: what happens to one load (DESIGN-1.1 §6.4). A frame inside the page is judged by the
 * platform's own signal only: the page guard's tap record (a second after any tap on the
 * page) says nothing about what a frame loads, so a giving or download widget that starts
 * loading just after a tap never opens anything by itself.
 */
export function decide(req: LoadRequest, scopes: readonly Scope[], ctx: DecideContext): Decision {
  const u = parseUrl(req.url);
  if (!u) return "block";
  const top = req.isTopFrame ?? true;
  const mine = top ? userInitiated(req, ctx) : platformInitiated(req);
  const out = (href: string): Decision => (mine ? { outside: href } : "block");
  if (REFUSED_SCHEMES.has(u.protocol)) return "block";
  switch (u.protocol) {
    case "about:":
    case "data:":
    case "blob:":
      return top ? "block" : "allow";
    case "intent:": {
      const fallback = intentFallback(u.href);
      return fallback ? out(fallback) : "block";
    }
    case "http:":
      if (top && inScope(scopes, u) && !isGiving(u)) {
        return { upgrade: `https:${u.href.slice(u.href.indexOf(":") + 1)}` };
      }
      // Never mixed content: an http frame is refused; a tapped http link opens outside.
      return top ? out(u.href) : "block";
    case "https:":
      break;
    default:
      // Mail, phone, messages, maps and any other app's link: only when tapped (openOutside
      // hands another app's link over only when the system says it can be opened).
      return out(u.href);
  }
  if (!top) {
    // A giving frame is never shown and never opens anything (the guard removes it too).
    if (isGiving(u)) return "block";
    if (isFileDownload(u, ctx.platform)) return out(u.href);
    // A frame inside the page (a livestream, a map, a calendar) loads in place; a link tapped
    // inside it that leaves the parish's site opens outside.
    if (mine && !inScope(scopes, u)) return { outside: u.href };
    return "allow";
  }
  if (isGiving(u)) return out(u.href);
  if (isFileDownload(u, ctx.platform)) return out(u.href);
  if (inScope(scopes, u)) return "allow";
  if (!ctx.loadedOnce && !mine) return { widen: u.href };
  return out(u.href);
}

/** At most this many start redirects widen the scope; a further one shows "can't show". */
export const MAX_WIDENINGS = 3;

/**
 * Pure: a start redirect (before the first page loaded, nobody tapped) to `url`: the scopes
 * with that site added, or null when it must not widen (a never-embed, giving or platform
 * root host, google.com, or a fourth hop): the tab then shows state D (Open website).
 */
export function widenScopes(scopes: readonly Scope[], url: string): Scope[] | null {
  if (scopes.length > MAX_WIDENINGS) return null;
  const next = siteScope(url);
  if (!next) return null;
  const u = parseUrl(url);
  if (!u || u.protocol !== "https:" || isGiving(u)) return null;
  return [...scopes, next];
}

/** Pure: the address a parish website opens at: its own https address (http upgraded). */
export function startUrl(websiteUrl: string): string | null {
  const u = parseUrl(websiteUrl);
  if (!u) return null;
  if (u.protocol === "https:") return u.href;
  if (u.protocol === "http:") return `https:${u.href.slice(u.href.indexOf(":") + 1)}`;
  return null;
}
