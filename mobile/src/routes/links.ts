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
export function pathForItem(item: { type: ItemType; slug: string }): string | null {
  const segment = TYPE_SEGMENT[item.type];
  return segment ? `/${segment}/${encodeURIComponent(item.slug)}` : null;
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
const ID = /^[a-z0-9_-]{1,64}$/i;
const HOSTS = new Set(["etviafidei.com", "www.etviafidei.com"]);

/**
 * Turns any incoming link (https://etviafidei.com/…, viafidei://…, or a path) into an app
 * route. Only known shapes pass; queries and fragments are dropped; anything else opens
 * Today, so a crafted link can never reach a screen with arbitrary parameters.
 */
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
  path = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return "/";
  const [first, second] = parts;
  if (first === "saints" && second === "today") return "/";
  if (parts.length === 1) {
    if (["search", "calendar", "parish", "profile", "prayers"].includes(first)) return `/${first}`;
    if (first === "liturgical-calendar") return "/calendar";
    return "/";
  }
  if (parts.length === 2 && first === "i" && ID.test(second)) return `/i/${second}`;
  if (parts.length === 2 && first in SEGMENT_TYPES && SLUG.test(second))
    return `/${first}/${second.toLowerCase()}`;
  return "/";
}
