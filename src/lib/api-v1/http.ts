/**
 * The HTTP rules every /api/v1 endpoint shares (docs/api-v1.md §1): the reader's
 * language, strong ETags with If-None-Match, Cache-Control by endpoint group, the
 * public answers kept a moment for the next who asks (src/lib/cache/shared.ts), rate
 * limits keyed per connection (per account once signed in), and one error body with
 * a real status.
 *
 * Routes are written as `v1Route({ policy, cache }, async (ctx) => …)`; a handler
 * returns `ok(body)` or throws / returns a `V1Error`.
 */
import crypto from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { shared } from "@/lib/cache/shared";
import { parseSearchQuery } from "@/lib/content-shared/list-search";
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { negotiateLocale } from "@/lib/i18n/negotiate";
import { inTurn } from "@/lib/security/in-turn";
import { networkOf } from "@/lib/security/network";
import {
  rateLimit,
  rateLimitHeaders,
  RATE_POLICIES,
  type RatePolicy,
  type RatePolicyName,
} from "@/lib/security/rate-limit";
import { getClientIpOrNull, getEdgeClientIp } from "@/lib/security/request";
import { withDemandFiling } from "@/lib/translation/store";
import { authenticateAccessToken } from "@/lib/auth/app-session";
import { AccountGoneError } from "@/lib/db/member";
import type { AppSession, User } from "@prisma/client";

export type V1ErrorCode =
  | "invalid_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "withdrawn"
  | "too_large"
  | "unprocessable"
  | "rate_limited"
  | "server_error"
  | "unavailable";

const STATUS: Record<V1ErrorCode, number> = {
  invalid_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  withdrawn: 410,
  too_large: 413,
  unprocessable: 422,
  rate_limited: 429,
  server_error: 500,
  unavailable: 503,
};

