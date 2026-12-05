/**
 * A polite, safe fetcher for reading parish websites (the website address-match lane).
 *
 * Safety (a parish's website is a value from OpenStreetMap: anyone can set it):
 *   - http and https only, ports 80 and 443 only, no credentials in the URL, no
 *     single-label or local host names (localhost, *.local, *.internal …).
 *   - Every address a host name resolves to must be public (no loopback, private, link-local,
 *     carrier-grade NAT, multicast, documentation, NAT64 or unique-local ranges, IPv4-mapped
 *     forms included). The check runs inside the connection's own DNS lookup, so the
 *     address connected to IS the address checked (no DNS-rebinding window).
 *   - Redirects are followed by hand (at most 5) and every hop is checked again, so a
 *     public page cannot bounce the fetcher into a private range. A hop into a giving or
 *     payment flow is never followed.
 *   - Time and size caps: 5 s to connect, 10 s per request in all, 1.5 MB per page
 *     (the rest is not read), HTML only.
 *
 * Politeness:
 *   - robots.txt is read once per site per 24 h (RFC 9309: our group, else "*"; the longest
 *     matching rule wins, Allow on a tie; a 4xx robots.txt allows all; a 5xx or an
 *     unreachable one disallows all for now). A Crawl-delay is honoured up to 30 s; a
 *     longer one skips the site.
 *   - At least 2 s between requests to one host (or its crawl delay), across all callers.
 *   - A site that fails twice in a run is left alone for the rest of the run.
 *   - One fixed user agent that names us and links to the site.
 */
import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

import { Agent, request } from "undici";

import { GIVING_PATTERN } from "./site-address";

export const PARISH_CHECK_USER_AGENT =
  "Mozilla/5.0 (compatible; ViaFideiParishCheck/1.0; +https://etviafidei.com)";
/** The product token robots.txt groups are matched against. */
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
  ["::", 128],
  ["::1", 128],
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
  | "timeout"
  | "http-error"
  | "not-html"
  | "too-many-redirects"
  | "giving-redirect"
  | "robots-disallowed"
  | "host-backoff";

export interface FetchedHtml {
  ok: true;
  /** The URL the page was finally read from (after redirects). */
  url: string;
  status: number;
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
  /** Milliseconds between two requests to one host (default 1000: one request a second). */
  hostIntervalMs?: number;
  /** Per request in all (default 10 000). */
  timeoutMs?: number;
  connectTimeoutMs?: number;
  /** Bytes read per page, after decompression (default 512 KB). */
  maxBytes?: number;
  maxRedirects?: number;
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
}

/** RFC 9309 groups: the rules of the group naming `token`, else of "*". */
export function parseRobots(text: string, token = ROBOTS_TOKEN): RobotsPolicy {
  type Group = { agents: string[]; rules: RobotsRule[]; crawlDelay: number | null };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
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
      if (value) current.rules.push({ allow: key === "allow", path: value });
    } else if (key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  const ours = groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  const chosen = ours.length > 0 ? ours : groups.filter((g) => g.agents.includes("*"));
  return {
    rules: chosen.flatMap((g) => g.rules),
    crawlDelay: chosen.find((g) => g.crawlDelay !== null)?.crawlDelay ?? null,
    disallowAll: false,
  };
}

function ruleMatches(pattern: string, path: string): number {
  // "*" is any run of characters; a trailing "$" anchors the end. Returns the matched
  // pattern's length (its specificity) or -1.
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp(
    `^${body
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")}${anchored ? "$" : ""}`,
  );
  return re.test(path) ? pattern.length : -1;
}

/** Whether robots.txt lets us read a path ("/contact?x=1"). */
export function robotsAllows(policy: RobotsPolicy, pathAndQuery: string): boolean {
  if (policy.disallowAll) return false;
  if (pathAndQuery === "/robots.txt") return true;
  let best = -1;
  let allowed = true;
  for (const rule of policy.rules) {
    const len = ruleMatches(rule.path, pathAndQuery);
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
  const header = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (header) return header.toLowerCase();
  const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head.toString("latin1"))?.[1];
  return (meta ?? "utf-8").toLowerCase();
}

