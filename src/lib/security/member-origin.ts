/**
 * The Origin check (CSRF) for the website's cookie-authenticated writes, run by the
 * middleware before any route sees the request (discovery S7: only the admin surface
 * checked it, so a hostile page could sign a visitor in or out, or post to their
 * journal, favorites or settings, riding the SameSite=Lax cookie on a top-level form).
 *
 * A state-changing request to a member or public write route must come from the site's
 * own pages: an Origin (or, failing that, a Referer) among the trusted origins
 * (getTrustedOrigins: the canonical origins in production). Edge-safe: headers only.
 *
 * Not covered here, by design: /api/v1 (the apps' bearer tokens, never cookies),
 * /api/internal/{revalidate,cleanup} (machine callers with their own secret), and
 * /api/admin, which gateAdminApiCall already checks.
 */
import type { NextRequest } from "next/server";

import { evaluateCsrf } from "./csrf";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Path prefixes of the cookie-authenticated (and public) write routes. */
export const MEMBER_WRITE_PREFIXES = [
  "/api/auth/",
  "/api/account/",
  "/api/profile",
  "/api/saved/",
  "/api/journal",
  "/api/goals",
  "/api/milestones",
  "/api/settings/",
  "/api/internal/security-event",
  "/api/admin/login",
  // Signed-out admin forms: a forgotten password, and the password an emailed link sets.
  "/api/admin/password/",
  // The Give page's gift requests (src/app/api/give): only this site's own pages start one.
  "/api/give/",
] as const;

export function isMemberWrite(method: string, pathname: string): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  return MEMBER_WRITE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * A production server answering on a loopback address (the browser tests run the real
 * standalone server at http://127.0.0.1) trusts its own loopback origin too. Safe: a
 * victim's browser on the real site sends Host etviafidei.com, never a loopback one.
 */
function sameLoopbackOrigin(req: NextRequest, sent: string): boolean {
  try {
    const url = new URL(sent);
    const host = req.headers.get("host") ?? "";
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    return loopback && url.host === host;
  } catch {
    return false;
  }
}

/** Null when the request may proceed; otherwise the reason it was refused. */
export function memberOriginRefusal(req: NextRequest): "missing_origin" | "cross_origin" | null {
  if (!isMemberWrite(req.method, req.nextUrl.pathname)) return null;
  const decision = evaluateCsrf(req);
  if (decision.ok) return null;
  const sent = req.headers.get("origin") ?? req.headers.get("referer");
  if (sent && sameLoopbackOrigin(req, sent)) return null;
  return decision.reason;
}
