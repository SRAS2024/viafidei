import { ApiError, codeForStatus } from "./errors";
import type { ResponseCache } from "./cache";

/**
 * The typed client for docs/api-v1.md.
 *
 * - ETag revalidation (§1.4): a cached copy is sent back as If-None-Match; 304 reuses it.
 * - Offline first: when the network fails, the cached copy is returned (marked stale).
 * - Retries: network failures and 500/502/504 back off exponentially (with jitter);
 *   429 and 503 wait for Retry-After (§1.6) when it is short, else fall back to the cache.
 *   Other 4xx are never retried unchanged.
 * - Signed-in calls carry `Authorization: Bearer`, refresh once on a 401 about the token
 *   (never on `wrong_password`), and are never cached.
 */

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type Query = Record<string, string | number | boolean | null | undefined>;

export type GetOptions = {
  query?: Query;
  /** Keep this response for offline reading (an item the person opened). */
  keep?: boolean;
  /** Send the member's token (never cached). */
  auth?: boolean;
  /** Skip the `lang` parameter (endpoints that ignore it). */
  noLang?: boolean;
  /**
   * The server's own answer, past any copy the network keeps for a minute (`no-cache`): for a
   * text that has just changed. The saved copy is still offered back (If-None-Match), so an
   * unchanged text costs a 304.
   */
  fresh?: boolean;
  signal?: AbortSignal;
};

export type ApiResult<T> = {
  data: T;
  /** network: fresh 200; revalidated: 304 confirmed the cached copy; cache: network failed. */
  source: "network" | "revalidated" | "cache";
  stale: boolean;
  /** Why it is the copy on this phone (source "cache"). */
  failure?: ApiError;
  /** Set when the server redirected an old slug (§1.3): the final URL. */
  redirectedTo?: string;
};

export type ClientOptions = {
  baseUrl: () => Promise<string> | string;
  locale: () => string;
  fetch?: FetchLike;
  cache?: ResponseCache | null;
  /** Extra headers (User-Agent, X-Client). */
  headers?: () => Record<string, string>;
  /** Null: signed out. Throws when a needed refresh could not be asked (offline, a busy server). */
  getAccessToken?: () => Promise<string | null>;
  /** Refreshes the token pair; false = signed out. Throws when it could not be asked. */
  refreshTokens?: () => Promise<boolean>;
  /** Which login the tokens are of (Session.login): another number is another login. */
  login?: () => number;
  maxAttempts?: number;
  /** Longest Retry-After the client will wait in place before giving up (ms). */
  maxRetryWaitMs?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
};

const RETRY_STATUSES = new Set([500, 502, 504]);
const WAIT_STATUSES = new Set([429, 503]);

export function buildQuery(query: Query | undefined): string {
  if (!query) return "";
  const parts = Object.keys(query)
    .filter((k) => query[k] !== undefined && query[k] !== null && query[k] !== "")
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(query[k]))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

/** Retry-After as seconds or an HTTP date → milliseconds (null when absent or unreadable). */
export function parseRetryAfter(value: string | null, now: number): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

export function backoffMs(attempt: number, random: () => number): number {
  return Math.min(8000, 500 * 2 ** attempt) + Math.floor(random() * 250);
}

/**
 * The refusal's details: §1.5's `{ error: { code, reason, … } }`, or the shorter
 * `{ error: "reason" }` some endpoints answer (the sign-up age checks), read the same way.
 */
async function readErrorBody(res: Response): Promise<{
  reason?: string;
  retryAfter?: number;
  message?: string;
  triesLeft?: number;
  issues?: unknown;
}> {
  try {
    const body = (await res.json()) as {
      error?:
        | string
        | {
            reason?: string;
            retryAfter?: number;
            message?: string;
            triesLeft?: unknown;
            issues?: unknown;
          };
    };
    const error = body?.error;
    if (typeof error === "string") return error ? { reason: error.slice(0, 80) } : {};
    if (!error || typeof error !== "object") return {};
    const { triesLeft, ...rest } = error;
    return {
      ...rest,
      ...(typeof triesLeft === "number" && Number.isInteger(triesLeft) && triesLeft >= 0
        ? { triesLeft }
        : {}),
    };
  } catch {
    return {};
  }
}

/**
 * Pure and tested: a 401 that says the token is missing or no longer valid (refreshing helps).
 * A 401 about something else (a wrong current password, `wrong_password`) is the answer
 * itself: sending the same request again would only count the mistake twice.
 */
export function tokenRefusal(reason: string | undefined): boolean {
  return !reason || /token/i.test(reason);
}

