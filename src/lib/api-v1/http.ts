/**
 * The HTTP rules every /api/v1 endpoint shares (docs/api-v1.md §1): the reader's
 * language, strong ETags with If-None-Match, Cache-Control by endpoint group,
 * rate limits keyed per client IP (per token once part 2 adds tokens), and one
 * error body with a real status.
 *
 * Routes are written as `v1Route({ policy, cache }, async (ctx) => …)`; a handler
 * returns `ok(body)` or throws / returns a `V1Error`.
 */
import crypto from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { parseSearchQuery } from "@/lib/content-shared/list-search";
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { negotiateLocale } from "@/lib/i18n/negotiate";
import {
  rateLimit,
  rateLimitHeaders,
  RATE_POLICIES,
  type RatePolicy,
} from "@/lib/security/rate-limit";
import { getClientIpOrNull } from "@/lib/security/request";

export type V1ErrorCode =
  | "invalid_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "withdrawn"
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

export interface V1Context {
  req: NextRequest;
  url: URL;
  locale: Locale;
  ip: string | null;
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
  return Response.json(body, {
    status: STATUS[error.code],
    headers: { "cache-control": CACHE.none, ...headers },
  });
}

export interface V1RouteOptions {
  /** The rate-limit policy (RATE_POLICIES key); null for none. */
  policy: keyof typeof RATE_POLICIES | null;
  cache: CacheGroup;
}

type Handler<P> = (ctx: V1Context, params: P) => Promise<V1Ok>;

/**
 * Wrap a v1 handler: rate limit, language, ETag / 304, Cache-Control, Vary and
 * Content-Language, and the shared error body. Never leaks an exception's text.
 */
function v1Core<P>(options: V1RouteOptions, handler: Handler<P>) {
  return async (req: NextRequest, segment?: { params: Promise<P> }): Promise<Response> => {
    const url = new URL(req.url);
    const ip = getClientIpOrNull(req);
    let limitHeaders: Record<string, string> = {};
    if (options.policy) {
      const policy: RatePolicy = RATE_POLICIES[options.policy];
      // Part 2 keys a signed-in call by its token instead (never by IP).
      const limit = await rateLimit(`v1:${options.policy}:${ip ?? "unknown"}`, policy, {
        ipAddress: ip,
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
    try {
      const locale = requestLocale(req, url);
      const params = (segment ? await segment.params : {}) as P;
      const result = await handler({ req, url, locale, ip }, params);
      const text = JSON.stringify(result.body);
      const etag = etagOf(text);
      const headers: Record<string, string> = {
        "cache-control": CACHE[options.cache],
        "content-language": locale,
        vary: "Accept-Language",
        etag,
        ...limitHeaders,
        ...result.headers,
      };
      if (result.status === 200 && matchesIfNoneMatch(req.headers.get("if-none-match"), etag)) {
        return new Response(null, { status: 304, headers });
      }
      return new Response(req.method === "HEAD" ? null : text, {
        status: result.status,
        headers: { "content-type": "application/json; charset=utf-8", ...headers },
      });
    } catch (err) {
      if (err instanceof V1Error) return errorResponse(err, limitHeaders);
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
export function v1RouteWith<P>(options: V1RouteOptions, handler: Handler<P>) {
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
