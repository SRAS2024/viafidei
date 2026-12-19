import { atMost } from "@/sync/atMost";
import { ApiError, codeForStatus, hostRefusal, hostRefused } from "./errors";
import { together, type CachedResponse, type ResponseCache } from "./cache";
import { exchange, type Answer, type FetchLike } from "./exchange";
import { itemMoved, movedBody, moveIn, nextPath, pathUnder } from "./moves";

export type { FetchLike } from "./exchange";

/**
 * The typed client for docs/api-v1.md.
 *
 * - ETag revalidation (§1.4): a cached copy is sent back as If-None-Match; 304 reuses it.
 * - Offline first: when the network fails, the cached copy is returned (marked stale).
 * - An answer that stops coming, or breaks off, is none: the network failed (exchange.ts).
 * - Retries: network failures and 500/502/504 back off exponentially (with jitter);
 *   429 and 503 wait for Retry-After (§1.6) when it is short, else fall back to the cache.
 *   Other 4xx are never retried unchanged.
 * - 1.5: an answer that is the host's, not the API's (hostRefused: Railway's "Application not
 *   found" while the website is down), is "unavailable": asked again with backoff, then the saved
 *   copy. Only the API's own 404 or 410 means that a page is not there.
 * - Moved items (§1.3): the 308 is followed, the copy is kept under the new address too, and the
 *   move is reported (moves.ts) so that what the phone keeps follows it.
 * - Signed-in calls carry `Authorization: Bearer`, refresh on a 401 about the token they were
 *   sent with (never on `wrong_password`), and are never cached.
 */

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
  /**
   * The longest Retry-After (ms) waited out before the caller hears of the refusal: a page says
   * soon that there are too many requests (hooks.ts). Without it, ClientOptions.maxRetryWaitMs.
   */
  patienceMs?: number;
  /** A copy this phone has that is younger than this (ms) is the answer: nobody is asked. */
  maxAgeMs?: number;
  /**
   * 1.5: asked ahead of time, for offline reading (src/offline/keep.ts), not by a member who
   * opened the page: `X-VF-Prefetch: 1` says so, and the website files no translation for it (it
   * does for a page that a member opens). An older website does not read it. With `keep`, the
   * copy is the keeper's alone (CachedResponse.keeper), until the member opens it.
   */
  prefetch?: boolean;
  signal?: AbortSignal;
};

export type ApiResult<T> = {
  data: T;
  /**
   * network: fresh 200; revalidated: 304 confirmed the cached copy; recent: a copy younger than
   * `maxAgeMs`; cache: the copy in place of an answer that could not be had (`why`).
   */
  source: "network" | "revalidated" | "recent" | "cache";
  stale: boolean;
  why?: ApiError;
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
  /**
   * Refreshes the token pair, if the access token that was `refused` is still the one in use;
   * false = signed out. Throws when it could not be asked.
   */
  refreshTokens?: (refused: string) => Promise<boolean>;
  /** Which login the tokens are of (Session.login): another number is another login. */
  login?: () => number;
  maxAttempts?: number;
  /** Longest Retry-After the client will wait in place before giving up (ms). */
  maxRetryWaitMs?: number;
  /** How long an answer may take to begin, and then go on without a word more (ms). */
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
};

/** A form that can go without the member's login waits for it this long. */
const LOGIN_WAITS_MS = 5000;

/** The most redirects of moved items followed for one request (a move of a move …). */
const MOVES_MAX = 3;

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
function refusalOf(json: unknown): {
  reason?: string;
  retryAfter?: number;
  message?: string;
  triesLeft?: number;
  issues?: unknown;
} {
  const error = (
    json as {
      error?:
        | string
        | {
            reason?: string;
            retryAfter?: number;
            message?: string;
            triesLeft?: unknown;
            issues?: unknown;
          };
    } | null
  )?.error;
  if (typeof error === "string") return error ? { reason: error.slice(0, 80) } : {};
  if (!error || typeof error !== "object") return {};
  const { triesLeft, ...rest } = error;
  return {
    ...rest,
    ...(typeof triesLeft === "number" && Number.isInteger(triesLeft) && triesLeft >= 0
      ? { triesLeft }
      : {}),
  };
}