/** A refusal a handler throws; the wrapper turns it into the error body. */
export class V1Error extends Error {
  constructor(
    readonly code: V1ErrorCode,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const notFound = (message: string) => new V1Error("not_found", message);

/**
 * An item asked for by an old slug (renamed, or merged into another), a nearly right one
 * (capitals, a full stop a sentence left) or under the kind it was filed under before: 308
 * to the same endpoint at the item's current address, and the move in the body for apps
 * that update a stored link (docs/api-v1.md §1.3).
 */
export class V1Moved extends Error {
  /**
   * `from` is the path segment to replace: the slug as asked for, or (`segment: "id"`) the
   * id of a merged duplicate looked up by id, which then answers with the kept row's id.
   * `fromType` is the type it was asked for under, when the path names one: the segment
   * before the slug is replaced too when the item is now filed under another type.
   */
  constructor(
    readonly fromSlug: string,
    readonly to: { id: string; type: string; slug: string },
    readonly segment: "slug" | "id" = "slug",
    readonly fromType: string | null = null,
  ) {
    super("moved");
  }
}

/** A path segment as the route reads it (Next decodes it); the raw text when it cannot. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Where a move sends the request: the same endpoint (and query) with the old slug or id
 * replaced, and the type before it when the item is now filed under another. Null when the
 * path does not hold what was asked for (never a redirect to the same address).
 */
export function movedLocation(url: URL, moved: V1Moved): string | null {
  const segments = url.pathname.split("/");
  const same = (segment: string | undefined, value: string) =>
    segment !== undefined &&
    (segment === encodeURIComponent(value) || decodeSegment(segment) === value);
  // The segment asked for, nearest the end; the one right after its type when the path
  // names one (an item whose slug is "offline" or its own type's name is still found).
  const matches: number[] = [];
  for (let i = segments.length - 1; i > 0; i -= 1) {
    if (same(segments[i], moved.fromSlug)) matches.push(i);
  }
  const fromType = moved.fromType;
  const at =
    (fromType ? matches.find((i) => same(segments[i - 1], fromType)) : undefined) ??
    matches[0] ??
    -1;
  if (at <= 0) return null;
  segments[at] = encodeURIComponent(moved.segment === "id" ? moved.to.id : moved.to.slug);
  if (fromType && fromType !== moved.to.type) {
    // Now filed under another type: that type's address (a path with no type segment to
    // change, such as /parishes/{slug}, has none: the caller sends it to /items instead).
    if (!same(segments[at - 1], fromType)) return null;
    segments[at - 1] = encodeURIComponent(moved.to.type);
  }
  const location = `${segments.join("/")}${url.search}`;
  return location === `${url.pathname}${url.search}` ? null : location;
}

/** Cache-Control by endpoint group (§1.4). */
export const CACHE = {
  content: "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
  search: "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
  daily: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
  personal: "private, max-age=60",
  revalidate: "no-cache",
  none: "private, no-store",
} as const;

export type CacheGroup = keyof typeof CACHE;

/**
 * Seconds an answer to a request without a token is kept here for the next who asks the same
 * (src/lib/cache/shared.ts). Only for answers any shared cache may keep, and never longer than
 * their own max-age.
 */
const SHARED_SECONDS: Record<CacheGroup, number> = {
  content: 60,
  search: 30,
  daily: 60,
  personal: 0,
  revalidate: 0,
  none: 0,
};

/** A signed-in app's member and device session (docs/api-v1.md §7). */
export interface V1Auth {
  user: User;
  session: AppSession;
}

export interface V1Context {
  req: NextRequest;
  url: URL;
  locale: Locale;
  ip: string | null;
  /** Set when the request carried a valid `Authorization: Bearer` access token. */
  auth: V1Auth | null;
  /** True when an Authorization header was sent, valid or not. */
  bearerSent: boolean;
}

/**
 * The header the apps name themselves with on every request (docs/api-v1.md §1.1):
 * `X-Client: viafidei-ios/<build>` or `viafidei-android/<build>`.
 */
export const APP_CLIENT_HEADER = "x-client";

const APP_CLIENT = /^viafidei-(ios|android)\/[0-9A-Za-z._-]{1,40}$/;

/**
 * Which of the apps sent the request, by its X-Client header, or null for anyone else
 * (the website, a browser, a script). An answer that differs by it must name X-Client in
 * Vary (see VARY_APP_CLIENT), so a shared cache never hands one's answer to the other.
 */
export function appClientPlatform(req: Pick<NextRequest, "headers">): "ios" | "android" | null {
  const match = APP_CLIENT.exec(req.headers.get(APP_CLIENT_HEADER)?.trim() ?? "");
  return match ? (match[1] as "ios" | "android") : null;
}

/** The Vary of an answer that also differs by the app's X-Client header. */
export const VARY_APP_CLIENT = "Accept-Language, Authorization, X-Client";

/**
 * The header an app sends on what it fetches ahead of the reader, its library and offline
 * copies (docs/api-v1.md §1.2): `X-VF-Prefetch: 1`. Such a request asks the translator for
 * nothing; the answer is the same as without it.
 */
export const PREFETCH_HEADER = "x-vf-prefetch";

/** Whether the request is an app fetching ahead of the reader (PREFETCH_HEADER). */
export function isPrefetch(req: Pick<NextRequest, "headers">): boolean {
  return req.headers.get(PREFETCH_HEADER)?.trim() === "1";
}

/**
 * How caches may keep an answer fetched ahead of the reader (PREFETCH_HEADER): never on its
 * way, the phone's own URL cache included. Kept, it could answer the reader's own request for
 * the same address, which then would not reach the website to ask the translator for what is
 * missing (docs/api-v1.md §1.4). Only a public answer changes; the app keeps its own copy as
 * ever, and the server's own short-lived cache keeps such answers apart (v1Core).
 */
export function prefetchCacheControl(cacheControl: string): string {
  return cacheControl.startsWith("public") ? CACHE.none : cacheControl;
}

/** The raw bearer token, or null. Cookies are never read on /api/v1. */
export function bearerOf(req: Pick<NextRequest, "headers">): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1]! : "";
}

/** The access token names nobody who is signed in: expired, ended, or its account is gone. */
const invalidToken = () =>
  new V1Error("unauthorized", "The access token is not valid or has expired.", {
    reason: "invalid_token",
  });

/** The signed-in member, or a 401 the app answers by refreshing or signing in. */
export function requireAuth(ctx: V1Context): V1Auth {
  if (ctx.auth) return ctx.auth;
  throw ctx.bearerSent
    ? invalidToken()
    : new V1Error("unauthorized", "Sign in first.", { reason: "missing_token" });
}

