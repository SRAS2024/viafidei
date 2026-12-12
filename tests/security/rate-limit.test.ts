import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import {
  RATE_POLICIES,
  countsInMemory,
  privateKeyPart,
  privateMailboxKeyPart,
  pruneExpiredRateLimits,
  rateLimit,
  rateLimitHeaders,
  releaseRateLimit,
} from "@/lib/security/rate-limit";

beforeEach(() => {
  resetPrismaMock();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RATE_POLICIES", () => {
  it("includes every policy referenced in the spec", () => {
    const expected = [
      "publicRead",
      "search",
      "login",
      "register",
      "passwordReset",
      "emailVerification",
      "adminLogin",
      "userWrite",
      "savedItem",
      "goalWrite",
      "profileWrite",
      "mediaUpload",
      "adminWrite",
      "ingestionTrigger",
    ];
    for (const name of expected) {
      expect(RATE_POLICIES).toHaveProperty(name);
    }
  });
});

describe("rateLimitHeaders", () => {
  it("emits limit/remaining/reset headers and omits Retry-After when the request is allowed", () => {
    const policy = { windowMs: 60_000, max: 100 };
    const resetAt = Date.now() + 30_000;
    const headers = rateLimitHeaders({ ok: true, remaining: 42, resetAt }, policy);
    expect(headers["X-RateLimit-Limit"]).toBe("100");
    expect(headers["X-RateLimit-Remaining"]).toBe("42");
    expect(headers["X-RateLimit-Reset"]).toBe(String(Math.ceil(resetAt / 1000)));
    expect(headers["Retry-After"]).toBeUndefined();
  });

  it("clamps a negative remaining to 0 and adds Retry-After when the request is blocked", () => {
    const policy = { windowMs: 60_000, max: 5 };
    const resetAt = Date.now() + 10_000;
    const headers = rateLimitHeaders({ ok: false, remaining: -3, resetAt }, policy);
    expect(headers["X-RateLimit-Remaining"]).toBe("0");
    expect(Number(headers["Retry-After"])).toBeGreaterThanOrEqual(1);
  });

  it("never emits a Retry-After below 1 second, even if the reset already passed", () => {
    const headers = rateLimitHeaders(
      { ok: false, remaining: 0, resetAt: Date.now() - 5_000 },
      { windowMs: 60_000, max: 5 },
    );
    expect(headers["Retry-After"]).toBe("1");
  });
});

describe("rateLimit (DB path)", () => {
  it("returns ok=true and decrements remaining when count is below max", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 1, resetAt: new Date(Date.now() + 60_000) }]);
    const policy = { windowMs: 60_000, max: 5 };
    const result = await rateLimit("user:1:login", policy, { ipAddress: "1.2.3.4", userId: "u1" });
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(4);
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("returns ok=false with 0 remaining when count exceeds max", async () => {
    const resetAt = new Date(Date.now() + 30_000);
    prismaMock.$queryRaw.mockResolvedValue([{ count: 6, resetAt }]);
    const result = await rateLimit("user:1:login", { windowMs: 60_000, max: 5 });
    expect(result.ok).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.resetAt).toBe(resetAt.getTime());
  });

  it("treats count exactly at max as the last allowed request (remaining=0, ok=true)", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 5, resetAt: new Date(Date.now() + 60_000) }]);
    const result = await rateLimit("k", { windowMs: 60_000, max: 5 });
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(0);
  });

  it("does NOT fall back to memory when the background prune throws synchronously", async () => {
    // Regression for a 0.5%-flake we hit on CI: maybePruneInBackground
    // fires on a probabilistic path; if `deleteMany` returned undefined
    // (because a test forgot to re-arm the mock) the chained .catch()
    // threw synchronously, propagating into the outer try/catch and
    // forcing a needless memory fallback. The rateLimit must keep
    // returning the DB result even if the prune call throws.
    const restore = Math.random;
    Math.random = () => 0; // forces the prune branch every time
    try {
      prismaMock.rateLimitBucket.deleteMany.mockImplementation(() => {
        throw new Error("prune backend exploded");
      });
      prismaMock.$queryRaw.mockResolvedValue([
        { count: 3, resetAt: new Date(Date.now() + 60_000) },
      ]);
      const result = await rateLimit("prune-throw-key", { windowMs: 60_000, max: 5 });
      expect(result.ok).toBe(true);
      expect(result.remaining).toBe(2);
    } finally {
      Math.random = restore;
    }
  });
});