export class ApiClient {
  private readonly opts: Required<
    Omit<ClientOptions, "cache" | "getAccessToken" | "refreshTokens" | "login">
  > &
    Pick<ClientOptions, "cache" | "getAccessToken" | "refreshTokens" | "login">;

  constructor(opts: ClientOptions) {
    this.opts = {
      fetch: (url, init) => fetch(url, init),
      headers: () => ({}),
      maxAttempts: 3,
      maxRetryWaitMs: 30_000,
      timeoutMs: 15_000,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: () => Date.now(),
      random: Math.random,
      ...opts,
    };
  }

  /**
   * The Authorization header for a request that began in `login`. Renewing the token first may
   * fail (offline, a busy server): the request then never went out, and the error says so. A
   * login that ended meanwhile is a 401: the request is never sent with the next member's token.
   */
  private async bearer(login: number | undefined): Promise<string> {
    const token = await this.renewed(async () => this.opts.getAccessToken?.());
    if (!token || this.opts.login?.() !== login) {
      throw new ApiError("unauthorized", 401, { reason: "missing_token" });
    }
    return `Bearer ${token}`;
  }

  /** Renews the login; when that fails, the request it was for was certainly not carried out. */
  private async renewed<T>(renew: () => Promise<T>): Promise<T> {
    try {
      return await renew();
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      throw new ApiError(e.code, e.status, {
        reason: e.reason,
        retryAfter: e.retryAfter,
        message: e.message,
        notSent: true,
      });
    }
  }

  /** The cache key: path + sorted query + language. */
  cacheKey(path: string, opts: GetOptions = {}): string {
    return `${path}${buildQuery(this.withLang(opts))}`;
  }

  private withLang(opts: GetOptions): Query | undefined {
    if (opts.noLang) return opts.query;
    return { ...opts.query, lang: this.opts.locale() };
  }

  /**
   * Saves an answer as if it had been fetched: offline downloads fill the item pages' copies (for
   * good: `keep`), the week of readings the coming days'.
   */
  async store(path: string, opts: GetOptions, data: unknown, etag: string | null = null) {
    if (!this.opts.cache) return;
    await this.opts.cache
      .put({
        key: this.cacheKey(path, opts),
        etag,
        body: JSON.stringify(data),
        fetchedAt: this.opts.now(),
        kept: Boolean(opts.keep),
      })
      .catch(() => undefined);
  }

  /** The copy this phone has of an answer stays from now on, as that of a page opened does. */
  async keep(path: string, opts: GetOptions = {}): Promise<void> {
    const { cache } = this.opts;
    const hit = await cache?.get(this.cacheKey(path, opts)).catch(() => null);
    if (hit && !hit.kept) await cache?.put({ ...hit, kept: true }).catch(() => undefined);
  }

  /** The cached copy alone (to draw instantly before revalidating). */
  async cached<T>(path: string, opts: GetOptions = {}): Promise<T | null> {
    if (opts.auth || !this.opts.cache) return null;
    const hit = await this.opts.cache.get(this.cacheKey(path, opts)).catch(() => null);
    if (!hit) return null;
    try {
      return JSON.parse(hit.body) as T;
    } catch {
      return null;
    }
  }

