/**
 * What the Parish tab shows for the chosen parish (DESIGN-1.1 §6.1), from its page's answer:
 *
 * - web (B): the parish's own site in the locked web view;
 * - none (C): no website is listed; unknown: the server does not send websites yet (§6.6:
 *   the card alone, no sentence);
 * - cantShow (D): an http-only site, a first load that failed, or the web view turned off
 *   (PARISH_WEB_IN_APP): Open website, in the browser;
 * - elsewhere (D′): the "website" is a social page, a link page, a shortener, a giving host
 *   or a site builder's root: it opens in the browser;
 * - offline (E): no network: the card from this device's copy and the offline notice.
 *
 * Pure and tested (__tests__/profile-parish.test.tsx).
 */
import type { ParishBody } from "@/api/types";
import { siteScope, startUrl, type Scope } from "./web/policy";
import { displayHost, parseUrl } from "./web/url";

export type ParishWebState =
  | { kind: "loading" }
  | { kind: "offline" }
  | { kind: "unknown" }
  | { kind: "none" }
  | { kind: "cantShow"; url: string; host: string }
  | { kind: "elsewhere"; url: string; host: string }
  | { kind: "web"; url: string; host: string; scope: Scope };

export function parishWebState(input: {
  body: Pick<ParishBody, "website"> | null;
  loading: boolean;
  online: boolean;
  /** The site's first load failed (or timed out) in this visit. */
  failed: boolean;
  /** PARISH_WEB_IN_APP (src/parish/web/config.ts). */
  inApp: boolean;
}): ParishWebState {
  if (!input.online) return { kind: "offline" };
  const body = input.body;
  if (!body) return input.loading ? { kind: "loading" } : { kind: "unknown" };
  if (body.website === undefined) return { kind: "unknown" };
  const w = body.website;
  if (!w || typeof w.url !== "string") return { kind: "none" };
  const parsed = parseUrl(w.url);
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    return { kind: "none" };
  }
  const host = displayHost(parsed.hostname);
  const scope = siteScope(w.url);
  if (!scope) return { kind: "elsewhere", url: parsed.href, host };
  const start = startUrl(w.url);
  if (!w.secure || parsed.protocol !== "https:" || !input.inApp || input.failed || !start) {
    return { kind: "cantShow", url: parsed.href, host };
  }
  return { kind: "web", url: start, host, scope };
}
