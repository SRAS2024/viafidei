/**
 * A polite, safe fetcher for reading parish websites (the parish website check).
 *
 * Safety (a parish's website is a value from OpenStreetMap: anyone can set it):
 *   - http and https only, ports 80 and 443 only, no credentials in the URL, no
 *     single-label or local host names (localhost, *.local, *.internal …).
 *   - Every address a host name resolves to must be public (no loopback, private, link-local,
 *     carrier-grade NAT, multicast, documentation, NAT64, IPv4-compatible, IPv4-translated or
 *     unique-local ranges; IPv4-mapped forms included). The check runs inside the
 *     connection's own DNS lookup, so the address connected to IS the address checked (no
 *     DNS-rebinding window).
 *   - Redirects are followed by hand (at most 5) and every hop is checked again, so a
 *     public page cannot bounce the fetcher into a private range. A hop into a giving or
 *     payment flow is never followed.
 *   - Time and size caps: 5 s to connect, 10 s per request in all. HTML only, decided from
 *     the Content-Type before the body is read. At most 3 MB of (inflated) bytes are read;
 *     style blocks and scripts other than JSON-LD are dropped, and at most 512 KB of what is
 *     left is kept, so a heavy site builder's page still yields its text.
 *   - Nothing here is a regular expression an attacker can make backtrack: robots.txt
 *     wildcards are matched by a linear scan, and rule length, rule count and path length
 *     are capped.
 *   - A run's deadline and request budget: past either, no new request starts and no pacing
 *     wait runs past the deadline, so a run winds down on its own.
 *
 * Politeness:
 *   - robots.txt is read once per site per run (each cron run is a fresh process; RFC 9309:
 *     the group naming our product token exactly, else "*"; the longest matching rule wins,
 *     Allow on a tie; a 4xx robots.txt allows all, except 429; a 5xx, a 429 or an
 *     unreachable one disallows all for this run). A Crawl-delay is honoured up to 30 s; a
 *     longer one skips the site.
 *   - At most one request a second to one host name AND to one server address (many parish
 *     domains share a server), and at most two at once to one server.
 *   - A 429, or a 503 with Retry-After, leaves the site alone for the rest of the run.
 *   - A site that fails twice in a run is left alone for the rest of the run.
 *   - One fixed user agent that names us and links to the site.
 */
import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { Agent, request } from "undici";

import { GIVING_PATTERN, stripHeavyHtml } from "./site-address";

export const PARISH_CHECK_USER_AGENT =
  "Mozilla/5.0 (compatible; ViaFideiParishCheck/1.0; +https://etviafidei.com)";
/** The product token robots.txt groups are matched against (exactly, any case). */
const ROBOTS_TOKEN = "viafideiparishcheck";

const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  BLOCKED.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 96], // unspecified, loopback and IPv4-compatible (::a.b.c.d)
  ["::ffff:0:0:0", 96], // IPv4-translated
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  BLOCKED.addSubnet(net, prefix, "ipv6");
}

/** True when an IP address is on the public internet. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  return !BLOCKED.check(address, family === 4 ? "ipv4" : "ipv6");
}

export type FetchFailure =
  | "bad-url"
  | "blocked-address"
  | "unreachable"
  | "tls-error"
  | "timeout"
  | "http-error"
  | "not-html"
  | "too-many-redirects"
  | "giving-redirect"
  | "robots-disallowed"
  | "host-backoff"
  | "budget";

export interface FetchedHtml {
  ok: true;
  /** The URL the page was finally read from (after redirects). */
  url: string;
  status: number;
  /** The page's HTML without style blocks and scripts other than JSON-LD. */
  html: string;
  truncated: boolean;
  /** True when a conditional re-check answered 304: the page is unchanged (html is ""). */
  notModified?: boolean;
  /** The page's validators, for the next conditional re-check. */
  etag?: string | null;
  lastModified?: string | null;
}

/** Validators from an earlier read: sent as If-None-Match / If-Modified-Since. */
export interface Conditional {
  etag?: string | null;
  lastModified?: string | null;
}

