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
 * Today, so a crafted link can never reach a screen with arbitrary parameters.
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

export function routeForIncoming(input: string): string {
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
    if (
      [
        "calendar",
        "parish",
        "profile",
        "prayers",
        "favorites",
        "reminders",
        "downloads",
        "support",
        "sources",
      ].includes(first)
    )
      return `/${first}`;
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
    if (first === "parishes") return "/parish";
    if (SECTION_PATHS.has(first)) return `/explore/${first}`;
    return "/";
  }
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
  if (parts.length === 2 && first in SEGMENT_TYPES && SLUG.test(second))
    return `/${first}/${second.toLowerCase()}`;
  return "/";
}

/** The Agreement on the website: opened there when the app could not load it (offline). */
export const AGREEMENT_URL = "https://etviafidei.com/agreement";

/**
 * Opens a web page outside the app (an official text, Maps, a licence). Only https, so a
 * stored or received address can never start another app's scheme or a script.
 */
export function openExternal(url: string | null | undefined): boolean {
  if (!url || !/^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(url)) return false;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Linking } = require("react-native") as typeof import("react-native");
  void Linking.openURL(url).catch(() => undefined);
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