/** At most this many bytes of JSON are read from a request body. */
export const MAX_JSON_BODY_BYTES = 16 * 1024;

/** The request's JSON body parsed by `schema`, or a 400 / 413 in the shared error body. */
export async function readBody<T extends z.ZodType>(
  ctx: V1Context,
  schema: T,
): Promise<z.infer<T>> {
  const type = ctx.req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(type)) {
    throw new V1Error("invalid_request", "Send the body as application/json.", {
      issues: [{ path: "", message: "Expected Content-Type: application/json." }],
    });
  }
  const text = await ctx.req.text();
  if (Buffer.byteLength(text, "utf8") > MAX_JSON_BODY_BYTES) {
    throw new V1Error("invalid_request", "The body is too large.", {
      issues: [{ path: "", message: `At most ${MAX_JSON_BODY_BYTES} bytes.` }],
    });
  }
  let data: unknown;
  try {
    data = text.length ? JSON.parse(text) : {};
  } catch {
    throw new V1Error("invalid_request", "The body is not valid JSON.", {
      issues: [{ path: "", message: "Not valid JSON." }],
    });
  }
  return parseWith(schema, data);
}

export interface V1Ok {
  readonly kind: "ok";
  body: unknown;
  status: number;
  headers: Record<string, string>;
}

export function ok(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): V1Ok {
  return { kind: "ok", body, status: init.status ?? 200, headers: init.headers ?? {} };
}

/** An answer that is not JSON (a member's photo, §7.7), sent as it is with the rate-limit headers. */
export interface V1Raw {
  readonly kind: "raw";
  response: Response;
}

export function raw(response: Response): V1Raw {
  return { kind: "raw", response };
}

/**
 * The reader's language: `?lang=` when it is one of the twelve site languages, else
 * Accept-Language, else English. Cookies are never read here: an app sends what it
 * shows, and a shared cache can key on the URL and Accept-Language alone.
 */
export function requestLocale(req: Pick<NextRequest, "headers">, url: URL): Locale {
  const asked = url.searchParams.get("lang")?.trim().toLowerCase();
  if (asked) {
    if (!isSupportedLocale(asked)) {
      throw new V1Error("invalid_request", "lang is not one of the site's languages.", {
        issues: [{ path: "lang", message: "Expected one of en es fr it de pt pl la tl vi ko zh." }],
      });
    }
    return asked;
  }
  return negotiateLocale(req.headers.get("accept-language")) ?? DEFAULT_LOCALE;
}

/** The query string as a plain object (first value of a repeated key), for zod. */
export function queryObject(url: URL): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of url.searchParams) if (!(key in out)) out[key] = value;
  return out;
}

/** Parse `input` with `schema`, or refuse with the issues listed (§1.5). */
export function parseWith<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new V1Error("invalid_request", "A parameter failed validation.", {
    issues: result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  });
}

/** A strong ETag over the exact body bytes. */
export function etagOf(text: string): string {
  return `"${crypto.createHash("sha256").update(text).digest("base64url").slice(0, 32)}"`;
}

/** True when an If-None-Match header names `etag` (or `*`). Weak prefixes compare equal. */
export function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  if (header.trim() === "*") return true;
  const bare = etag.replace(/^W\//, "");
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === bare);
}

function errorResponse(error: V1Error, headers: Record<string, string>): Response {
  const body = { error: { code: error.code, message: error.message, ...error.extra } };
  const extra: Record<string, string> = {};
  if (error.code === "unauthorized") extra["www-authenticate"] = 'Bearer realm="viafidei"';
  const hasRetryAfter = Object.keys(headers).some((key) => key.toLowerCase() === "retry-after");
  if (
    (error.code === "rate_limited" || error.code === "unavailable") &&
    typeof error.extra.retryAfter === "number" &&
    !hasRetryAfter
  ) {
    extra["retry-after"] = String(error.extra.retryAfter);
  }
  return Response.json(body, {
    status: STATUS[error.code],
    headers: { "cache-control": CACHE.none, ...headers, ...extra },
  });
}

export interface V1RouteOptions<P = unknown> {
  /** The rate-limit policy, by what is asked for where that decides it; null for none. */
  policy: RatePolicyName | null | ((params: P) => RatePolicyName);
  cache: CacheGroup;
  /** Other than SHARED_SECONDS gives for `cache`: see there. */
  sharedSeconds?: number;
}