export interface FetchError {
  ok: false;
  reason: FetchFailure;
  status?: number;
  detail: string;
  url: string;
}

export type FetchResult = FetchedHtml | FetchError;

export interface SafeFetcherOptions {
  userAgent?: string;
  /** Milliseconds between two requests to one host or one server (default 1000). */
  hostIntervalMs?: number;
  /** Requests at once to one server address (default 2). */
  perServer?: number;
  /** Per request in all (default 10 000). */
  timeoutMs?: number;
  connectTimeoutMs?: number;
  /** Bytes of the page kept after heavy blocks are dropped (default 512 KB). */
  maxBytes?: number;
  /** Bytes read from the wire, inflated (default 3 MB). */
  maxRawBytes?: number;
  maxRedirects?: number;
  /** No request starts after this time (ms since the epoch). */
  deadline?: number;
  /** No request starts once this many were made. */
  maxRequests?: number;
  /** Ports allowed (default 80 and 443; tests add their own). */
  ports?: ReadonlyArray<number>;
  /** The address rule (default `isPublicAddress`; tests may allow loopback). */
  addressAllowed?: (address: string) => boolean;
  /** Host-name rule (default: dotted, not local; tests may allow "localhost"). */
  hostAllowed?: (host: string) => boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const LOCAL_HOST =
  /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|localdomain|test|invalid|example|onion|arpa)$/i;

