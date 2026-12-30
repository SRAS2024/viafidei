import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_ID_HEADER, ensureRequestId } from "@/lib/observability";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { appConfig } from "@/lib/config";
import { memberOriginRefusal } from "@/lib/security/member-origin";
import { isDownloadPath, storeRedirectFor } from "@/lib/download";
import { GIVE_PATHS, isGivePath } from "@/lib/give/paths";

/**
 * Server-issued device-credential cookie. Long opaque random string,
 * HTTP-only + same-site=Lax. The raw value never leaves the browser,
 * and only the HMAC fingerprint of this value is stored anywhere on
 * the server (SecurityEvent.deviceCredentialHash,
 * BannedDevice.deviceCredentialHash, Session.deviceCredentialHash).
 *
 * Set by middleware on first request so a session-less visitor still
 * has a stable identifier the ban link can target.
 */
export const DEVICE_CREDENTIAL_COOKIE = "vf_dev_id";
const DEVICE_CREDENTIAL_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year

function ensureDeviceCredentialCookie(req: NextRequest, res: NextResponse): void {
  const existing = req.cookies.get(DEVICE_CREDENTIAL_COOKIE);
  if (existing && existing.value && existing.value.length >= 32) return;
  // Edge-safe random. Two UUIDv4s (32 hex chars each) -> 64 hex string.
  const value = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
  res.cookies.set({
    name: DEVICE_CREDENTIAL_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEVICE_CREDENTIAL_MAX_AGE_S,
  });
}

// Paths under /admin that should NOT require an admin session — the login page
// itself, and the login/logout API endpoints that the form posts to.
const ADMIN_PUBLIC_PATHS = new Set([
  "/admin/login",
  "/admin/forgot-password",
  "/api/admin/login",
  "/api/admin/logout",
  "/api/admin/password/forgot",
  "/api/admin/password/set",
]);
/** An emailed link: /admin/set-password/<token>. The token is the proof, and there is no session yet. */
const ADMIN_SET_PASSWORD_PATH = /^\/admin\/set-password\/[^/]+$/;

function isProtectedAdminPath(pathname: string): boolean {
  if (!pathname.startsWith("/admin") && !pathname.startsWith("/api/admin")) return false;
  if (ADMIN_PUBLIC_PATHS.has(pathname) || ADMIN_SET_PASSWORD_PATH.test(pathname)) return false;
  return true;
}

/**
 * Inlined here (instead of imported from @/lib/security/request) so the
 * middleware bundle stays edge-runtime clean — the helper file imports
 * NextResponse for its non-middleware redirectTo() helper, which is also
 * edge-safe but keeping the middleware self-contained avoids future
 * accidental imports from request.ts that could drag in node-only deps.
 *
 * Same logic as `getPublicOrigin` in @/lib/security/request: prefer the
 * proxy-supplied X-Forwarded-Host / X-Forwarded-Proto, fall back to the
 * Host header, never echo a local-bind hostname (0.0.0.0:8080,
 * 127.0.0.1:3000, localhost) — Safari rejects port 8080 over HTTPS with
 * "Not allowed to use restricted network port", which surfaces as the
 * mysterious "no access to the port" error users see otherwise.
 */
function isLocalBindHost(host: string): boolean {
  const lower = host.toLowerCase().split(":")[0];
  return lower === "0.0.0.0" || lower === "127.0.0.1" || lower === "localhost" || lower === "::1";
}

function stripUpstreamPort(host: string, proto: string): string {
  if (proto !== "https") return host;
  if (host.endsWith("]")) return host;
  const portIdx = host.lastIndexOf(":");
  if (portIdx <= 0) return host;
  const port = host.slice(portIdx + 1);
  if (port === "443") return host;
  return host.slice(0, portIdx);
}

/**
 * Hosts this deployment serves in production, taken from the hard-coded
 * canonical / app URLs in src/lib/config.ts. Mirrors CANONICAL_ORIGINS in
 * @/lib/security/request; kept as its own copy so the middleware bundle
 * stays edge-runtime clean (config.ts is a dependency-free literal).
 *
 * WHY: without this, a forged X-Forwarded-Host decides where the /admin
 * login redirect points, which is an open redirect — the victim lands on
 * the attacker's copy of the login page with the URL bar showing a
 * redirect that started on the real site.
 */
const CANONICAL_HOSTNAMES: ReadonlySet<string> = (() => {
  const names = new Set<string>();
  for (const raw of [appConfig.canonicalUrl, appConfig.appUrl]) {
    try {
      const url = new URL(raw);
      names.add(url.hostname.toLowerCase());
      if (!url.hostname.startsWith("www.")) names.add(`www.${url.hostname.toLowerCase()}`);
    } catch {
      // Hard-coded literals; unreachable in practice.
    }
  }
  return names;
})();

const PRIMARY_CANONICAL_ORIGIN = (() => {
  try {
    return new URL(appConfig.canonicalUrl).origin;
  } catch {
    return "https://etviafidei.com";
  }
})();