describe("rateLimit (memory fallback)", () => {
  it("falls back to in-memory counting when the DB throws", async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error("DB down"));
    const policy = { windowMs: 60_000, max: 2 };
    const key = `mem-fallback-${Math.random()}`;

    const r1 = await rateLimit(key, policy);
    const r2 = await rateLimit(key, policy);
    const r3 = await rateLimit(key, policy);

    expect(r1.ok).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.ok).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.ok).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it("memory fallback resets after the window expires", async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error("DB down"));
    const policy = { windowMs: 50, max: 1 };
    const key = `mem-fallback-window-${Math.random()}`;

    const first = await rateLimit(key, policy);
    expect(first.ok).toBe(true);

    const blocked = await rateLimit(key, policy);
    expect(blocked.ok).toBe(false);

    await new Promise((r) => setTimeout(r, 70));

    const afterWindow = await rateLimit(key, policy);
    expect(afterWindow.ok).toBe(true);
  });

  // The database counts a refused try as well, so a caller that gives a refused try back
  // (rate-limit-group.ts) must not free a place somebody else holds.
  it("counts a refused try, so giving it back frees nothing", async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error("DB down"));
    prismaMock.rateLimitBucket.updateMany.mockRejectedValue(new Error("DB down"));
    const policy = { windowMs: 60_000, max: 1 };
    const key = `mem-refused-${Math.random()}`;
    expect((await rateLimit(key, policy)).ok).toBe(true);
    for (let i = 0; i < 3; i += 1) {
      expect(await rateLimit(key, policy)).toMatchObject({ ok: false, remaining: 0 });
      await releaseRateLimit(key);
    }
    expect((await rateLimit(key, policy)).ok).toBe(false);
  });

  // The Privacy Policy, section 37: request counters are deleted within 7 days.
  it("lets go of what an outage left there, once the database is back", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 24 * 60 * 60_000 });
    const policy = { windowMs: 60_000, max: 5 };
    prismaMock.$queryRaw.mockRejectedValue(new Error("DB down"));
    for (const who of ["a", "b", "c"]) await rateLimit(`outage:${who}`, policy);
    expect(countsInMemory()).toBe(3);
    prismaMock.$queryRaw.mockResolvedValue([{ count: 1, resetAt: new Date(Date.now() + 60_000) }]);
    await rateLimit("after", policy);
    expect(countsInMemory()).toBe(3);
    vi.setSystemTime(Date.now() + 61 * 60_000);
    await rateLimit("after", policy);
    expect(countsInMemory()).toBe(0);
  });

  it("falls back to memory when the DB returns no rows", async () => {
    prismaMock.$queryRaw.mockResolvedValue([]);
    const policy = { windowMs: 60_000, max: 1 };
    const key = `db-empty-${Math.random()}`;
    const result = await rateLimit(key, policy);
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(0);
  });
});