function decode(bytes: Buffer, charset: string): string {
  try {
    return new TextDecoder(charset, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export class SafeFetcher {
  private readonly opts: Required<Omit<SafeFetcherOptions, "now" | "sleep">>;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly agent: Agent;
  private readonly nextSlot = new Map<string, number>();
  private readonly robots = new Map<string, { policy: RobotsPolicy; at: number }>();
  private readonly failures = new Map<string, number>();
  /** Resolved addresses per host name for 5 minutes (still checked on every use). */
  private readonly dns = new Map<string, { addresses: LookupAddress[]; at: number }>();
  /** Requests made (robots.txt included), for the run's metrics. */
  requests = 0;

  constructor(options: SafeFetcherOptions = {}) {
    this.opts = {
      userAgent: options.userAgent ?? PARISH_CHECK_USER_AGENT,
      hostIntervalMs: options.hostIntervalMs ?? 1000,
      timeoutMs: options.timeoutMs ?? 10_000,
      connectTimeoutMs: options.connectTimeoutMs ?? 5000,
      maxBytes: options.maxBytes ?? 512_000,
      maxRedirects: options.maxRedirects ?? 5,
      ports: options.ports ?? [80, 443],
      addressAllowed: options.addressAllowed ?? isPublicAddress,
      hostAllowed: options.hostAllowed ?? defaultHostAllowed,
    };
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    const allowed = this.opts.addressAllowed;
    const dnsCache = this.dns;
    const clock = this.now;
    // The connection's own lookup: every address must pass, or the connection is refused.
    // Answers are cached for 5 minutes (one site's pages share one lookup).
    const lookup = (
      hostname: string,
      options: { all?: boolean } | number | undefined,
      callback: (...args: unknown[]) => void,
    ) => {
      const resolved = (err: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => {
        if (err) return callback(err);
        if (addresses.length === 0 || addresses.some((a) => !allowed(a.address))) {
          return callback(
            Object.assign(new Error(`${hostname} resolves to a non-public address`), {
              code: "EBLOCKEDADDRESS",
            }),
          );
        }
        if (typeof options === "object" && options?.all) return callback(null, addresses);
        return callback(null, addresses[0]!.address, addresses[0]!.family);
      };
      const hit = dnsCache.get(hostname);
      if (hit && clock() - hit.at < 5 * 60 * 1000) return resolved(null, hit.addresses);
      dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
        if (!err && addresses.length > 0) {
          if (dnsCache.size > 2000) dnsCache.clear();
          dnsCache.set(hostname, { addresses, at: clock() });
        }
        resolved(err, addresses);
      });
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

  /** Waits for this host's next slot (shared by every caller of this fetcher). */
  private async pace(host: string, intervalMs: number): Promise<void> {
    const now = this.now();
    const at = Math.max(now, this.nextSlot.get(host) ?? 0);
    this.nextSlot.set(host, at + intervalMs);
    if (at > now) await this.sleep(at - now);
  }

  /** True when this host has failed twice in this run (left alone until the next run). */
  hostBackedOff(url: string): boolean {
    return (this.failures.get(hostOf(url)) ?? 0) >= 2;
  }

  private noteFailure(url: string): void {
    const host = hostOf(url);
    this.failures.set(host, (this.failures.get(host) ?? 0) + 1);
  }

  /**
   * One GET, no redirects followed. Compressed answers (gzip, deflate, br) are inflated as
   * they stream and the byte cap counts the inflated bytes, so a small compressed bomb
   * stops at the cap like any page.
   */
  private async once(url: string, accept: string, maxBytes: number, conditional?: Conditional) {
    const host = hostOf(url);
    const robots = this.robots.get(new URL(url).origin)?.policy;
    const delayMs =
      robots?.crawlDelay != null
        ? Math.max(this.opts.hostIntervalMs, robots.crawlDelay * 1000)
        : this.opts.hostIntervalMs;
    await this.pace(host, delayMs);
    this.requests += 1;
    const res = await request(url, {
      dispatcher: this.agent,
      method: "GET",
      headers: {
        "user-agent": this.opts.userAgent,
        accept,
        "accept-language": "*",
        "accept-encoding": "gzip, deflate, br",
        ...(conditional?.etag ? { "if-none-match": conditional.etag } : {}),
        ...(conditional?.lastModified ? { "if-modified-since": conditional.lastModified } : {}),
      },
      signal: AbortSignal.timeout(this.opts.timeoutMs),
    });
    const location = res.headers.location;
    const contentType = String(res.headers["content-type"] ?? "");
    const header = (name: string) => {
      const v = res.headers[name];
      return (Array.isArray(v) ? v[0] : v) ?? null;
    };
    const validators = { etag: header("etag"), lastModified: header("last-modified") };
    if (res.statusCode === 304) {
      await res.body.dump().catch(() => undefined);
      return {
        status: 304,
        location: undefined,
        contentType,
        body: null,
        truncated: false,
        ...validators,
      };
    }
    if (res.statusCode >= 300 && res.statusCode < 400) {
      await res.body.dump().catch(() => undefined);
      return {
        status: res.statusCode,
        location: Array.isArray(location) ? location[0] : location,
        contentType,
        body: null,
        truncated: false,
        ...validators,
      };
    }
    if (res.statusCode < 200 || res.statusCode >= 300) {
      await res.body.dump().catch(() => undefined);
      return {
        status: res.statusCode,
        location: undefined,
        contentType,
        body: null,
        truncated: false,
        ...validators,
      };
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
    res.body.on("error", () => undefined);
    const stream: Readable = inflate ? pipeline(res.body, inflate, () => undefined) : res.body;
    const chunks: Buffer[] = [];
    let size = 0;
    let truncated = false;
    try {
      for await (const chunk of stream) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        if (size + buf.length > maxBytes) {
          chunks.push(buf.subarray(0, maxBytes - size));
          size = maxBytes;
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
    return {
      status: res.statusCode,
      location: undefined,
      contentType,
      body: Buffer.concat(chunks),
      truncated,
      ...validators,
    };
  }

  /** GET with redirects followed by hand, each hop checked. */
  private async get(
    raw: string,
    kind: "html" | "robots",
    conditional?: Conditional,
  ): Promise<FetchResult> {
    let url = raw;
    const accept =
      kind === "html" ? "text/html,application/xhtml+xml;q=0.9" : "text/plain,*/*;q=0.5";
    const maxBytes = kind === "html" ? this.opts.maxBytes : 256_000;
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
        if (policy.unreachable) {
          return { ok: false, reason: "unreachable", detail: "the site did not answer", url };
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
        res = await this.once(url, accept, maxBytes, hop === 0 ? conditional : undefined);
      } catch (err) {
        const code =
          (err as { code?: string; cause?: { code?: string } })?.cause?.code ??
          (err as { code?: string })?.code ??
          (err instanceof Error ? err.name : "error");
        if (code === "EBLOCKEDADDRESS") {
          return {
            ok: false,
            reason: "blocked-address",
            detail: "resolves to a non-public address",
            url,
          };
        }
        this.noteFailure(url);
        const timeout = /timeout|abort/i.test(String(code));
        return {
          ok: false,
          reason: timeout ? "timeout" : "unreachable",
          detail: String(code),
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
      if (kind === "html" && !/text\/html|application\/xhtml/i.test(res.contentType)) {
        return {
          ok: false,
          reason: "not-html",
          status: res.status,
          detail: res.contentType || "no type",
          url,
        };
      }
      const charset = charsetOf(res.contentType, res.body.subarray(0, 2048));
      return {
        ok: true,
        url,
        status: res.status,
        html: decode(res.body, charset),
        truncated: res.truncated,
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

  /** The site's robots policy, read at most once per 24 h. */
  async robotsFor(raw: string): Promise<RobotsPolicy> {
    const origin = new URL(raw).origin;
    const cached = this.robots.get(origin);
    if (cached && this.now() - cached.at < 24 * 60 * 60 * 1000) return cached.policy;
    const res = await this.get(`${origin}/robots.txt`, "robots");
    let policy: RobotsPolicy;
    if (res.ok) policy = parseRobots(res.html);
    else if (res.reason === "http-error" && res.status && res.status >= 400 && res.status < 500) {
      policy = { rules: [], crawlDelay: null, disallowAll: false }; // no robots.txt: all allowed
    } else if (res.reason === "bad-url" || res.reason === "blocked-address") {
      policy = { rules: [], crawlDelay: null, disallowAll: true, blocked: true };
    } else {
      // 5xx, unreachable, a timeout, a redirect loop: nothing may be read for now (RFC 9309 §2.3.1.4).
      policy = {
        rules: [],
        crawlDelay: null,
        disallowAll: true,
        unreachable: res.reason === "unreachable" || res.reason === "timeout",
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
    if (this.hostBackedOff(raw)) {
      return { ok: false, reason: "host-backoff", detail: "failed twice this run", url: raw };
    }
    return this.get(raw, "html", conditional);
  }
}
