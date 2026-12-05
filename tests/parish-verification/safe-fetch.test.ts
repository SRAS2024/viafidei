/**
 * The website reader's safety and politeness (safe-fetch.ts), against a local server: a
 * public page must never lead it into a private address, robots.txt is obeyed before every
 * request, giving flows are never followed, pages are size-capped and hosts are paced.
 */
import { createServer, type Server } from "node:http";
import { gzipSync } from "node:zlib";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  isPublicAddress,
  parseRobots,
  PARISH_CHECK_USER_AGENT,
  robotsAllows,
  robotsPatternMatch,
  SafeFetcher,
} from "@/lib/parish-verification/safe-fetch";

describe("isPublicAddress", () => {
  it("refuses every private, local and special range, IPv4-mapped forms included", () => {
    for (const blocked of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "255.255.255.255",
      "198.18.0.1",
      "::1",
      "::",
      "fe80::1",
      "fd00::1",
      "fc00::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "64:ff9b::a00:1",
      "2001:db8::1",
      "::7f00:1",
      "::ffff:0:a00:1",
      "not-an-ip",
    ]) {
      expect(isPublicAddress(blocked), blocked).toBe(false);
    }
    for (const open of ["8.8.8.8", "151.101.1.69", "2606:4700::6810:84e5", "172.32.0.1"]) {
      expect(isPublicAddress(open), open).toBe(true);
    }
  });
});

describe("SafeFetcher.urlProblem (default rules)", () => {
  const f = new SafeFetcher();
  afterAll(() => f.close());
  it("allows only public http(s) on the standard ports", () => {
    expect(f.urlProblem("https://stbrigidparish.org/")).toBeNull();
    expect(f.urlProblem("http://www.parafia.pl/kontakt")).toBeNull();
    expect(f.urlProblem("ftp://parish.org/")).toBe("not http(s)");
    expect(f.urlProblem("https://user:pw@parish.org/")).toBe("has credentials");
    expect(f.urlProblem("https://parish.org:8443/")).toBe("port 8443");
    expect(f.urlProblem("http://127.0.0.1/")).toBe("non-public address");
    expect(f.urlProblem("http://[::1]/")).toBe("non-public address");
    expect(f.urlProblem("http://169.254.169.254/latest/meta-data")).toBe("non-public address");
    expect(f.urlProblem("http://localhost/")).toBe("local host name");
    expect(f.urlProblem("http://printer.local/")).toBe("local host name");
    expect(f.urlProblem("http://db.internal/")).toBe("local host name");
    expect(f.urlProblem("not a url")).toBe("does not parse");
  });
});

describe("robots.txt", () => {
  const robots = `
User-agent: *
Disallow: /private
Allow: /private/contact
Disallow: /*.php$

User-agent: ViaFideiParishCheck
Disallow: /no-checkers
Crawl-delay: 5
`;
  it("uses our own group when one names us, else the * group", () => {
    const ours = parseRobots(robots);
    expect(ours.crawlDelay).toBe(5);
    expect(robotsAllows(ours, "/no-checkers/page")).toBe(false);
    expect(robotsAllows(ours, "/private")).toBe(true); // our group does not list it
    const star = parseRobots(robots, "someotherbot");
    expect(robotsAllows(star, "/private/x")).toBe(false);
    expect(robotsAllows(star, "/private/contact")).toBe(true); // longest match wins
    expect(robotsAllows(star, "/index.php")).toBe(false);
    expect(robotsAllows(star, "/index.php?x=1")).toBe(true); // "$" anchors the end
    expect(robotsAllows(star, "/")).toBe(true);
  });
});