function isCanonicalHost(host: string): boolean {
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1).toLowerCase()
    : (host.split(":")[0] ?? "").toLowerCase();
  return CANONICAL_HOSTNAMES.has(hostname);
}

function publicOriginForMiddleware(req: NextRequest): string {
  const inProduction = process.env.NODE_ENV === "production";
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  let sawUntrustedHost = false;
  if (forwardedHost && !isLocalBindHost(forwardedHost)) {
    const proto = forwardedProto || "https";
    if (!inProduction || isCanonicalHost(forwardedHost)) {
      return `${proto}://${stripUpstreamPort(forwardedHost, proto)}`;
    }
    sawUntrustedHost = true;
  }
  const hostHeader = req.headers.get("host");
  if (hostHeader && !isLocalBindHost(hostHeader)) {
    const proto = forwardedProto || (inProduction ? "https" : "http");
    if (!inProduction || isCanonicalHost(hostHeader)) {
      return `${proto}://${stripUpstreamPort(hostHeader, proto)}`;
    }
    sawUntrustedHost = true;
  }
  if (inProduction && sawUntrustedHost) return PRIMARY_CANONICAL_ORIGIN;
  return req.nextUrl.origin;
}

/**
 * Per-request CSP nonce. 16 bytes of CSPRNG output, base64-encoded —
 * `crypto.getRandomValues` and `btoa` are both available in the edge
 * runtime, so no node:crypto import sneaks into the middleware bundle.
 *
 * The character set matters: Next only picks the nonce out of the CSP
 * header when it matches /^'nonce-([A-Za-z0-9+/_-]+={0,2})'$/, which
 * standard base64 satisfies.
 */
function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Build the Content-Security-Policy for one request.
 *
 * script-src carries a per-request nonce instead of 'unsafe-inline'.
 * Next.js reads that nonce back out of the *request* CSP header (see
 * getScriptNonceFromHeader in next/dist/server/app-render) and stamps it
 * onto every framework script it emits — the bootstrap script and the
 * `self.__next_f.push(...)` flight-data scripts — so the app keeps
 * hydrating while an injected inline script does not execute.
 *
 * 'unsafe-eval' is added OUTSIDE production only: the webpack dev build
 * evaluates modules with eval(), and the production bundle never does.
 */
/**
 * The Give page and its thank-you page take payments through Stripe.js, so they alone
 * may load Stripe's script, frame Stripe's card fields, wallet buttons and 3-D Secure
 * screens, and talk to Stripe's API (https://docs.stripe.com/security/guide). Every
 * other page, the admin pages among them, keeps the site's own policy unchanged. A
 * document keeps the policy it was loaded with, so the Give page is always loaded
 * afresh, never reached by a move inside the site (@/lib/give/paths).
 */
export { GIVE_PATHS, isGivePath };

const STRIPE_SCRIPT_SRC = ["https://js.stripe.com", "https://*.js.stripe.com"];
const STRIPE_FRAME_SRC = [
  "https://js.stripe.com",
  "https://*.js.stripe.com",
  "https://hooks.stripe.com",
];
const STRIPE_CONNECT_SRC = [
  "https://api.stripe.com",
  "https://m.stripe.network",
  "https://r.stripe.com",
];

/** Wallets (Apple Pay, Google Pay) work through the Payment Request API in Stripe's frames. */
export const GIVE_PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(self), payment=(self "https://js.stripe.com")';
export const SITE_PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(self), payment=()";

