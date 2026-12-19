/**
 * Whether a parish's website answers (1.5), asked quietly, without the web view: the Parish tab
 * asks this while it waits for a site that did not answer, so that nothing on the screen changes
 * (and the screen reader is never moved) until the site is there again. Only then does the web
 * view load it.
 *
 * It keeps to the web view's own rules (policy.ts): an answer of 500 or more is no answer (the web
 * view counts it so too), and a first page that ends on a site the web view would never take in,
 * or back on http, is "blocked". Pure parts are tested in __tests__/parish-recovery.test.tsx.
 */
import { FIRST_LOAD_TIMEOUT_MS } from "./config";
import { inScope, widenScopes, type Scope } from "./policy";
import { parseUrl } from "./url";
import type { WebFailureKind } from "./memory";

/**
 * A site that has not answered in this long is not answering: as long as the web view waits for
 * a first page (1.5 review, PARISH-4: a site slow to answer on a slow line still comes back).
 */
export const PROBE_TIMEOUT_MS = FIRST_LOAD_TIMEOUT_MS;

/** How asking ended: the site is there, or why it is not ("HTTP 503", "no answer in 60 s"). */
export type ProbeAnswer =
  | { ok: true }
  | {
      ok: false;
      kind: Exclude<WebFailureKind, "offline">;
      why: string;
      /** The site itself answered (with an error, or elsewhere): the phone is online. */
      answered: boolean;
    };

/** Pure and tested: what a first page that ended at `finalUrl` means for the web view. */
export function landing(finalUrl: string, scopes: readonly Scope[]): ProbeAnswer {
  const u = parseUrl(finalUrl);
  if (!u) return { ok: true };
  if (u.protocol === "http:") {
    return {
      ok: false,
      kind: "blocked",
      why: "its https address sends it back to http",
      answered: true,
    };
  }
  if (u.protocol !== "https:" || inScope(scopes, u) || widenScopes(scopes, u.href)) {
    return { ok: true };
  }
  return {
    ok: false,
    kind: "blocked",
    why: `a start redirect to ${u.hostname} stays outside`,
    answered: true,
  };
}

/**
 * Asks the site at `url` for its first page. `signal`: the tab was hidden or the app went to the
 * back meanwhile; the answer is then null (nobody is waiting for it).
 */
export async function probeSite(
  url: string,
  scopes: readonly Scope[],
  signal?: AbortSignal,
): Promise<ProbeAnswer | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PROBE_TIMEOUT_MS);
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop);
  try {
    const res = await globalThis.fetch(url, {
      method: "GET",
      credentials: "omit",
      // The site's own answer, never a copy kept on the way.
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache", Accept: "text/html,*/*" },
      signal: controller.signal,
    });
    if (signal?.aborted) return null;
    if (res.status >= 500) {
      return { ok: false, kind: "unreachable", why: `HTTP ${res.status}`, answered: true };
    }
    return landing(res.url || url, scopes);
  } catch {
    if (signal?.aborted) return null;
    return {
      ok: false,
      kind: "unreachable",
      why: timedOut ? `no answer in ${PROBE_TIMEOUT_MS / 1000} s` : "no answer",
      answered: false,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/**
 * Pure and tested: a web view error that says the phone has no connection at all (iOS: not
 * connected, roaming turned off, no data allowed; Android: disconnected). Any other error may be
 * the site's.
 */
export function notConnectedError(e: { code?: unknown; domain?: unknown; description?: unknown }) {
  if (e.domain === "NSURLErrorDomain" && [-1009, -1018, -1020].includes(Number(e.code))) {
    return true;
  }
  return typeof e.description === "string" && e.description.includes("ERR_INTERNET_DISCONNECTED");
}

/**
 * Pure and tested: what kind of failure it was, once the site has been tried. One the site answered
 * stays the site's; one without any answer is "offline" when the error says the phone has no
 * connection, or the phone says so too (asked only then: its word alone never stops the site
 * from being tried).
 */
export function failureKind(
  failure: { kind: WebFailureKind; answered: boolean; notConnected?: boolean },
  phoneOnline: boolean,
): WebFailureKind {
  if (failure.kind !== "unreachable" || failure.answered) return failure.kind;
  return failure.notConnected || !phoneOnline ? "offline" : "unreachable";
}
