/**
 * Many people of one address asking the app API at the same moment (docs/api-v1.md §1.4, §1.6):
 * a public answer is made once for all of them, a member's own answer is nobody else's, and a
 * refusal always says when to come back.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authenticate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/app-session", () => ({ authenticateAccessToken: authenticate }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { memoClear } from "@/lib/cache/memo";
import { notFound, ok, v1Route, v1RouteWith } from "@/lib/api-v1/http";
import { AT_ONCE } from "@/lib/security/in-turn";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const START = new Date("2026-12-13T10:00:00Z").getTime();
let addresses = 0;
const address = () => `198.51.100.${(addresses += 1)}`;

function request(
  url: string,
  { ip = "203.0.113.5", method = "GET", ...headers }: Record<string, string> = {},
) {
  return new NextRequest(new Request(`http://localhost/api/v1${url}`, { method }), {
    headers: { "x-forwarded-for": ip, ...headers },
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  authenticate.mockReset();
  authenticate.mockImplementation(async (token: string) => ({
    user: { id: token },
    session: { id: `session of ${token}` },
  }));
});

afterEach(() => vi.useRealTimers());

describe("a public answer", () => {
  const handler = vi.fn();
  const GET = v1Route({ policy: "apiRead", cache: "content" }, async ({ locale, url }) => {
    handler(locale, url.search);
    return ok({ words: `${locale} ${url.search}` });
  });

  beforeEach(() => handler.mockClear());

  it("is made once for a whole hall that asks for it together", async () => {
    const answers = await Promise.all(
      Array.from({ length: 300 }, (_, i) => GET(request("/today?a=1", { ip: `203.0.${i}.9` }))),
    );
    expect(handler).toHaveBeenCalledTimes(1);
    for (const answer of answers) {
      expect(answer.status).toBe(200);
      expect(await answer.json()).toEqual({ words: "en ?a=1" });
    }
  });

  it("is kept no longer than its own max-age, and not past a publish", async () => {
    const first = await GET(request("/today?a=2"));
    expect(first.headers.get("cache-control")).toContain("max-age=60");
    vi.setSystemTime(START + 59_000);
    await GET(request("/today?a=2"));
    expect(handler).toHaveBeenCalledTimes(1);
    vi.setSystemTime(START + 60_000);
    await GET(request("/today?a=2"));
    expect(handler).toHaveBeenCalledTimes(2);
    memoClear();
    await GET(request("/today?a=2"));
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it("is another one for another language, another app and another question", async () => {
    await GET(request("/today?a=3"));
    const spanish = await GET(request("/today?a=3", { "accept-language": "es" }));
    expect(await spanish.json()).toEqual({ words: "es ?a=3" });
    expect(spanish.headers.get("content-language")).toBe("es");
    await GET(request("/today?a=3", { "x-client": "viafidei-ios/9" }));
    await GET(request("/today?a=3", { "x-client": "viafidei-android/6" }));
    await GET(request("/today?a=4"));
    expect(handler).toHaveBeenCalledTimes(5);
    await GET(request("/today?a=3", { "x-client": "viafidei-android/7" }));
    expect(handler).toHaveBeenCalledTimes(5);
  });

  it("answers 304 to the one who has it, and its headers alone to a HEAD", async () => {
    const first = await GET(request("/today?a=5"));
    const etag = first.headers.get("etag")!;
    const again = await GET(request("/today?a=5", { "if-none-match": etag }));
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
    const head = await GET(request("/today?a=5", { method: "HEAD" }));
    expect(head.status).toBe(200);
    expect(head.headers.get("etag")).toBe(etag);
    expect(await head.text()).toBe("");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("carries each caller's own count", async () => {
    const mine = { ip: address() };
    const left = async (who: Record<string, string>) =>
      Number((await GET(request("/today?a=6", who))).headers.get("x-ratelimit-remaining"));
    expect(await left(mine)).toBe(RATE_POLICIES.apiRead.burst - 1);
    expect(await left(mine)).toBe(RATE_POLICIES.apiRead.burst - 2);
    expect(await left({ ip: address() })).toBe(RATE_POLICIES.apiRead.burst - 1);
  });

  it("is not kept when it is a refusal", async () => {
    let published = false;
    const item = v1RouteWith<{ slug: string }>(
      { policy: "apiRead", cache: "content" },
      async (_, { slug }) => {
        if (!published) throw notFound("Nothing has this name.");
        return ok({ slug });
      },
    );
    const segment = { params: Promise.resolve({ slug: "new-saint" }) };
    expect((await item(request("/items/saint/new-saint"), segment)).status).toBe(404);
    published = true;
    expect((await item(request("/items/saint/new-saint"), segment)).status).toBe(200);
  });

  // The Agreement answers without its earlier versions while those cannot be read.
  it("is not kept when it says itself that no cache may", async () => {
    let whole = false;
    const agreement = v1Route({ policy: "apiRead", cache: "content" }, async () =>
      ok({ whole }, whole ? {} : { headers: { "cache-control": "private, no-store" } }),
    );
    const answer = async () => (await agreement(request("/agreement"))).json();
    expect(await answer()).toEqual({ whole: false });
    whole = true;
    expect(await answer()).toEqual({ whole: true });
    whole = false;
    expect(await answer()).toEqual({ whole: true });
  });
});

describe("an answer to a signed-in request", () => {
  it("is made for that member alone, and never given to anybody else", async () => {
    const GET = v1Route({ policy: "apiRead", cache: "content" }, async ({ auth }) =>
      ok({ for: auth?.user.id ?? "everybody" }),
    );
    const who = async (headers: Record<string, string> = {}) =>
      (await (await GET(request("/catalog?b=1", headers))).json()).for;
    expect(await who()).toBe("everybody");
    expect(await who({ authorization: "Bearer maria-token-0123456789" })).toBe(
      "maria-token-0123456789",
    );
    expect(await who({ authorization: "Bearer marcus-token-012345678" })).toBe(
      "marcus-token-012345678",
    );
    expect(await who()).toBe("everybody");
    const signedIn = await GET(
      request("/catalog?b=1", { authorization: "Bearer maria-token-0123456789" }),
    );
    expect(signedIn.headers.get("cache-control")).toBe("private, max-age=60");
  });

  it("is never kept, whatever the route", async () => {
    let made = 0;
    const GET = v1Route({ policy: "apiRead", cache: "none" }, async () =>
      ok({ made: (made += 1) }),
    );
    await GET(request("/me"));
    await GET(request("/me"));
    expect(made).toBe(2);
  });

  it("is counted by the member, not by the address many share", async () => {
    const GET = v1Route({ policy: "apiNear", cache: "personal" }, async () => ok({}));
    const ip = address();
    for (let i = 0; i < RATE_POLICIES.apiNear.burst; i += 1) await GET(request("/near", { ip }));
    expect((await GET(request("/near", { ip }))).status).toBe(429);
    const member = request("/near", { ip, authorization: "Bearer maria-token-0123456789" });
    expect((await GET(member)).status).toBe(200);
  });
});

describe("a read that is refused", () => {
  it("says when to come back, in the header and in the body, within what the apps wait out", async () => {
    const GET = v1Route({ policy: "apiNear", cache: "personal" }, async () => ok({}));
    const ip = address();
    for (let i = 0; i < RATE_POLICIES.apiNear.burst; i += 1) {
      expect((await GET(request("/near", { ip }))).status).toBe(200);
    }
    const refused = await GET(request("/near", { ip }));
    expect(refused.status).toBe(429);
    const seconds = Number(refused.headers.get("retry-after"));
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThanOrEqual(30);
    expect(await refused.json()).toMatchObject({
      error: { code: "rate_limited", retryAfter: seconds },
    });
  });

  it("is counted against one home or phone, whichever of its IPv6 addresses asks", async () => {
    const GET = v1Route({ policy: "apiBundle", cache: "personal" }, async () => ok({}));
    for (let i = 0; i < RATE_POLICIES.apiBundle.burst; i += 1) {
      await GET(request("/b", { ip: `2001:db8:7:1::${i.toString(16)}` }));
    }
    expect((await GET(request("/b", { ip: "2001:db8:7:1:ffff::1" }))).status).toBe(429);
    expect((await GET(request("/b", { ip: "2001:db8:7:2::1" }))).status).toBe(200);
  });
});

describe("many different questions of one address", () => {
  it("are worked on a few at a time, whatever is asked", async () => {
    let working = 0;
    let most = 0;
    const work = async () => {
      working += 1;
      most = Math.max(most, working);
      await new Promise((done) => setTimeout(done, 2));
      working -= 1;
      return ok({});
    };
    const shared = v1Route({ policy: "apiRead", cache: "content" }, work);
    const own = v1Route({ policy: "apiNear", cache: "personal" }, work);
    const ip = address();
    await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        i % 2 ? shared(request(`/sections?c=${i}`, { ip })) : own(request(`/near?c=${i}`, { ip })),
      ),
    );
    expect(most).toBe(AT_ONCE);
  });

  it("count a page of the parishes as the search it is", async () => {
    const GET = v1RouteWith<{ section: string }>(
      {
        policy: ({ section }) => (section === "parishes" ? "apiSearch" : "apiRead"),
        cache: "none",
      },
      async () => ok({}),
    );
    const limitOf = async (section: string) =>
      (
        await GET(request(`/sections/${section}/items`, { ip: address() }), {
          params: Promise.resolve({ section }),
        })
      ).headers.get("x-ratelimit-limit");
    expect(await limitOf("parishes")).toBe(String(RATE_POLICIES.apiSearch.burst));
    expect(await limitOf("prayers")).toBe(String(RATE_POLICIES.apiRead.burst));
  });
});

/**
 * What an answer is kept under names the address asked for, the language and the app. A route
 * whose answer depended on anything else of the request would give one person's to another.
 */
describe("the routes whose answers are kept for the next who asks", () => {
  const ROOT = path.resolve(__dirname, "../../src/app/api/v1");
  const routes = readdirSync(ROOT, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("route.ts"))
    .map((file) => ({ file, source: readFileSync(path.join(ROOT, file), "utf8") }));
  const kept = routes.filter(({ source }) =>
    /cache: "(content|search|daily)"|sharedSeconds/.test(source),
  );

  it("are the public ones", () => {
    expect(kept.length).toBeGreaterThan(12);
    expect(kept.filter(({ file }) => file.startsWith("me/"))).toEqual([]);
  });

  it.each(kept.map(({ file, source }) => [file, source]))(
    "%s reads nothing else of the request",
    (_file, source) => {
      for (const other of ["req.headers", "ctx.ip", "cookies(", "headers()", "getClientIp"]) {
        expect(source).not.toContain(other);
      }
    },
  );
});
