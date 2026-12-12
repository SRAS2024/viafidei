/**
 * The limits on reads: one address may be a whole parish hall, so hundreds of people who open
 * the app together all get through, while a program that goes on and on is held.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import { LONGEST_READ_WAIT_MS, readCounts } from "@/lib/security/read-limit";
import { rateLimit, rateLimitHeaders, RATE_POLICIES } from "@/lib/security/rate-limit";

const START = new Date("2026-12-13T10:00:00Z").getTime();
let hall = 0;
/** Another address for each test: the counts stay in this process. */
const address = () => `203.0.113.${(hall += 1)}`;

beforeEach(() => {
  resetPrismaMock();
  vi.useFakeTimers({ toFake: ["Date"], now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the limits on reads", () => {
  it("let 700 people open the app from one address within a minute", async () => {
    const who = `v1:apiRead:${address()}`;
    const openings = 700;
    const readsEach = 16;
    for (let person = 0; person < openings; person += 1) {
      vi.setSystemTime(START + Math.floor((person * 60_000) / openings));
      for (let read = 0; read < readsEach; read += 1) {
        const taken = await rateLimit(who, RATE_POLICIES.apiRead);
        expect(taken.ok, `person ${person + 1}, read ${read + 1}`).toBe(true);
      }
    }
  });

  it("are counted without the database, so nobody waits for a write", async () => {
    for (const policy of ["apiRead", "apiSearch", "apiNear", "apiBundle", "prayAlong"] as const) {
      await rateLimit(`v1:${policy}:${address()}`, RATE_POLICIES[policy]);
    }
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("hold a program that asks on and on to the limit a minute", async () => {
    const who = `v1:apiRead:${address()}`;
    const { burst, max } = RATE_POLICIES.apiRead;
    let let_through = 0;
    // Fifty a second for an hour and a half.
    const minutes = 90;
    for (let at = 0; at < minutes * 60_000; at += 20) {
      vi.setSystemTime(START + at);
      if ((await rateLimit(who, RATE_POLICIES.apiRead)).ok) let_through += 1;
    }
    expect(let_through).toBeGreaterThanOrEqual(burst + (minutes - 1) * max);
    expect(let_through).toBeLessThanOrEqual(burst + minutes * max + 1);
  });

  it("give the whole allowance back to one who has been quiet", async () => {
    const who = `v1:apiNear:${address()}`;
    const policy = RATE_POLICIES.apiNear;
    for (let i = 0; i < policy.burst; i += 1) expect((await rateLimit(who, policy)).ok).toBe(true);
    expect((await rateLimit(who, policy)).ok).toBe(false);
    vi.setSystemTime(START + (policy.burst / policy.max) * policy.windowMs);
    for (let i = 0; i < policy.burst; i += 1) expect((await rateLimit(who, policy)).ok).toBe(true);
    expect((await rateLimit(who, policy)).ok).toBe(false);
  });

  it("tell each refused read a moment of its own, at which it does pass", async () => {
    const who = `v1:apiRead:${address()}`;
    const policy = RATE_POLICIES.apiRead;
    for (let i = 0; i < policy.burst; i += 1) await rateLimit(who, policy);
    const told: number[] = [];
    for (let i = 0; i < 100; i += 1) {
      const refused = await rateLimit(who, policy);
      expect(refused.ok).toBe(false);
      told.push(refused.resetAt);
    }
    const oneRead = policy.windowMs / policy.max;
    for (let i = 1; i < told.length; i += 1) expect(told[i]! - told[i - 1]!).toBeCloseTo(oneRead);
    for (const at of told) {
      vi.setSystemTime(Math.ceil(at));
      expect((await rateLimit(who, policy)).ok).toBe(true);
    }
  });

  it("never tell one to wait longer than the apps wait by themselves", async () => {
    const who = `v1:apiNear:${address()}`;
    const policy = RATE_POLICIES.apiNear;
    for (let i = 0; i < policy.burst; i += 1) await rateLimit(who, policy);
    for (let i = 0; i < 500; i += 1) {
      const refused = await rateLimit(who, policy);
      expect(refused.ok).toBe(false);
      expect(refused.resetAt - START).toBeLessThanOrEqual(LONGEST_READ_WAIT_MS);
      const headers = rateLimitHeaders(refused, policy);
      expect(Number(headers["Retry-After"])).toBeGreaterThanOrEqual(1);
      expect(Number(headers["Retry-After"])).toBeLessThanOrEqual(30);
    }
  });

  it("count each address by itself", async () => {
    const policy = RATE_POLICIES.apiBundle;
    const script = `v1:apiBundle:${address()}`;
    for (let i = 0; i <= policy.burst; i += 1) await rateLimit(script, policy);
    expect((await rateLimit(script, policy)).ok).toBe(false);
    expect((await rateLimit(`v1:apiBundle:${address()}`, policy)).ok).toBe(true);
  });

  it("say how many are left, out of how many at once", async () => {
    const who = `v1:apiNear:${address()}`;
    const policy = RATE_POLICIES.apiNear;
    await rateLimit(who, policy);
    const headers = rateLimitHeaders(await rateLimit(who, policy), policy);
    expect(headers["X-RateLimit-Limit"]).toBe(String(policy.burst));
    expect(headers["X-RateLimit-Remaining"]).toBe(String(policy.burst - 2));
  });

  it("forget the callers whose count is over", async () => {
    const policy = RATE_POLICIES.apiRead;
    for (let i = 0; i < 5_000; i += 1) await rateLimit(`v1:apiRead:many-${i}`, policy);
    expect(readCounts()).toBeGreaterThanOrEqual(5_000);
    vi.setSystemTime(START + 24 * 60 * 60_000);
    for (let i = 0; i < 12_000; i += 1) await rateLimit(`v1:apiRead:later-${i}`, policy);
    expect(readCounts()).toBeLessThan(13_000);
  });

  // The Privacy Policy, section 37: request counters are deleted within 7 days.
  it("forget them within the hour, however few they are", async () => {
    vi.resetModules();
    const fresh = await import("@/lib/security/read-limit");
    const policy = RATE_POLICIES.apiRead;
    for (let i = 0; i < 20; i += 1) fresh.takeRead(`v1:apiRead:guest-${i}`, policy);
    vi.setSystemTime(START + 30 * 60_000);
    fresh.takeRead("v1:apiRead:still-here", policy);
    expect(fresh.readCounts()).toBe(21);
    vi.setSystemTime(START + 61 * 60_000);
    fresh.takeRead("v1:apiRead:next", policy);
    expect(fresh.readCounts()).toBe(1);
  });
});