// A sign-in takes its place in its connection's count before the password is checked, and
// gives it back unless the password was wrong (src/lib/auth/login-guard.ts).
describe("releaseRateLimit", () => {
  it("gives back one, never below zero", async () => {
    prismaMock.rateLimitBucket.updateMany.mockResolvedValue({ count: 1 });
    await releaseRateLimit("login-network:203.0.113.9");
    // No `resetAt` in the condition: rateLimit() writes it with raw SQL in the session's
    // time zone, so a typed comparison would miss every row on a session not on UTC (a
    // local Postgres on America/Denver, say). An ended window's count is ignored anyway.
    expect(prismaMock.rateLimitBucket.updateMany).toHaveBeenCalledWith({
      where: { bucketKey: "login-network:203.0.113.9", count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
  });

  it("gives back a place taken in memory while the database is down", async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error("DB down"));
    prismaMock.rateLimitBucket.updateMany.mockRejectedValue(new Error("DB down"));
    const policy = { windowMs: 60_000, max: 1 };
    const key = `mem-release-${Math.random()}`;
    expect((await rateLimit(key, policy)).ok).toBe(true);
    await releaseRateLimit(key);
    // The place is free again, so the next one fits.
    expect((await rateLimit(key, policy)).ok).toBe(true);
    expect((await rateLimit(key, policy)).ok).toBe(false);
  });

  it("never throws, whatever the database does", async () => {
    prismaMock.rateLimitBucket.updateMany.mockRejectedValue(new Error("DB down"));
    await expect(releaseRateLimit("no-such-bucket")).resolves.toBeUndefined();
  });
});

describe("the sign-in and reset policies (2026-12-05 review)", () => {
  it("hold a shared connection for at most 15 minutes, never a day", () => {
    expect(RATE_POLICIES.loginNetwork).toEqual({ windowMs: 15 * 60_000, max: 20 });
    expect(RATE_POLICIES).not.toHaveProperty("loginNetworkDaily");
  });

  it("let a held shared address still ask for and use reset links", () => {
    // forgot:<ip> and reset:<ip> share this policy.
    expect(RATE_POLICIES.passwordReset).toEqual({ windowMs: 60 * 60_000, max: 20 });
  });

  it("cap one account's reset emails over a link's 15-minute life, with no daily cap", () => {
    expect(RATE_POLICIES.passwordResetAddress).toEqual({ windowMs: 15 * 60_000, max: 3 });
    expect(RATE_POLICIES).not.toHaveProperty("passwordResetAddressDaily");
  });

  // An address nobody has verified may be a stranger's that a script signed up
  // (src/lib/auth/password-reset-request.ts mayEmailUnverified).
  it("hold a day's reset emails only for addresses nobody has verified", () => {
    const DAY = 24 * 60 * 60_000;
    expect(RATE_POLICIES.passwordResetUnverified).toEqual({ windowMs: DAY, max: 5 });
    expect(RATE_POLICIES.passwordResetUnverifiedMailbox).toEqual({ windowMs: DAY, max: 20 });
    expect(RATE_POLICIES.passwordResetUnverifiedNetwork).toEqual({ windowMs: DAY, max: 30 });
    expect(RATE_POLICIES.passwordResetUnverifiedSiteDaily).toEqual({ windowMs: DAY, max: 200 });
    // No one connection can use up what others may ask for the same address.
    expect(RATE_POLICIES.passwordResetUnverifiedMailbox.max).toBeGreaterThanOrEqual(
      4 * RATE_POLICIES.passwordResetUnverified.max,
    );
  });
});

describe("privateMailboxKeyPart", () => {
  const same = (a: string, b: string) => privateMailboxKeyPart(a) === privateMailboxKeyPart(b);

  it("is one for every address that reaches the same inbox", () => {
    expect(same("maria@example.com", " Maria+app@Example.com")).toBe(true);
    expect(same("maria+a+b@example.com", "maria+c@example.com")).toBe(true);
    expect(same("m.aria.g+x@gmail.com", "mariag@googlemail.com")).toBe(true);
  });

  it("is another for every other inbox", () => {
    expect(same("maria@example.com", "maria@example.org")).toBe(false);
    expect(same("maria@example.com", "mario@example.com")).toBe(false);
    // Only Gmail ignores dots.
    expect(same("m.aria@example.com", "maria@example.com")).toBe(false);
    // A plus sign in the domain is none of a name's.
    expect(same("a@b+c.example", "a@b+d.example")).toBe(false);
  });

  it("never holds the address", () => {
    const part = privateMailboxKeyPart("maria+app@example.com");
    expect(part).toMatch(/^[0-9a-f]{32}$/);
    expect(part).toBe(privateKeyPart("maria@example.com"));
  });
});

describe("pruneExpiredRateLimits", () => {
  it("returns the deleted row count", async () => {
    prismaMock.rateLimitBucket.deleteMany.mockResolvedValue({ count: 17 });
    const now = new Date("2026-01-01T00:00:00Z");
    const count = await pruneExpiredRateLimits(now);
    expect(count).toBe(17);

    const args = prismaMock.rateLimitBucket.deleteMany.mock.calls[0][0] as {
      where: { resetAt: { lt: Date } };
    };
    expect(args.where.resetAt.lt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("returns 0 when the DB throws (does not propagate errors to callers)", async () => {
    prismaMock.rateLimitBucket.deleteMany.mockRejectedValue(new Error("connection refused"));
    expect(await pruneExpiredRateLimits()).toBe(0);
  });
});