  async get<T>(path: string, opts: GetOptions = {}): Promise<ApiResult<T>> {
    const key = this.cacheKey(path, opts);
    const cache = opts.auth ? null : (this.opts.cache ?? null);
    const hit = cache ? await cache.get(key).catch(() => null) : null;
    const base = (await this.opts.baseUrl()).replace(/\/+$/, "");
    const url = `${base}${path}${buildQuery(this.withLang(opts))}`;

    let lastError: ApiError | null = null;
    const fromCache = (): ApiResult<T> | null => {
      if (!hit) return null;
      try {
        return {
          data: JSON.parse(hit.body) as T,
          source: "cache",
          stale: true,
          failure: lastError ?? undefined,
        };
      } catch {
        return null;
      }
    };

    const login = this.opts.login?.();
    let refreshed = false;
    for (let attempt = 0; attempt < this.opts.maxAttempts; attempt++) {
      // Given up by the caller (while this waited to try again): no further try.
      if (opts.signal?.aborted) break;
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Accept-Language": this.opts.locale(),
        ...(opts.fresh ? { "Cache-Control": "no-cache" } : null),
        ...this.opts.headers(),
      };
      if (hit?.etag) headers["If-None-Match"] = hit.etag;
      if (opts.auth) headers.Authorization = await this.bearer(login);

      let res: Response;
      try {
        res = await this.fetchWithTimeout(url, { method: "GET", headers, signal: opts.signal });
      } catch {
        lastError = new ApiError("offline", 0);
        if (opts.signal?.aborted) break;
        if (attempt + 1 < this.opts.maxAttempts) {
          await this.opts.sleep(backoffMs(attempt, this.opts.random));
          continue;
        }
        break;
      }

      if (res.status === 304 && hit) {
        await cache
          ?.put({ ...hit, fetchedAt: this.opts.now(), kept: hit.kept || Boolean(opts.keep) })
          .catch(() => undefined);
        return { data: JSON.parse(hit.body) as T, source: "revalidated", stale: false };
      }

      if (res.ok) {
        const text = await res.text();
        const data = JSON.parse(text) as T;
        if (cache) {
          await cache
            .put({
              key,
              etag: res.headers.get("ETag"),
              body: text,
              fetchedAt: this.opts.now(),
              kept: Boolean(opts.keep),
            })
            .catch(() => undefined);
        }
        return {
          data,
          source: "network",
          stale: false,
          ...(res.redirected && res.url ? { redirectedTo: res.url } : {}),
        };
      }

      const info = await readErrorBody(res);
      const code = codeForStatus(res.status);

      if (
        res.status === 401 &&
        opts.auth &&
        !refreshed &&
        this.opts.refreshTokens &&
        tokenRefusal(info.reason)
      ) {
        refreshed = true;
        if (await this.renewed(this.opts.refreshTokens)) {
          attempt--; // the refresh is not a failed attempt
          continue;
        }
      }
      if (res.status === 410) await cache?.delete(key).catch(() => undefined);

      const waitMs =
        parseRetryAfter(res.headers.get("Retry-After"), this.opts.now()) ??
        (info.retryAfter != null ? info.retryAfter * 1000 : null);
      lastError = new ApiError(code, res.status, {
        reason: info.reason,
        retryAfter: waitMs != null ? Math.ceil(waitMs / 1000) : undefined,
        message: info.message,
        issues: info.issues,
      });

      if (WAIT_STATUSES.has(res.status)) {
        const wait = waitMs ?? backoffMs(attempt, this.opts.random);
        if (wait <= this.opts.maxRetryWaitMs && attempt + 1 < this.opts.maxAttempts) {
          await this.opts.sleep(wait);
          continue;
        }
        break;
      }
      if (RETRY_STATUSES.has(res.status) && attempt + 1 < this.opts.maxAttempts) {
        await this.opts.sleep(backoffMs(attempt, this.opts.random));
        continue;
      }
      // 4xx: never retried unchanged. A withdrawn or missing item is not served from the cache.
      if (res.status < 500 && res.status !== 429) throw lastError;
      break;
    }

    const stale = fromCache();
    if (stale) return stale;
    throw lastError ?? new ApiError("offline", 0);
  }

  /**
   * Part-2 calls (JSON bodies, and the member's own GETs). Never cached, never retried
   * unchanged: a lost answer is the caller's to ask again.
   */
  async send<T>(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T | null> {
    const login = this.opts.login?.();
    const base = (await this.opts.baseUrl()).replace(/\/+$/, "");
    let refreshed = false;
    for (;;) {
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Accept-Language": this.opts.locale(),
        ...this.opts.headers(),
      };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (opts.auth) headers.Authorization = await this.bearer(login);
      let res: Response;
      try {
        res = await this.fetchWithTimeout(`${base}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch {
        throw new ApiError("offline", 0);
      }
      if (res.ok) {
        if (res.status === 204) return null;
        const text = await res.text();
        return text ? (JSON.parse(text) as T) : null;
      }
      const info = await readErrorBody(res);
      // Only a token problem is refreshed and sent again (a wrong password is not: §7.4).
      if (
        res.status === 401 &&
        opts.auth &&
        !refreshed &&
        this.opts.refreshTokens &&
        tokenRefusal(info.reason)
      ) {
        refreshed = true;
        if (await this.renewed(this.opts.refreshTokens)) continue;
      }
      throw new ApiError(codeForStatus(res.status), res.status, {
        reason: info.reason,
        triesLeft: info.triesLeft,
        issues: info.issues,
        retryAfter:
          info.retryAfter ??
          (() => {
            const ms = parseRetryAfter(res.headers.get("Retry-After"), this.opts.now());
            return ms != null ? Math.ceil(ms / 1000) : undefined;
          })(),
        message: info.message,
      });
    }
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit & { signal?: AbortSignal },
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs);
    const outer = init.signal;
    const onAbort = () => controller.abort();
    outer?.addEventListener?.("abort", onAbort);
    try {
      return await this.opts.fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener?.("abort", onAbort);
    }
  }
}