describe("robots.txt cannot stall a run", () => {
  it("matches wildcards in linear time, even on crafted patterns", () => {
    const path = "/" + "a".repeat(2000);
    for (const stars of [12, 20, 200]) {
      const pattern = "/" + "*a".repeat(stars) + "*b";
      const t0 = Date.now();
      expect(robotsPatternMatch(pattern, path)).toBe(-1);
      expect(Date.now() - t0).toBeLessThan(20);
    }
    const crafted = parseRobots(
      "User-agent: *\n" +
        Array.from({ length: 5000 }, () => `Disallow: /${"*a".repeat(30)}*b`).join("\n"),
    );
    expect(crafted.rules.length).toBeLessThanOrEqual(500);
    const t0 = Date.now();
    expect(robotsAllows(crafted, "/" + "a".repeat(100_000))).toBe(true);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it("still matches robots wildcards the way RFC 9309 says", () => {
    expect(robotsPatternMatch("/private", "/private/x")).toBe(8);
    expect(robotsPatternMatch("/*.php$", "/index.php")).toBe(7);
    expect(robotsPatternMatch("/*.php$", "/index.php?x=1")).toBe(-1);
    expect(robotsPatternMatch("/a*b*c", "/axxbyyc")).toBe(6);
    expect(robotsPatternMatch("/a*b*c", "/axxcyyb")).toBe(-1);
    expect(robotsPatternMatch("/end$", "/end")).toBe(5);
    expect(robotsPatternMatch("/end$", "/ending")).toBe(-1);
    expect(robotsPatternMatch("/x*$", "/xyz")).toBe(4);
    // Rules longer than 512 characters are ignored.
    expect(parseRobots(`User-agent: *\nDisallow: /${"a".repeat(600)}`).rules).toEqual([]);
  });

  it("uses a group only when it names our product token exactly", () => {
    const robots =
      "User-agent:\nDisallow: /\n\nUser-agent: parish\nDisallow: /\n\nUser-agent: *\nDisallow: /private\n";
    const policy = parseRobots(robots);
    expect(robotsAllows(policy, "/")).toBe(true);
    expect(robotsAllows(policy, "/private")).toBe(false);
    expect(robotsAllows(parseRobots("User-agent: ViaFideiParishCheck\nDisallow: /x"), "/x")).toBe(
      false,
    );
  });
});

describe("SafeFetcher against a local server", () => {
  let server: Server;
  let port = 0;
  let base = "";
  const seen: Array<{ path: string; ua: string | undefined }> = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push({ path: req.url ?? "", ua: req.headers["user-agent"] });
      const path = req.url ?? "/";
      if (path === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        return res.end("User-agent: *\nDisallow: /secret\n");
      }
      if (path === "/home") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end("<html><body>59 Main St, Millbury</body></html>");
      }
      if (path === "/latin2") {
        res.writeHead(200, { "content-type": "text/html; charset=iso-8859-2" });
        return res.end(Buffer.from([0x3c, 0x70, 0x3e, 0xa3, 0xf3, 0x64, 0xbc]));
      }
      if (path === "/to-private") {
        res.writeHead(302, { location: "http://10.0.0.1/admin" });
        return res.end();
      }
      if (path === "/to-metadata") {
        res.writeHead(301, { location: "http://169.254.169.254/latest/meta-data" });
        return res.end();
      }
      if (path === "/to-give") {
        res.writeHead(302, { location: "/give/online" });
        return res.end();
      }
      if (path === "/to-home") {
        res.writeHead(302, { location: "/home" });
        return res.end();
      }
      if (path === "/loop") {
        res.writeHead(302, { location: "/loop" });
        return res.end();
      }
      if (path === "/big") {
        res.writeHead(200, { "content-type": "text/html" });
        return res.end("<p>" + "x".repeat(50_000) + "</p>");
      }
      if (path === "/pdf") {
        res.writeHead(200, { "content-type": "application/pdf" });
        return res.end("%PDF");
      }
      if (path === "/gzip") {
        res.writeHead(200, {
          "content-type": "text/html",
          "content-encoding": "gzip",
          etag: '"g1"',
        });
        return res.end(gzipSync("<p>59 Main St, Millbury</p>"));
      }
      if (path === "/gzip-bomb") {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        return res.end(gzipSync("<p>" + "a".repeat(5_000_000) + "</p>"));
      }
      if (path === "/etag") {
        if (req.headers["if-none-match"] === '"e1"') {
          res.writeHead(304, { etag: '"e1"' });
          return res.end();
        }
        res.writeHead(200, {
          "content-type": "text/html",
          etag: '"e1"',
          "last-modified": "Wed, 02 Dec 2026 10:00:00 GMT",
        });
        return res.end("<p>page</p>");
      }
      if (path === "/slow-down") {
        res.writeHead(429, { "retry-after": "120", "content-type": "text/html" });
        return res.end("too many");
      }
      if (path === "/heavy") {
        res.writeHead(200, { "content-type": "text/html" });
        return res.end(
          `<html><head><style>${"x{}".repeat(300_000)}</style><script>${"var a=1;".repeat(100_000)}</script></head><body><p>59 Main St, Millbury</p></body></html>`,
        );
      }
      if (path === "/down") {
        res.writeHead(503, { "content-type": "text/html" });
        return res.end("busy");
      }
      res.writeHead(404, { "content-type": "text/html" });
      res.end("missing");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
    base = `http://127.0.0.1:${port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  /** A fetcher allowed to reach THIS server (loopback, its port) and nothing else private. */
  const local = (over: Record<string, unknown> = {}) =>
    new SafeFetcher({
      ports: [port],
      hostIntervalMs: 0,
      addressAllowed: (a) => a === "127.0.0.1" || isPublicAddress(a),
      ...over,
    });

  it("reads a page with its fixed user agent, after robots.txt", async () => {
    const f = local();
    const res = await f.fetchHtml(`${base}/home`);
    expect(res).toMatchObject({ ok: true, status: 200 });
    expect(res.ok && res.html).toContain("59 Main St");
    expect(seen.find((s) => s.path === "/robots.txt")?.ua).toBe(PARISH_CHECK_USER_AGENT);
    expect(seen.find((s) => s.path === "/home")?.ua).toBe(PARISH_CHECK_USER_AGENT);
    await f.close();
  });

  it("decodes the page's declared charset", async () => {
    const f = local();
    const res = await f.fetchHtml(`${base}/latin2`);
    expect(res.ok && res.html).toBe("<p>Łódź");
    await f.close();
  });

  it("never follows a redirect into a private range or the cloud metadata address", async () => {
    const f = local();
    expect(await f.fetchHtml(`${base}/to-private`)).toMatchObject({
      ok: false,
      reason: "blocked-address",
      url: "http://10.0.0.1/admin",
    });
    expect(await f.fetchHtml(`${base}/to-metadata`)).toMatchObject({
      ok: false,
      reason: "blocked-address",
    });
    await f.close();
  });

  it("refuses a host name that resolves to a private address (checked at connect)", async () => {
    // Default address rule, but "localhost" allowed as a name and this port allowed:
    // the connection's own lookup must refuse 127.0.0.1 / ::1.
    const f = new SafeFetcher({ ports: [port], hostIntervalMs: 0, hostAllowed: () => true });
    const res = await f.fetchHtml(`http://localhost:${port}/home`);
    expect(res).toMatchObject({ ok: false });
    expect(res.ok ? null : res.reason).toMatch(/blocked-address|unreachable/);
    expect(seen.some((s) => s.path === "/home" && s.ua === undefined)).toBe(false);
    await f.close();
  });

  it("obeys robots.txt, never enters a giving flow, and caps redirects", async () => {
    const f = local();
    expect(await f.fetchHtml(`${base}/secret`)).toMatchObject({
      ok: false,
      reason: "robots-disallowed",
    });
    expect(seen.some((s) => s.path === "/secret")).toBe(false);
    expect(await f.fetchHtml(`${base}/to-give`)).toMatchObject({
      ok: false,
      reason: "giving-redirect",
    });
    expect(seen.some((s) => s.path.startsWith("/give"))).toBe(false);
    expect(await f.fetchHtml(`${base}/to-home`)).toMatchObject({ ok: true, url: `${base}/home` });
    expect(await f.fetchHtml(`${base}/loop`)).toMatchObject({
      ok: false,
      reason: "too-many-redirects",
    });
    await f.close();
  });

  it("caps the bytes read, reads HTML only, and reports server errors", async () => {
    const f = local({ maxBytes: 1000 });
    const big = await f.fetchHtml(`${base}/big`);
    expect(big).toMatchObject({ ok: true, truncated: true });
    expect(big.ok && big.html.length).toBe(1000);
    expect(await f.fetchHtml(`${base}/pdf`)).toMatchObject({ ok: false, reason: "not-html" });
    expect(await f.fetchHtml(`${base}/down`)).toMatchObject({
      ok: false,
      reason: "http-error",
      status: 503,
    });
    expect(await f.fetchHtml(`${base}/nothing`)).toMatchObject({
      ok: false,
      reason: "http-error",
      status: 404,
    });
    await f.close();
  });

  it("waits between two requests to one host", async () => {
    const waits: number[] = [];
    let clock = 1_000_000;
    const f = local({
      hostIntervalMs: 2000,
      now: () => clock,
      sleep: async (ms: number) => {
        waits.push(ms);
        clock += ms;
      },
    });
    await f.fetchHtml(`${base}/home`); // robots.txt, then the page
    await f.fetchHtml(`${base}/to-home`); // the redirect, then the page
    expect(waits).toEqual([2000, 2000, 2000]);
    expect(f.requests).toBe(4);
    await f.close();
  });

  it("inflates compressed pages and stops a compressed bomb at the cap", async () => {
    const f = local({ maxBytes: 64_000 });
    const page = await f.fetchHtml(`${base}/gzip`);
    expect(page).toMatchObject({ ok: true, etag: '"g1"', truncated: false });
    expect(page.ok && page.html).toBe("<p>59 Main St, Millbury</p>");
    const bomb = await f.fetchHtml(`${base}/gzip-bomb`);
    expect(bomb).toMatchObject({ ok: true, truncated: true });
    expect(bomb.ok && bomb.html.length).toBe(64_000);
    // The process is still standing and the next read works.
    expect(await f.fetchHtml(`${base}/home`)).toMatchObject({ ok: true });
    await f.close();
  });

  it("answers a conditional re-check from its validators (304)", async () => {
    const f = local();
    const first = await f.fetchHtml(`${base}/etag`);
    expect(first).toMatchObject({
      ok: true,
      etag: '"e1"',
      lastModified: "Wed, 02 Dec 2026 10:00:00 GMT",
    });
    const again = await f.fetchHtml(`${base}/etag`, { etag: '"e1"' });
    expect(again).toMatchObject({ ok: true, status: 304, notModified: true, html: "" });
    await f.close();
  });

  it("drops styles and scripts before the size cap, so a heavy page still yields its text", async () => {
    const f = local();
    const page = await f.fetchHtml(`${base}/heavy`);
    expect(page).toMatchObject({ ok: true, truncated: false });
    expect(page.ok && page.html).toContain("59 Main St, Millbury");
    expect(page.ok && page.html.length).toBeLessThan(1000);
    await f.close();
  });

  it("leaves a site that asks to slow down (429) alone for the rest of the run", async () => {
    const f = local();
    expect(await f.fetchHtml(`${base}/slow-down`)).toMatchObject({ ok: false, status: 429 });
    const before = f.requests;
    expect(await f.fetchHtml(`${base}/home`)).toMatchObject({ ok: false, reason: "host-backoff" });
    expect(f.requests).toBe(before);
    await f.close();
  });

  it("starts no request past the run's deadline or request budget", async () => {
    const f = local({ maxRequests: 2 });
    expect(await f.fetchHtml(`${base}/home`)).toMatchObject({ ok: true }); // robots + page
    expect(await f.fetchHtml(`${base}/home`)).toMatchObject({ ok: false, reason: "budget" });
    expect(f.requests).toBe(2);
    const late = local({ deadline: Date.now() - 1 });
    expect(await late.fetchHtml(`${base}/home`)).toMatchObject({ ok: false, reason: "budget" });
    expect(late.requests).toBe(0);
    await f.close();
    await late.close();
  });
});
