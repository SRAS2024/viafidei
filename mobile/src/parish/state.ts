/**
 * What the Parish tab shows for the chosen parish (DESIGN-1.1 §6.1), from its page's answer:
 *
 * - web (B): the parish's own site in the locked web view;
 * - none (C): no website is listed; unknown: the server does not send websites yet (§6.6:
 *   the card alone, no sentence);
 * - cantShow (D): an http-only site, a first page the app's own rules refuse (it went to a
 *   site that is never shown here, or back to http), or the web view turned off
 *   (PARISH_WEB_IN_APP): Open website, in the browser;
 * - elsewhere (D′): the "website" is a social page, a link page, a shortener, a giving host
 *   or a site builder's root: it opens in the browser;
 * - waiting (1.5): the site did not answer (an error, a 5xx, nothing in a minute): the card,
 *   why, Open website and Try again, while it is tried again by itself;
 * - offline (E): the site was tried and the phone has no connection: the card and the offline
 *   notice, while it is tried again by itself. With `url: null`: nothing of the parish's page is
 *   on this phone and asking for it got no answer at all, so there is no site to try yet; the
 *   page is asked for again by itself.
 *
 * 1.5: the phone's own word that it is offline never stops the site from being tried (on some
 * networks it says so wrongly); a site that showed on this phone within the last 30 days
 * (memory.ts) shows before the parish's page has answered, and a refusal of its first page is
 * taken for a passing one (waiting), not for good (cantShow).
 *
 * Pure and tested (__tests__/profile-parish.test.tsx, __tests__/parish-recovery.test.tsx).
 */
import type { ParishBody } from "@/api/types";
import type { WebFailureKind } from "./web/memory";
import { siteScope, startUrl, type Scope } from "./web/policy";
import { displayHost, parseUrl } from "./web/url";

type Site = { url: string; host: string; scope: Scope };

export type ParishWebState =
  | { kind: "loading" }
  | { kind: "unknown" }
  | { kind: "none" }
  | { kind: "cantShow"; url: string; host: string }
  | { kind: "elsewhere"; url: string; host: string }
  | ({ kind: "waiting" } & Site)
  | ({ kind: "offline" } & Site)
  | { kind: "offline"; url: null }
  | ({ kind: "web" } & Site);

/** Pure and tested: the site an address keeps to, as one key (two addresses of one site agree). */
export function siteKey(scope: Scope): string {
  return `${scope.exact ? "=" : "~"}${scope.root}${scope.pathPrefix}`;
}

/** Pure and tested: both addresses are of the same site, as the Parish tab keeps to it. */
export function sameSite(a: string, b: string): boolean {
  const one = siteScope(a);
  const two = siteScope(b);
  return Boolean(one && two && siteKey(one) === siteKey(two));
}

export function parishWebState(input: {
  body: Pick<ParishBody, "website"> | null;
  loading: boolean;
  /**
   * How the last try of a site ended in this visit, if it failed: `site` is its siteKey, and a
   * failure of another site (the parish's website has changed meanwhile) counts for nothing.
   */
  failure: { kind: WebFailureKind; site: string } | null;
  /** The site that showed on this phone for this parish in the last 30 days (memory.ts). */
  trusted: string | null;
  /** The parish's page, asked for, got no answer at all (and there is no copy of it here). */
  pageOffline?: boolean;
  /** PARISH_WEB_IN_APP (src/parish/web/config.ts). */
  inApp: boolean;
}): ParishWebState {
  const { body, trusted } = input;
  // The parish's page has not answered (or answers as a server from before websites): the
  // site that showed here lately stands for it until it does. Its answer of none wins.
  const w =
    body && body.website !== undefined
      ? body.website
      : trusted
        ? { url: trusted, secure: true }
        : undefined;
  if (w === undefined) {
    if (!body && input.pageOffline) return { kind: "offline", url: null };
    return !body && input.loading ? { kind: "loading" } : { kind: "unknown" };
  }
  if (!w || typeof w.url !== "string") return { kind: "none" };
  const parsed = parseUrl(w.url);
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    return { kind: "none" };
  }
  const host = displayHost(parsed.hostname);
  const scope = siteScope(w.url);
  if (!scope) return { kind: "elsewhere", url: parsed.href, host };
  const start = startUrl(w.url);
  if (!w.secure || parsed.protocol !== "https:" || !input.inApp || !start) {
    return { kind: "cantShow", url: parsed.href, host };
  }
  const site = { url: start, host, scope };
  const failure = input.failure?.site === siteKey(scope) ? input.failure : null;
  switch (failure?.kind) {
    case undefined:
      return { kind: "web", ...site };
    case "offline":
      return { kind: "offline", ...site };
    case "unreachable":
      return { kind: "waiting", ...site };
    case "blocked":
      return trusted && sameSite(trusted, start)
        ? { kind: "waiting", ...site }
        : { kind: "cantShow", url: parsed.href, host };
  }
}
