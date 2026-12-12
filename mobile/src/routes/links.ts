import type { ItemType } from "@/api/types";

/**
 * The website's paths and the app's routes are the same (/prayers/<slug>, …), so a shared
 * link, a notification and the app's own navigation all use one address.
 */

/** Website path segment → the item types that live under it (in the order to try). */
export const SEGMENT_TYPES: Record<string, ItemType[]> = {
  prayers: ["prayer"],
  saints: ["saint"],
  "our-lady": ["marian-title", "apparition"],
  devotions: ["devotion"],
  novenas: ["novena"],
  guides: ["guide"],
  sacraments: ["sacrament"],
  "spiritual-life": ["spiritual-practice"],
  "liturgy-history": ["church-document", "liturgical"],
  popes: ["pope"],
  doctors: ["doctor"],
  rites: ["rite"],
  parishes: ["parish"],
};

const TYPE_SEGMENT: Partial<Record<ItemType, string>> = Object.fromEntries(
  Object.entries(SEGMENT_TYPES).flatMap(([segment, types]) => types.map((t) => [t, segment])),
);

/** The app route (and website path) of an item; null for types without a page of their own. */
export function pathForItem(item: { type: ItemType; slug: string; title?: string }): string | null {
  const segment = TYPE_SEGMENT[item.type];
  if (!segment) return null;
  const path = `/${segment}/${encodeURIComponent(item.slug)}`;
  // The row's title goes along (in-app only: incoming links drop queries) so the page is
  // named the moment it opens, before or without its own answer.
  const title = item.title?.trim().slice(0, TITLE_MAX);
  return title ? `${path}?title=${encodeURIComponent(title)}` : path;
}

/** The longest title a list hands to the page it opens. */
export const TITLE_MAX = 200;

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const ID = /^[a-z0-9_-]{1,64}$/i;
/** A "Verify email" link's token (the server's are 43 base64url characters; it takes 20-256). */
export const VERIFY_TOKEN = /^[A-Za-z0-9_-]{20,256}$/;
const ITEM_ID = /^[a-z0-9]{8,64}$/i;
const HOSTS = new Set(["etviafidei.com", "www.etviafidei.com"]);

/**
 * Turns any incoming link (https://etviafidei.com/…, viafidei://…, or a path) into an app
 * route. Only known shapes pass; queries and fragments are dropped; anything else opens
 * the Explore main page, so a crafted link can never reach a screen with arbitrary
 * parameters. 1.2: the website's sections open the app's section pages (/prayers →
 * /explore/prayers), its parish directory the parish list (/parishes), its liturgical
 * calendar and readings the calendar. 1.4: its Profile pages and its legal pages open the app's
 * own, and the account pages' old addresses where those pages are now. A reminder's own path (a
 * notification, never a web link) keeps its `session` (1.2 contract: the page shows Back and
 * Complete).
 */
const HOUR_KEYS = new Set([
  "office-of-readings",
  "morning",
  "midmorning",
  "midday",
  "midafternoon",
  "evening",
  "night",
]);

/** A reminder's id as the scheduler writes it (letters, digits, - and _). */
const SESSION_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Website paths (one segment) that are app pages of the same name. */
const SAME_NAME = new Set([
  "calendar",
  "parish",
  "profile",
  "my-content",
  "favorites",
  "downloads",
  "support",
  "sources",
]);

/** The tabs' first pages: a link to one opens the tab itself (never with a session). */
const TAB_ROOT_PATHS = new Set(["/", "/parish", "/my-content", "/profile"]);

/**
 * Profile's pages (1.4). The website's Profile uses the same addresses for its settings, goals
 * and milestones.
 */
const PROFILE_PAGES = new Set([
  "settings",
  "settings/name",
  "settings/password",
  "settings/email",
  "account",
  "account/delete",
  "account/privacy",
  "account/terms",
  "goals",
  "goals/new",
  "milestones",
  "milestones/new",
]);