export function buildCsp(nonce: string, options: { stripe?: boolean } = {}): string {
  const scriptSrc = ["'self'", `'nonce-${nonce}'`];
  if (process.env.NODE_ENV !== "production") scriptSrc.push("'unsafe-eval'");
  const stripe = options.stripe === true;
  if (stripe) scriptSrc.push(...STRIPE_SCRIPT_SRC);
  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    // Tailwind emits a stylesheet, but Next still inlines critical CSS and
    // next/font injects a <style> block, so style-src keeps 'unsafe-inline'.
    // Inline *styles* cannot execute script, so this is a far weaker
    // concession than the script-src one that was just removed.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://res.cloudinary.com https://images.unsplash.com",
    stripe ? `connect-src 'self' ${STRIPE_CONNECT_SRC.join(" ")}` : "connect-src 'self'",
    ...(stripe ? [`frame-src ${STRIPE_FRAME_SRC.join(" ")}`] : []),
    // The app embeds no plugins, applets, or <object>/<embed> content, so
    // deny them outright — this is the classic SVG/Flash-style XSS vector.
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/**
 * /download sends a phone straight to its store, and /download/ios and /download/android
 * (the badges' links) send every browser to theirs (@/lib/download). Only GET and HEAD,
 * and never a link-preview fetcher, which must be shown the page so the link unfurls as
 * Via Fidei's own card. Nothing may keep the answer: it depends on the User-Agent alone.
 */
function sendToStore(req: NextRequest): NextResponse | null {
  if (!isDownloadPath(req.nextUrl.pathname)) return null;
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const store = storeRedirectFor(req.nextUrl.pathname, req.headers.get("user-agent"));
  if (store === null) return null;
  const redirect = NextResponse.redirect(store, 302);
  redirect.headers.set("Cache-Control", "private, no-store");
  redirect.headers.set("Vary", "User-Agent");
  redirect.headers.set("X-Content-Type-Options", "nosniff");
  return redirect;
}

/**
 * Pages the apps open (Sources, the agreement, account deletion, /download) must not
 * show anything about giving (owner, 2026-11-28). An app opens them with `?app=1`; the
 * marker is kept for the rest of that browser session in the `vf_app` cookie (an in-app
 * browser keeps its own cookies), and handed to the pages as the `x-vf-app` request
 * header, which @/components/layout/Footer reads to leave out the Give link.
 */
export const APP_CONTEXT_COOKIE = "vf_app";
export const APP_CONTEXT_HEADER = "x-vf-app";

export function isAppContext(req: NextRequest): boolean {
  return (
    req.nextUrl.searchParams.get("app") === "1" ||
    req.cookies.get(APP_CONTEXT_COOKIE)?.value === "1"
  );
}

export function middleware(req: NextRequest) {
  const toStore = sendToStore(req);
  if (toStore !== null) return toStore;

  const requestId = ensureRequestId(req.headers.get(REQUEST_ID_HEADER));
  const nonce = generateCspNonce();
  const givePage = isGivePath(req.nextUrl.pathname);
  const csp = buildCsp(nonce, { stripe: givePage });

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  // Next reads the nonce off the REQUEST header during app render; the
  // identical policy goes on the response below so the browser enforces
  // exactly what the renderer signed its scripts with.
  requestHeaders.set("Content-Security-Policy", csp);

  // Coarse, defense-in-depth gate for the admin surface. The session cookie
  // is httpOnly and encrypted, so we can only verify *presence* here — the
  // page handler still calls requireAdmin() to confirm role === "ADMIN".
  // This redirect short-circuits unauthenticated /admin page requests so
  // they never hit a server component that has nothing to render.
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/admin") && isProtectedAdminPath(pathname)) {
    const hasSession = req.cookies.get(SESSION_COOKIE_NAME);
    if (!hasSession) {
      const loginUrl = new URL("/admin/login", publicOriginForMiddleware(req));
      return NextResponse.redirect(loginUrl, 303);
    }
  }

  // Cookie-authenticated writes must come from the site's own pages (CSRF; see
  // member-origin.ts). Refused before any route runs.
  const originRefusal = memberOriginRefusal(req);
  if (originRefusal) {
    return new NextResponse(JSON.stringify({ ok: false, error: "csrf", reason: originRefusal }), {
      status: 403,
      headers: {
        "content-type": "application/json; charset=utf-8",
        [REQUEST_ID_HEADER]: requestId,
        "cache-control": "no-store",
      },
    });
  }

  // Expose the path to server components via a request header so the
  // root layout can suppress the public navigation on /admin routes
  // without having to import next/navigation in a layout that needs to
  // stay async-server-component-safe.
  requestHeaders.set("x-pathname", pathname);
  const fromApp = isAppContext(req);
  if (fromApp) requestHeaders.set(APP_CONTEXT_HEADER, "1");
  else requestHeaders.delete(APP_CONTEXT_HEADER);

  // Next writes the title and the og: and twitter: tags into <head> only for an agent
  // it knows; with no User-Agent at all they are streamed after the body, where a
  // fetcher that reads only <head> never finds them, and /download exists to be
  // unfurled. sendToStore has already judged the agent that really arrived. These paths
  // and no others (as on Help's /help/download).
  if (isDownloadPath(pathname) && !req.headers.get("user-agent")) {
    requestHeaders.set("user-agent", "unknown");
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set(REQUEST_ID_HEADER, requestId);
  // The app API (/api/v1) is cookie-free: its answers are cacheable and shared, so a
  // Set-Cookie there could hand one browser's device credential to another, and the
  // apps never send cookies back. Device credentials stay with the website.
  // Nor on the universal-link files, which Apple and Google fetch.
  if (
    !pathname.startsWith("/api/v1/") &&
    pathname !== "/api/v1" &&
    !pathname.startsWith("/.well-known/")
  ) {
    ensureDeviceCredentialCookie(req, res);
  }

  if (fromApp && req.cookies.get(APP_CONTEXT_COOKIE)?.value !== "1") {
    res.cookies.set({
      name: APP_CONTEXT_COOKIE,
      value: "1",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }

  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    givePage ? GIVE_PERMISSIONS_POLICY : SITE_PERMISSIONS_POLICY,
  );
  if (process.env.NODE_ENV === "production") {
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|api/health).*)"],
};