type Handler<P> = (ctx: V1Context, params: P) => Promise<V1Ok | V1Raw>;

/** An answer as it is sent, but for the headers of the single request (its limits). */
interface Answer {
  status: number;
  /** The body's bytes; null where there is none (204). */
  body: Uint8Array<ArrayBuffer> | null;
  etag: string | null;
  headers: Record<string, string>;
}

const utf8 = new TextEncoder();

function answerOf(result: V1Ok, cacheControl: string, locale: Locale): Answer {
  if (result.status === 204) {
    const headers = { "cache-control": CACHE.none, ...result.headers };
    return { status: 204, body: null, etag: null, headers };
  }
  const text = JSON.stringify(result.body);
  const etag = etagOf(text);
  return {
    status: result.status,
    body: utf8.encode(text),
    etag,
    headers: {
      "cache-control": cacheControl,
      "content-language": locale,
      vary: "Accept-Language, Authorization",
      etag,
      ...result.headers,
    },
  };
}

/**
 * The answer to one request: 304 when the app has it already, and the request's own limits.
 * One fetched ahead of the reader is kept by no cache on its way (prefetchCacheControl).
 */
function send(
  req: NextRequest,
  answer: Answer,
  limitHeaders: Record<string, string>,
  prefetch = false,
): Response {
  const headers = { ...answer.headers, ...limitHeaders };
  if (prefetch && headers["cache-control"]) {
    headers["cache-control"] = prefetchCacheControl(headers["cache-control"]);
  }
  if (
    answer.status === 200 &&
    answer.etag &&
    matchesIfNoneMatch(req.headers.get("if-none-match"), answer.etag)
  ) {
    return new Response(null, { status: 304, headers });
  }
  if (!answer.body) return new Response(null, { status: answer.status, headers });
  return new Response(req.method === "HEAD" ? null : answer.body, {
    status: answer.status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

/**
 * Wrap a v1 handler: rate limit, language, ETag / 304, Cache-Control, Vary and
 * Content-Language, and the shared error body. Never leaks an exception's text.
 */
function v1Core<P>(options: V1RouteOptions<P>, handler: Handler<P>) {
  return async (req: NextRequest, segment?: { params: Promise<P> }): Promise<Response> => {
    const url = new URL(req.url);
    const ip = getClientIpOrNull(req);
    const bearer = bearerOf(req);
    let auth: V1Auth | null = null;
    if (bearer) {
      try {
        auth = await authenticateAccessToken(bearer);
      } catch (err) {
        console.error("[api/v1] token lookup failed:", (err as Error)?.message ?? err);
        return errorResponse(new V1Error("unavailable", "Try again in a moment."), {});
      }
    }
    let limitHeaders: Record<string, string> = {};
    // A signed-in app is counted by its account (many members can share one phone network's
    // address); everyone else by connection, an IPv6 /64 being one.
    const who = auth ? `u:${auth.user.id}` : networkOf(getEdgeClientIp(req));
    const params = (segment ? await segment.params : {}) as P;
    const name = typeof options.policy === "function" ? options.policy(params) : options.policy;
    if (name) {
      const policy: RatePolicy = RATE_POLICIES[name];
      const limit = await rateLimit(`v1:${name}:${who}`, policy, {
        ipAddress: ip,
        ...(auth ? { userId: auth.user.id } : {}),
      });
      limitHeaders = rateLimitHeaders(limit, policy);
      if (!limit.ok) {
        const retryAfter = Number(limitHeaders["Retry-After"] ?? "60");
        return errorResponse(
          new V1Error("rate_limited", "Too many requests; wait and try again.", { retryAfter }),
          limitHeaders,
        );
      }
    }
    // Fetched ahead of the reader: what is not translated yet is not asked for (the reader
    // who opens it asks), and no cache on the way keeps the answer (prefetchCacheControl).
    const prefetch = isPrefetch(req);
    try {
      const locale = requestLocale(req, url);
      const ctx: V1Context = { req, url, locale, ip, auth, bearerSent: bearer !== null };
      // Each call names its own (prefetch), wherever it is run from.
      const run = () => withDemandFiling(!prefetch, () => handler(ctx, params));
      // An answer to a signed-in request may be the member's own: never a shared cache's.
      const cacheControl =
        bearer !== null && CACHE[options.cache].startsWith("public")
          ? CACHE.personal
          : CACHE[options.cache];
      const reading = req.method === "GET" || req.method === "HEAD";
      const seconds = options.sharedSeconds ?? SHARED_SECONDS[options.cache];
      if (reading && bearer === null && seconds > 0) {
        // All an answer to a request without a token may differ by: what Vary names, the app
        // that asked (VARY_APP_CLIENT) and the address asked for. One fetched ahead is kept
        // apart: made without asking the translator, it must not stand for a reader's own,
        // which asks for what is missing.
        const platform = appClientPlatform(req) ?? "web";
        const key = `${platform}${prefetch ? " prefetch" : ""} ${locale} ${url.pathname}${url.search}`;
        const make = async () => {
          const result = await run();
          if (result.kind === "raw") throw new Error("a raw answer is never shared");
          return answerOf(result, cacheControl, locale);
        };
        const answer = await shared(
          `v1 ${key}`,
          {
            seconds,
            bytesOf: ({ body }) => body?.byteLength ?? 0,
            // One that is less than it should be says that no cache may keep it.
            mayKeep: ({ headers }) =>
              cacheControl === CACHE.none || headers["cache-control"] !== CACHE.none,
            inTurn: (work) => inTurn(who, work),
          },
          make,
        );
        return send(req, answer, limitHeaders, prefetch);
      }
      const result = await (reading ? inTurn(who, run) : run());
      if (result.kind === "raw") {
        for (const [key, value] of Object.entries(limitHeaders)) {
          result.response.headers.set(key, value);
        }
        return result.response;
      }
      return send(req, answerOf(result, cacheControl, locale), limitHeaders, prefetch);
    } catch (err) {
      if (err instanceof V1Error) return errorResponse(err, limitHeaders);
      // Deleted by the member's other request while this one was on its way.
      if (err instanceof AccountGoneError) return errorResponse(invalidToken(), limitHeaders);
      if (err instanceof V1Moved) {
        // The item's own v1 address when the path cannot be rewritten (no route makes that
        // happen), and never a redirect back to the address asked for.
        const location =
          movedLocation(url, err) ??
          (err.segment === "id"
            ? `/api/v1/items/by-id/${encodeURIComponent(err.to.id)}${url.search}`
            : `/api/v1/items/${encodeURIComponent(err.to.type)}/${encodeURIComponent(err.to.slug)}${url.search}`);
        if (location !== `${url.pathname}${url.search}`) {
          return Response.json(
            { moved: err.to },
            {
              status: 308,
              headers: {
                location,
                "cache-control": prefetch ? prefetchCacheControl(CACHE.content) : CACHE.content,
                ...limitHeaders,
              },
            },
          );
        }
        console.error("[api/v1] a move led back to the address asked for:", url.pathname);
      }
      console.error("[api/v1] handler failed:", (err as Error)?.message ?? err);
      return errorResponse(new V1Error("server_error", "Something went wrong."), limitHeaders);
    }
  };
}

/** A v1 route with no path parameters (Next wants a one-argument handler there). */
export function v1Route(options: V1RouteOptions, handler: Handler<Record<string, never>>) {
  const run = v1Core(options, handler);
  return (req: NextRequest): Promise<Response> => run(req);
}

/** A v1 route with path parameters (`[slug]`, `[type]`, …). */
export function v1RouteWith<P>(options: V1RouteOptions<P>, handler: Handler<P>) {
  const run = v1Core(options, handler);
  return (req: NextRequest, segment: { params: Promise<P> }): Promise<Response> =>
    run(req, segment);
}

/** Shared zod pieces. */
export const zPage = z.coerce
  .number()
  .int()
  .catch(1)
  .transform((n) => Math.min(Math.max(n, 1), 1_000_000));
export const zPageSize = (fallback = 30, max = 100) =>
  z.coerce
    .number()
    .int()
    .catch(fallback)
    .transform((n) => Math.min(Math.max(n, 1), max));
export const zSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,199}$/, "Not a valid slug.");
/** A search as the website's lists read one: trimmed, at most 100 characters and 8 words. */
export const zQuery = z
  .string()
  .optional()
  .transform((q) => parseSearchQuery(q));