/** The website's Profile pages that are somewhere else in the app. */
const WEBSITE_PROFILE_PAGES: ReadonlyMap<string, string> = new Map([
  // The finished goals are the Goals page with Completed chosen.
  ["goals/completed", "/profile/goals?list=completed"],
  ["favorites", "/favorites"],
  ["journal", "/saved/journals"],
]);

/** The account pages' addresses up to 1.3 (/account/name, …), and where each page is now. */
const OLD_ACCOUNT_PAGES: ReadonlyMap<string, string> = new Map([
  ["", "/profile"],
  ["name", "/profile/settings/name"],
  ["password", "/profile/settings/password"],
  ["verify-email", "/profile/settings/email"],
  ["delete", "/profile/account/delete"],
  ["agreement-text", "/profile/account/terms"],
]);

/** The website's legal pages: the app has its own, under Account management. */
const LEGAL_PAGES: ReadonlyMap<string, string> = new Map([
  ["terms", "/profile/account/terms"],
  ["agreement", "/profile/account/terms"],
  ["privacy", "/profile/account/privacy"],
  ["account-deletion", "/profile/account"],
]);

/** A page of Profile's (its address without "/profile/"); one it does not have is Profile itself. */
function profilePage(parts: readonly string[]): string {
  const page = parts.join("/");
  if (PROFILE_PAGES.has(page)) return `/profile/${page}`;
  const elsewhere = WEBSITE_PROFILE_PAGES.get(page);
  if (elsewhere) return elsewhere;
  // One goal (by its id), and changing it.
  const [area, id = "", edit] = parts;
  const oneGoal = area === "goals" && ID.test(id) && id !== "new" && id !== "completed";
  if (oneGoal && (parts.length === 2 || (parts.length === 3 && edit === "edit"))) {
    return `/profile/${page}`;
  }
  return "/profile";
}

export function routeForIncoming(input: string): string {
  const route = routeOf(input);
  // A notification's path (no scheme) may name the reminder it is for; a web link never does.
  // Only the pages a prayer is prayed from have a session: not a tab's first page, nor the
  // pages of Profile and Saved.
  if (
    TAB_ROOT_PATHS.has(route) ||
    /^\/(profile|saved)\//.test(route) ||
    /^[a-z][a-z0-9+.-]*:/i.test(input.trim())
  ) {
    return route;
  }
  const query = input.includes("?") ? input.slice(input.indexOf("?") + 1).split("#")[0]! : "";
  const pair = query.split("&").find((p) => p.startsWith("session="));
  const id = pair ? safeDecode(pair.slice(8)) : "";
  if (!SESSION_ID.test(id)) return route;
  return `${route}${route.includes("?") ? "&" : "?"}session=${id}`;
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return "";
  }
}