function defaultHostAllowed(host: string): boolean {
  return host.includes(".") && !LOCAL_HOST.test(host) && !/^[\d.]+$/.test(host);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsPolicy {
  rules: RobotsRule[];
  /** Seconds, when the site asks for one. */
  crawlDelay: number | null;
  /** True when robots.txt could not be read for a server reason: nothing may be read now. */
  disallowAll: boolean;
  /** True when the site did not answer at all (robots.txt unreachable). */
  unreachable?: boolean;
  /** True when the site's address is not public (nothing is ever read from it). */
  blocked?: boolean;
  /** True when the site asked us to slow down (429): nothing more this run. */
  throttled?: boolean;
  /** True when the site's certificate could not be verified. */
  tls?: boolean;
}

/** Rules longer than this are ignored; at most MAX_RULES are kept; paths are cut here. */
const MAX_RULE_LENGTH = 512;
const MAX_RULES = 500;
const MAX_PATH_LENGTH = 2048;

/**
 * RFC 9309 groups: the rules of the group naming our product token exactly (any case),
 * else of "*". Rules longer than 512 characters are ignored and at most 500 are kept.
 */
export function parseRobots(text: string, token = ROBOTS_TOKEN): RobotsPolicy {
  type Group = { agents: string[]; rules: RobotsRule[]; crawlDelay: number | null };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const hash = raw.indexOf("#");
    const line = (hash >= 0 ? raw.slice(0, hash) : raw).trim();
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" || key === "disallow") {
      if (value && value.length <= MAX_RULE_LENGTH && current.rules.length < MAX_RULES) {
        current.rules.push({ allow: key === "allow", path: value });
      }
    } else if (key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  const want = token.toLowerCase();
  const ours = groups.filter((g) => g.agents.some((a) => a !== "" && a === want));
  const chosen = ours.length > 0 ? ours : groups.filter((g) => g.agents.includes("*"));
  return {
    rules: chosen.flatMap((g) => g.rules).slice(0, MAX_RULES),
    crawlDelay: chosen.find((g) => g.crawlDelay !== null)?.crawlDelay ?? null,
    disallowAll: false,
  };
}

/**
 * Whether a robots pattern matches a path, and how specific it is (the pattern's length),
 * or -1. Linear: "*" is the only wildcard, so the pieces between stars are found left to
 * right with indexOf, never backtracking; a trailing "$" anchors the end.
 */
export function robotsPatternMatch(pattern: string, path: string): number {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const pieces = body.split("*");
  const first = pieces[0]!;
  if (!path.startsWith(first)) return -1;
  let pos = first.length;
  if (pieces.length === 1) {
    return !anchored || pos === path.length ? pattern.length : -1;
  }
  for (let k = 1; k < pieces.length; k++) {
    const piece = pieces[k]!;
    const last = k === pieces.length - 1;
    if (last && anchored) {
      // The final piece must end the path, after everything matched so far.
      if (path.length - piece.length < pos || !path.endsWith(piece)) return -1;
      return pattern.length;
    }
    if (piece === "") continue;
    const at = path.indexOf(piece, pos);
    if (at < 0) return -1;
    pos = at + piece.length;
  }
  return pattern.length;
}

/** Whether robots.txt lets us read a path ("/contact?x=1"). */
export function robotsAllows(policy: RobotsPolicy, pathAndQuery: string): boolean {
  if (policy.disallowAll) return false;
  if (pathAndQuery === "/robots.txt") return true;
  const path = pathAndQuery.slice(0, MAX_PATH_LENGTH);
  let best = -1;
  let allowed = true;
  for (const rule of policy.rules) {
    const len = robotsPatternMatch(rule.path, path);
    if (len < 0) continue;
    if (len > best || (len === best && rule.allow)) {
      best = len;
      allowed = rule.allow;
    }
  }
  return allowed;
}

/** The charset a response declares (header first, then the page's own meta tag). */
function charsetOf(contentType: string, head: Buffer): string {
  const header = /charset=["']?([\w-]{1,40})/i.exec(contentType)?.[1];
  if (header) return header.toLowerCase();
  const meta = /<meta[^>]{0,200}charset=["']?([\w-]{1,40})/i.exec(head.toString("latin1"))?.[1];
  return (meta ?? "utf-8").toLowerCase();
}

function decode(bytes: Buffer, charset: string): string {
  try {
    return new TextDecoder(charset, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** Seconds a Retry-After header asks for (seconds or an HTTP date), capped at 10 minutes. */
function retryAfterSeconds(value: string | null, now: number): number | null {
  if (!value) return null;
  const n = Number(value);
  const seconds = Number.isFinite(n) ? n : (Date.parse(value) - now) / 1000;
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.min(600, Math.ceil(seconds));
}

const TLS_CODE = /^(?:CERT_|UNABLE_TO_|ERR_TLS|DEPTH_ZERO_SELF_SIGNED|SELF_SIGNED|ERR_SSL)/;

const HTML_TYPE = /text\/html|application\/xhtml/i;

export class SafeFetcher {
  private readonly opts: Required<
    Omit<SafeFetcherOptions, "now" | "sleep" | "deadline" | "maxRequests">
  >;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly agent: Agent;
  private readonly nextSlot = new Map<string, number>();
  private readonly inFlight = new Map<string, number>();
  private readonly robots = new Map<string, { policy: RobotsPolicy; at: number }>();
  private readonly failures = new Map<string, number>();
  /** Resolved addresses per host name for 5 minutes (still checked on every use). */
  private readonly dns = new Map<string, { addresses: LookupAddress[]; at: number }>();
  /** No request starts after this (ms since the epoch); Infinity when unset. */
  deadline: number;
  /** No request starts once this many were made; Infinity when unset. */
  maxRequests: number;
  /** Requests made (robots.txt included), for the run's metrics. */
  requests = 0;

  constructor(options: SafeFetcherOptions = {}) {
    this.opts = {
      userAgent: options.userAgent ?? PARISH_CHECK_USER_AGENT,
      hostIntervalMs: options.hostIntervalMs ?? 1000,
      perServer: options.perServer ?? 2,
      timeoutMs: options.timeoutMs ?? 10_000,
      connectTimeoutMs: options.connectTimeoutMs ?? 5000,
      maxBytes: options.maxBytes ?? 512_000,
      maxRawBytes: options.maxRawBytes ?? 3_000_000,
      maxRedirects: options.maxRedirects ?? 5,
      ports: options.ports ?? [80, 443],
      addressAllowed: options.addressAllowed ?? isPublicAddress,
      hostAllowed: options.hostAllowed ?? defaultHostAllowed,
    };
    this.deadline = options.deadline ?? Number.POSITIVE_INFINITY;
    this.maxRequests = options.maxRequests ?? Number.POSITIVE_INFINITY;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    const allowed = this.opts.addressAllowed;
    // The connection's own lookup: every address must pass, or the connection is refused.
    // Answers are cached for 5 minutes (one site's pages share one lookup).
    const lookup = (
      hostname: string,
      options: { all?: boolean } | number | undefined,
      callback: (...args: unknown[]) => void,
    ) => {
      this.resolve(hostname)
        .then((addresses) => {
          if (addresses.length === 0 || addresses.some((a) => !allowed(a.address))) {
            return callback(
              Object.assign(new Error(`${hostname} resolves to a non-public address`), {
                code: "EBLOCKEDADDRESS",
              }),
            );
          }
          if (typeof options === "object" && options?.all) return callback(null, addresses);
          return callback(null, addresses[0]!.address, addresses[0]!.family);
        })
        .catch((err) => callback(err));
    };
    this.agent = new Agent({
      connect: { timeout: this.opts.connectTimeoutMs, lookup: lookup as never },
      headersTimeout: this.opts.timeoutMs,
      bodyTimeout: this.opts.timeoutMs,
      keepAliveTimeout: 4000,
      connections: 2,
      maxRedirections: 0,
    });
  }

  /** A host name's addresses, cached for 5 minutes. */
  private resolve(hostname: string): Promise<LookupAddress[]> {
    const hit = this.dns.get(hostname);
    if (hit && this.now() - hit.at < 5 * 60 * 1000) return Promise.resolve(hit.addresses);
    return new Promise((resolveP, reject) => {
      dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
        if (err) return reject(err);
        if (addresses.length > 0) {
          if (this.dns.size > 2000) this.dns.clear();
          this.dns.set(hostname, { addresses, at: this.now() });
        }
        resolveP(addresses);
      });
    });
  }

  async close(): Promise<void> {
    await this.agent.close().catch(() => undefined);
  }

  /** Why a URL may not be requested at all, or null. IP literals are checked here. */
  urlProblem(raw: string): string | null {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return "does not parse";
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return "not http(s)";
    if (url.username || url.password) return "has credentials";
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (isIP(host) && !this.opts.addressAllowed(host)) return "non-public address";
    if (!isIP(host) && !this.opts.hostAllowed(host)) return "local host name";
    const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
    return this.opts.ports.includes(port) ? null : `port ${port}`;
  }

  /** True when the run's deadline or request budget is spent (no request starts). */
  spent(): boolean {
    return this.now() >= this.deadline || this.requests >= this.maxRequests;
  }

  /**
   * Waits for the next slot of every key (the host name and the server's address), shared
   * by every caller of this fetcher. Returns false instead of waiting past the deadline.
   */
  private async pace(keys: readonly string[], intervalMs: number): Promise<boolean> {
    const now = this.now();
    const at = Math.max(now, ...keys.map((k) => this.nextSlot.get(k) ?? 0));
    if (at >= this.deadline) return false;
    for (const k of keys) this.nextSlot.set(k, at + intervalMs);
    if (at > now) await this.sleep(at - now);
    return true;
  }

  /** True when this host has failed twice in this run (left alone until the next run). */
  hostBackedOff(url: string): boolean {
    return (this.failures.get(hostOf(url)) ?? 0) >= 2;
  }

  private noteFailure(url: string, times = 1): void {
    const host = hostOf(url);
    this.failures.set(host, (this.failures.get(host) ?? 0) + times);
  }

  /**
   * One GET, no redirects followed. The Content-Type is checked before the body is read.
   * Compressed answers (gzip, deflate, br) are inflated as they stream; at most
   * maxRawBytes inflated bytes are read (a compression bomb stops there).
   */
  private async once(
    url: string,
    kind: "html" | "robots",
    conditional?: Conditional,
  ): Promise<{
    status: number;
    contentType: string;
    location?: string;
    body: Buffer | null;
    truncated: boolean;
    etag: string | null;
    lastModified: string | null;
    retryAfter: string | null;
    wrongType?: boolean;
    refused?: "budget";
  }> {
    const host = hostOf(url);
    const robots = this.robots.get(new URL(url).origin)?.policy;
    const delayMs =
      robots?.crawlDelay != null
        ? Math.max(this.opts.hostIntervalMs, robots.crawlDelay * 1000)
        : this.opts.hostIntervalMs;
    const empty = {
      status: 0,
      contentType: "",
      body: null,
      truncated: false,
      etag: null,
      lastModified: null,
      retryAfter: null,
    };
    if (this.spent()) return { ...empty, refused: "budget" as const };
    // Pace by host name and by the server's address (several domains, one server).
    let server: string | null = null;
    const bare = host.replace(/^\[|\]$/g, "");
    if (isIP(bare)) server = bare;
    else {
      const addresses = await this.resolve(host).catch(() => [] as LookupAddress[]);
      server = addresses[0]?.address ?? null;
    }
    const keys = server ? [`host:${host}`, `ip:${server}`] : [`host:${host}`];
    if (server) {
      while ((this.inFlight.get(server) ?? 0) >= this.opts.perServer) {
        if (this.now() >= this.deadline) return { ...empty, refused: "budget" as const };
        await this.sleep(200);
      }
    }
    if (!(await this.pace(keys, delayMs)) || this.spent()) {
      return { ...empty, refused: "budget" as const };
    }
    this.requests += 1;
    if (server) this.inFlight.set(server, (this.inFlight.get(server) ?? 0) + 1);
    try {
      const res = await request(url, {
        dispatcher: this.agent,
        method: "GET",
        headers: {
          "user-agent": this.opts.userAgent,
          accept:
            kind === "html" ? "text/html,application/xhtml+xml;q=0.9" : "text/plain,*/*;q=0.5",
          "accept-language": "*",
          "accept-encoding": "gzip, deflate, br",
          ...(conditional?.etag ? { "if-none-match": conditional.etag } : {}),
          ...(conditional?.lastModified ? { "if-modified-since": conditional.lastModified } : {}),
        },
        signal: AbortSignal.timeout(this.opts.timeoutMs),
      });
      res.body.on("error", () => undefined);
      const header = (name: string) => {
        const v = res.headers[name];
        return (Array.isArray(v) ? v[0] : v) ?? null;
      };
      const contentType = String(header("content-type") ?? "");
      const base = {
        status: res.statusCode,
        contentType,
        body: null,
        truncated: false,
        etag: header("etag"),
        lastModified: header("last-modified"),
        retryAfter: header("retry-after"),
      };
      if (res.statusCode < 200 || res.statusCode >= 300) {
        await res.body.dump().catch(() => undefined);
        return { ...base, location: header("location") ?? undefined };
      }
      if (kind === "html" && !HTML_TYPE.test(contentType)) {
        await res.body.dump().catch(() => undefined);
        return { ...base, wrongType: true };
      }
      const encoding = String(header("content-encoding") ?? "")
        .toLowerCase()
        .trim();
      const inflate =
        encoding === "gzip" || encoding === "x-gzip"
          ? createGunzip()
          : encoding === "deflate"
            ? createInflate()
            : encoding === "br"
              ? createBrotliDecompress()
              : null;
      // pipeline() carries an error or an early stop from either stream to the other and
      // swallows it here (an early stop is the byte cap, not a failure).
      const stream: Readable = inflate ? pipeline(res.body, inflate, () => undefined) : res.body;
      const cap = kind === "html" ? this.opts.maxRawBytes : 256_000;
      const chunks: Buffer[] = [];
      let size = 0;
      let truncated = false;
      try {
        for await (const chunk of stream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
          if (size + buf.length > cap) {
            chunks.push(buf.subarray(0, cap - size));
            size = cap;
            truncated = true;
            break;
          }
          chunks.push(buf);
          size += buf.length;
        }
      } catch (err) {
        // A broken compressed stream after some bytes: keep what was read.
        if (size === 0) throw err;
        truncated = true;
      } finally {
        if (truncated || inflate) {
          inflate?.destroy();
          if (!res.body.destroyed) res.body.destroy();
        }
      }
      return { ...base, body: Buffer.concat(chunks), truncated };
    } finally {
      if (server) this.inFlight.set(server, Math.max(0, (this.inFlight.get(server) ?? 1) - 1));
    }
  }

  /** GET with redirects followed by hand, each hop checked. */
  private async get(
    raw: string,
    kind: "html" | "robots",
    conditional?: Conditional,
  ): Promise<FetchResult> {
    let url = raw;
    for (let hop = 0; hop <= this.opts.maxRedirects; hop++) {
      const problem = this.urlProblem(url);
      if (problem) {
        return {
          ok: false,
          reason: problem === "non-public address" ? "blocked-address" : "bad-url",
          detail: problem,
          url,
        };
      }
      if (hop > 0 && kind === "html" && GIVING_PATTERN.test(url)) {
        return {
          ok: false,
          reason: "giving-redirect",
          detail: "redirects into a giving flow",
          url,
        };
      }
      if (kind === "html") {
        if (this.hostBackedOff(url)) {
          return { ok: false, reason: "host-backoff", detail: "left alone for this run", url };
        }
        // Every hop's own site must allow it before it is requested (a redirect may cross sites).
        const policy = await this.robotsFor(url);
        const u = new URL(url);
        if (policy.blocked) {
          return {
            ok: false,
            reason: "blocked-address",
            detail: "resolves to a non-public address",
            url,
          };
        }
        if (policy.throttled) {
          return {
            ok: false,
            reason: "http-error",
            status: 429,
            detail: "the site asked us to slow down",
            url,
          };
        }
        if (policy.unreachable) {
          return {
            ok: false,
            reason: policy.tls ? "tls-error" : "unreachable",
            detail: policy.tls
              ? "the site's certificate could not be verified"
              : "the site did not answer",
            url,
          };
        }
        if (!robotsAllows(policy, `${u.pathname}${u.search}`) || (policy.crawlDelay ?? 0) > 30) {
          return {
            ok: false,
            reason: "robots-disallowed",
            detail: policy.disallowAll
              ? "robots.txt unreadable (server error)"
              : (policy.crawlDelay ?? 0) > 30
                ? `crawl delay ${policy.crawlDelay} s`
                : "disallowed by robots.txt",
            url,
          };
        }
      }
      let res: Awaited<ReturnType<SafeFetcher["once"]>>;
      try {
        // Validators belong to the URL they were read from: sent on the first hop only.
        res = await this.once(url, kind, hop === 0 ? conditional : undefined);
      } catch (err) {
        const code = String(
          (err as { code?: string; cause?: { code?: string } })?.cause?.code ??
            (err as { code?: string })?.code ??
            (err instanceof Error ? err.name : "error"),
        );
        if (code === "EBLOCKEDADDRESS") {
          return {
            ok: false,
            reason: "blocked-address",
            detail: "resolves to a non-public address",
            url,
          };
        }
        this.noteFailure(url);
        if (TLS_CODE.test(code)) {
          return { ok: false, reason: "tls-error", detail: code, url };
        }
        const timeout = /timeout|abort/i.test(code);
        return {
          ok: false,
          reason: timeout ? "timeout" : "unreachable",
          detail: code,
          url,
        };
      }
      if (res.refused) {
        return {
          ok: false,
          reason: "budget",
          detail: "the run's time or request budget is spent",
          url,
        };
      }
      if (res.status === 304) {
        return {
          ok: true,
          url,
          status: 304,
          html: "",
          truncated: false,
          notModified: true,
          etag: res.etag ?? conditional?.etag ?? null,
          lastModified: res.lastModified ?? conditional?.lastModified ?? null,
        };
      }
      if (res.status === 429 || (res.status === 503 && res.retryAfter)) {
        // Asked to slow down: nothing more from this site in this run.
        const wait = retryAfterSeconds(res.retryAfter, this.now()) ?? 60;
        this.nextSlot.set(`host:${hostOf(url)}`, this.now() + wait * 1000);
        this.noteFailure(url, 2);
        return {
          ok: false,
          reason: "http-error",
          status: res.status,
          detail: `HTTP ${res.status} (asked to slow down)`,
          url,
        };
      }
      if (res.status >= 300 && res.status < 400) {
        if (!res.location) {
          return {
            ok: false,
            reason: "http-error",
            status: res.status,
            detail: "redirect without a location",
            url,
          };
        }
        try {
          url = new URL(res.location, url).href;
        } catch {
          return { ok: false, reason: "bad-url", detail: "redirect does not parse", url };
        }
        continue;
      }
      if (res.wrongType) {
        return {
          ok: false,
          reason: "not-html",
          status: res.status,
          detail: res.contentType || "no type",
          url,
        };
      }
      if (!res.body) {
        if (res.status >= 500) this.noteFailure(url);
        return {
          ok: false,
          reason: "http-error",
          status: res.status,
          detail: `HTTP ${res.status}`,
          url,
        };
      }
      const charset = charsetOf(res.contentType, res.body.subarray(0, 2048));
      const text = decode(res.body, charset);
      if (kind === "robots") {
        return { ok: true, url, status: res.status, html: text, truncated: res.truncated };
      }
      // Style blocks and scripts other than JSON-LD carry no address: dropped before the cap.
      const light = stripHeavyHtml(text);
      const html = light.length > this.opts.maxBytes ? light.slice(0, this.opts.maxBytes) : light;
      return {
        ok: true,
        url,
        status: res.status,
        html,
        truncated: res.truncated || light.length > this.opts.maxBytes,
        etag: res.etag ?? null,
        lastModified: res.lastModified ?? null,
      };
    }
    return {
      ok: false,
      reason: "too-many-redirects",
      detail: `more than ${this.opts.maxRedirects}`,
      url,
    };
  }

  /** The site's robots policy, read at most once per run (per 24 h in a long process). */
  async robotsFor(raw: string): Promise<RobotsPolicy> {
    const origin = new URL(raw).origin;
    const cached = this.robots.get(origin);
    if (cached && this.now() - cached.at < 24 * 60 * 60 * 1000) return cached.policy;
    const res = await this.get(`${origin}/robots.txt`, "robots");
    let policy: RobotsPolicy;
    if (res.ok) policy = parseRobots(res.html);
    else if (res.reason === "budget") {
      // Not read because the run is ending: not cached, nothing allowed now.
      return { rules: [], crawlDelay: null, disallowAll: true };
    } else if (res.reason === "http-error" && res.status === 429) {
      policy = { rules: [], crawlDelay: null, disallowAll: true, throttled: true };
    } else if (res.reason === "http-error" && res.status && res.status >= 400 && res.status < 500) {
      policy = { rules: [], crawlDelay: null, disallowAll: false }; // no robots.txt: all allowed
    } else if (res.reason === "bad-url" || res.reason === "blocked-address") {
      policy = { rules: [], crawlDelay: null, disallowAll: true, blocked: true };
    } else {
      // 5xx, unreachable, a timeout, a redirect loop: nothing may be read for now (RFC 9309 §2.3.1.4).
      policy = {
        rules: [],
        crawlDelay: null,
        disallowAll: true,
        unreachable:
          res.reason === "unreachable" || res.reason === "timeout" || res.reason === "tls-error",
        tls: res.reason === "tls-error",
      };
    }
    this.robots.set(origin, { policy, at: this.now() });
    return policy;
  }

  /**
   * A page's HTML, when every hop is safe and its site's robots.txt allows it (checked
   * before each request). A Crawl-delay over 30 s skips the site (robots-disallowed).
   */
  async fetchHtml(raw: string, conditional?: Conditional): Promise<FetchResult> {
    const problem = this.urlProblem(raw);
    if (problem) {
      return {
        ok: false,
        reason: problem === "non-public address" ? "blocked-address" : "bad-url",
        detail: problem,
        url: raw,
      };
    }
    if (this.spent()) {
      return {
        ok: false,
        reason: "budget",
        detail: "the run's time or request budget is spent",
        url: raw,
      };
    }
    return this.get(raw, "html", conditional);
  }
}