/**
 * Pure and tested: a 401 that says the token is missing or no longer valid (refreshing helps).
 * A 401 about something else (a wrong current password, `wrong_password`) is the answer
 * itself: sending the same request again would only count the mistake twice.
 */
export function tokenRefusal(reason: string | undefined): boolean {
  return !reason || /token/i.test(reason);
}

/**
 * How a copy written now is kept (polish lane data): for good with `keep`, and by the offline
 * keeper alone when it asked ahead of time (`prefetch`); a page the member opens is theirs.
 */
const keeping = (opts: GetOptions): Pick<CachedResponse, "kept" | "keeper"> => ({
  kept: Boolean(opts.keep),
  keeper: Boolean(opts.keep && opts.prefetch),
});

/** Whether a copy, kept as it is, is to be put again as `keep` asks (keeping). */
const keptOtherwise = (row: CachedResponse, opts: GetOptions): boolean =>
  Boolean(opts.keep) && (!row.kept || (Boolean(row.keeper) && !opts.prefetch));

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
   * The access token for a request that began in `login`. Renewing it first may fail (offline, a
   * busy server): the request then never went out, and the error says so. A login that ended
   * meanwhile is a 401: the request is never sent with the next member's token.
   */
  private async token(login: number | undefined): Promise<string> {
    const token = await this.renewed(async () => this.opts.getAccessToken?.());
    if (!token || this.opts.login?.() !== login) {
      throw new ApiError("unauthorized", 401, { reason: "missing_token" });
    }
    return token;
  }

  /**
   * Whether a refused request can be sent again with another access token. The 401 is about the
   * one it was `sent` with: when another request has had that renewed meanwhile, the newer one is
   * tried; else it is renewed now. Each once for a request (`tried`): a refusal after that stands.
   */
  private async otherToken(
    sent: string | undefined,
    status: number,
    reason: string | undefined,
    tried: Set<"newer" | "renewed">,
  ): Promise<boolean> {
    const { getAccessToken, refreshTokens } = this.opts;
    if (status !== 401 || !sent || !refreshTokens || !tokenRefusal(reason)) return false;
    if (!tried.has("newer")) {
      tried.add("newer");
      const now = await this.renewed(async () => getAccessToken?.());
      if (now && now !== sent) return true;
    }
    if (tried.has("renewed")) return false;
    tried.add("renewed");
    return this.renewed(() => refreshTokens(sent));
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
  async store(
    path: string,
    opts: GetOptions,
    data: unknown,
    etag: string | null = null,
  ): Promise<boolean> {
    if (!this.opts.cache) return false;
    return this.opts.cache
      .put({
        key: this.cacheKey(path, opts),
        etag,
        body: JSON.stringify(data),
        fetchedAt: this.opts.now(),
        ...keeping(opts),
      })
      .then(
        () => true,
        () => false,
      );
  }

  /** This phone's copy of an answer; null where there is none that can be read. */
  private async copyOf<T>(key: string): Promise<{ row: CachedResponse; data: T } | null> {
    try {
      const row = await this.opts.cache?.get(key);
      return row ? { row, data: JSON.parse(row.body) as T } : null;
    } catch {
      return null;
    }
  }

  /**
   * The copy this phone has of an answer stays from now on, as that of a page opened does (also
   * one that the keeper alone kept until now).
   */
  async keep(path: string, opts: GetOptions = {}): Promise<void> {
    const mine = { ...opts, keep: true, prefetch: false };
    const hit = await this.copyOf(this.cacheKey(path, mine));
    if (!hit || !keptOtherwise(hit.row, mine)) return;
    await this.opts.cache?.put({ ...hit.row, ...keeping(mine) }).catch(() => undefined);
  }

  /** The keys (cacheKey) of this phone's copies that begin with `prefix`. */
  async copies(prefix: string): Promise<string[]> {
    return (await this.opts.cache?.keys(prefix)) ?? [];
  }

  /** The copy under `key` leaves this phone. */
  async forget(key: string): Promise<void> {
    await this.opts.cache?.delete(key);
  }

  /** The copies under `keys` are no longer kept for good: they go as other copies go (cache.ts). */
  async release(keys: readonly string[]): Promise<void> {
    if (keys.length) await this.opts.cache?.release(keys);
  }

  /** The cached copy alone (to draw instantly before revalidating). */
  async cached<T>(path: string, opts: GetOptions = {}): Promise<T | null> {
    if (opts.auth) return null;
    return (await this.copyOf<T>(this.cacheKey(path, opts)))?.data ?? null;
  }

  async get<T>(path: string, opts: GetOptions = {}): Promise<ApiResult<T>> {
    const key = this.cacheKey(path, opts);
    const cache = opts.auth ? null : (this.opts.cache ?? null);
    const hit = cache ? await this.copyOf<T>(key) : null;
    if (hit && opts.maxAgeMs !== undefined) {
      const age = this.opts.now() - hit.row.fetchedAt;
      // Under nought, the phone's clock was ahead when it was kept: its age is not known.
      if (age >= 0 && age < opts.maxAgeMs) {
        // What is to be kept stays, also when nobody had to be asked for it.
        if (keptOtherwise(hit.row, opts)) {
          await cache?.put({ ...hit.row, ...keeping(opts) }).catch(() => undefined);
        }
        return { data: hit.data, source: "recent", stale: false };
      }
    }
    const base = (await this.opts.baseUrl()).replace(/\/+$/, "");
    const search = buildQuery(this.withLang(opts));
    // Where it is asked for now: a moved item's new address once its 308 has been seen.
    let at = path;
    let url = `${base}${path}${search}`;
    let moves = 0;

    const login = this.opts.login?.();
    const tried = new Set<"newer" | "renewed">();
    let lastError: ApiError | null = null;
    for (let attempt = 0; attempt < this.opts.maxAttempts; attempt++) {
      // Given up by the caller (while this waited to try again): no further try.
      if (opts.signal?.aborted) break;
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Accept-Language": this.opts.locale(),
        ...(opts.fresh ? { "Cache-Control": "no-cache" } : null),
        ...(opts.prefetch ? { "X-VF-Prefetch": "1" } : null),
        ...this.opts.headers(),
      };
      if (hit?.row.etag) headers["If-None-Match"] = hit.row.etag;
      const token = opts.auth ? await this.token(login) : undefined;
      if (token) headers.Authorization = `Bearer ${token}`;

      let res: Answer;
      try {
        res = await this.ask(url, { method: "GET", headers, signal: opts.signal });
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
        const { row } = hit;
        // Put over the copy as it is (together): kept as it was, or as `keep` asks now.
        await cache
          ?.put({ ...row, fetchedAt: this.opts.now(), ...(opts.keep ? keeping(opts) : null) })
          .catch(() => undefined);
        return { data: hit.data, source: "revalidated", stale: false };
      }

      if (res.ok) {
        const to = res.redirectedTo ? pathUnder(base, res.redirectedTo) : null;
        const answeredAt = to ?? at;
        const move = moveIn(path, res.json, answeredAt === path ? null : answeredAt);
        const etag = res.headers.get("ETag");
        if (cache) {
          const row = { etag, body: res.text, fetchedAt: this.opts.now(), ...keeping(opts) };
          await cache.put({ key, ...row }).catch(() => undefined);
          // The new address has it too: the item's page opens there, offline as well.
          const newPath = move
            ? answeredAt === path
              ? nextPath(path, base, null, move.to)
              : answeredAt
            : null;
          if (newPath && newPath !== path) {
            // Kept there as the copy at the old address was kept, and as `keep` asks now.
            await cache
              .put(together(hit?.row, { key: this.cacheKey(newPath, opts), ...row }))
              .catch(() => undefined);
          }
        }
        if (move) itemMoved(move);
        const redirectedTo = res.redirectedTo ?? (at !== path ? `${base}${at}${search}` : null);
        return {
          data: res.json as T,
          source: "network",
          stale: false,
          ...(redirectedTo ? { redirectedTo } : {}),
        };
      }

      // A moved item's 308 that the phone did not follow by itself: followed here (§1.3).
      if (res.status >= 300 && res.status < 400 && moves < MOVES_MAX) {
        const next = nextPath(at, base, res.headers.get("Location"), movedBody(res.json));
        if (next && next !== at) {
          moves++;
          at = next;
          url = `${base}${next}${search}`;
          attempt--; // following the move is not a failed attempt
          continue;
        }
      }

      // The host's answer, not the API's: nothing is known of the page. Asked again, then the
      // phone's copy (which stays: a 410 of the host's withdraws nothing).
      if (hostRefused(res)) {
        lastError = hostRefusal();
        if (attempt + 1 < this.opts.maxAttempts) {
          await this.opts.sleep(backoffMs(attempt, this.opts.random));
          continue;
        }
        break;
      }

      const info = refusalOf(res.json);
      const code = codeForStatus(res.status);

      if (await this.otherToken(token, res.status, info.reason, tried)) {
        attempt--; // the refresh is not a failed attempt
        continue;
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
        const patience = opts.patienceMs ?? this.opts.maxRetryWaitMs;
        if (wait <= patience && attempt + 1 < this.opts.maxAttempts) {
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

    const why = lastError ?? new ApiError("offline", 0);
    if (hit) {
      // Opened by the member without an answer: a copy the keeper alone kept is theirs now.
      if (hit.row.kept && keptOtherwise(hit.row, opts)) {
        await cache?.put({ ...hit.row, ...keeping(opts) }).catch(() => undefined);
      }
      return { data: hit.data, source: "cache", stale: true, why };
    }
    throw why;
  }

  /**
   * Part-2 calls (JSON bodies, and the member's own GETs). Never cached, never retried
   * unchanged: a lost answer is the caller's to ask again. Only the host's refusal (hostRefused),
   * which the website never saw, is sent again, with backoff.
   */
  async send<T>(
    method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
    opts: { auth?: boolean } = {},
  ): Promise<T | null> {
    const login = this.opts.login?.();
    const tried = new Set<"newer" | "renewed">();
    let hostTries = 0;
    for (;;) {
      const token = opts.auth ? await this.token(login) : undefined;
      const res = await this.sent(method, path, body, token);
      if (res.ok) return res.status === 204 ? null : (res.json as T);
      // The host's answer (hostRefused): the request never reached the website, so sending it
      // again does nothing twice. After the last try, it is "unavailable", certainly not done.
      if (hostRefused(res)) {
        hostTries++;
        if (hostTries >= this.opts.maxAttempts) throw hostRefusal();
        await this.opts.sleep(backoffMs(hostTries - 1, this.opts.random));
        continue;
      }
      const info = refusalOf(res.json);
      // Only a token problem is refreshed and sent again (a wrong password is not: §7.4).
      if (await this.otherToken(token, res.status, info.reason, tried)) continue;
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

  /**
   * A form that anybody may send (Support): the website's answer as it came, for the page to read.
   * The member's login goes with it when there is one, and one that cannot be renewed now never
   * holds the form back: it says itself who writes. Throws "offline" when no answer came.
   */
  async submit(path: string, body: unknown): Promise<Pick<Answer, "status" | "json">> {
    let token: string | null | undefined;
    const asked = async () => {
      token = await this.opts.getAccessToken?.();
    };
    await atMost(LOGIN_WAITS_MS, asked());
    const { status, json } = await this.sent("POST", path, body, token ?? undefined);
    return { status, json };
  }

  /** One request with a body of ours, and its answer. */
  private async sent(method: string, path: string, body: unknown, token?: string) {
    const base = (await this.opts.baseUrl()).replace(/\/+$/, "");
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Accept-Language": this.opts.locale(),
      ...this.opts.headers(),
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    return this.ask(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  private ask(url: string, init: RequestInit): Promise<Answer> {
    return exchange(this.opts.fetch, url, init, this.opts.timeoutMs);
  }
}