function routeOf(input: string): string {
  let path = input.trim();
  const m = path.match(/^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(.*)$/i);
  if (m) {
    const [, scheme, host, rest] = m;
    if (/^https?$/i.test(scheme)) {
      if (!HOSTS.has(host.toLowerCase())) return "/";
      path = rest;
    } else if (scheme.toLowerCase() === "viafidei") {
      path = `/${host}${rest}`;
    } else {
      return "/";
    }
  }
  const query = path.includes("?") ? path.slice(path.indexOf("?") + 1).split("#")[0] : "";
  path = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  const [first, second] = parts;
  if (first === "saints" && second === "today") return "/";
  if (first === "profile" && second !== undefined) return profilePage(parts.slice(1));
  if (first === "account") return OLD_ACCOUNT_PAGES.get(parts.slice(1).join("/")) ?? "/";
  if (parts.length === 1) {
    if (first === "search") {
      // The one query kept: a search phrase (plain text, at most 100 characters).
      let q = "";
      const pair = query.split("&").find((p) => p.startsWith("q="));
      try {
        q = decodeURIComponent((pair ?? "").slice(2).replace(/\+/g, " "))
          .trim()
          .slice(0, 100);
      } catch {
        q = "";
      }
      return q ? `/search?q=${encodeURIComponent(q)}` : "/search";
    }
    if (SAME_NAME.has(first)) return `/${first}`;
    const legal = LEGAL_PAGES.get(first);
    if (legal) return legal;
    // 1.1's Reminders page: since 1.2 the prayers you pray and their reminders are My Content.
    if (first === "reminders") return "/my-content";
    if (first === "prayers") return "/explore/prayers";
    if (first === "verify-email") {
      // The verification email's "Verify email" link (docs/api-v1.md §7.6): its token is the
      // one query kept. Without one, the screen offers the code (signed in) or opens Today.
      let token = "";
      const pair = query.split("&").find((p) => p.startsWith("token="));
      try {
        token = decodeURIComponent((pair ?? "").slice(6));
      } catch {
        token = "";
      }
      return VERIFY_TOKEN.test(token) ? `/verify-email?token=${token}` : "/verify-email";
    }
    if (first === "liturgical-calendar") return "/calendar";
    if (first === "parishes") return "/parishes";
    if (SECTION_PATHS.has(first)) return `/explore/${first}`;
    return "/";
  }
  // The website's readings page: the day's readings are on the app's calendar.
  if (parts.length === 2 && first === "liturgy" && second === "readings") return "/calendar";
  if (parts.length === 2 && first === "i" && ID.test(second)) return `/i/${second}`;
  // The website's /sources/for/<id> (one page's sources), by the item's stable id.
  if (parts.length === 3 && first === "sources" && second === "for" && ITEM_ID.test(parts[2]!))
    return `/sources/for/${parts[2]}`;
  if (parts.length === 2 && first === "hours" && HOUR_KEYS.has(second)) return `/hours/${second}`;
  if (
    parts.length === 2 &&
    first === "explore" &&
    (SECTION_PATHS.has(second) || second === "prayers")
  )
    return `/explore/${second}`;
  if (parts.length === 2 && Object.keys(SEGMENT_TYPES).includes(first) && SLUG.test(second))
    return `/${first}/${second.toLowerCase()}`;
  return "/";
}

/**
 * Pure and tested: the app's own page for a link that came with the content, or null where it has
 * none (a kind of page the website was given after this version): then the browser opens it.
 */
export function pageForLink(url: string): string | null {
  const route = routeForIncoming(url);
  return route === "/" ? null : route;
}

/** An address of the website's own: the site, then its path, query and fragment. */
const OWN_PAGE = /^(https:\/\/(?:www\.)?etviafidei\.com)(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i;

/**
 * Pure and tested: an address as the app hands it to the browser. A page of etviafidei.com takes
 * `app=1`, by which the website leaves out what the apps never show (isAppContext in the
 * website's src/middleware.ts); any other address goes as it is. No page of the app leads to the
 * website: this is for an address that comes with the content, or from a parish's own site.
 */
export function asTheAppOpens(url: string): string {
  const [, site, path = "/", query = "", fragment = ""] = OWN_PAGE.exec(url) ?? [];
  if (!site || /^\?app=1(?:&|$)/.test(query)) return url;
  // First in the query: the website reads the first `app` it finds.
  return `${site}${path}?app=1${query.length > 1 ? `&${query.slice(1)}` : ""}${fragment}`;
}

/**
 * Opens a web page outside the app (an official text, Maps, a licence). Only https and http (a
 * few official texts have no other address), so a stored or received address can never start
 * another app's scheme or a script.
 */
export function openExternal(url: string | null | undefined): boolean {
  if (!url || !/^https?:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(url)) return false;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Linking } = require("react-native") as typeof import("react-native");
  void Linking.openURL(asTheAppOpens(url)).catch(() => undefined);
  return true;
}

/** Website section paths (/litanies, /saints, …) that open the app's list of that section. */
export const SECTION_PATHS = new Set([
  "litanies",
  "saints",
  "our-lady",
  "doctors",
  "popes",
  "sacraments",
  "spiritual-life",
  "guides",
  "liturgy",
  "rites",
  "history",
  "church-documents",
  "devotions",
  "novenas",
]);
