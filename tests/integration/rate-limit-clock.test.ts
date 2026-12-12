// Integration: the counts behind every limit (RateLimitBucket) keep their times in UTC
// whatever the time zone of the database's session. rateLimit() writes them with one raw SQL
// statement, which the database used to convert to its session's zone, while everything that
// reads or clears them (rateLimitFull, pruneExpiredRateLimits, the clean-up of one write in
// two hundred, the nightly sweep) compares in UTC. West of UTC every running count looked
// ended: the clean-ups deleted it, and a held connection was told it was free to try again.
// East of UTC an ended one was kept for hours longer.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database.

import { randomBytes } from "node:crypto";

import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/db/client";

const PREFIX = `int-rl-clock-${randomBytes(3).toString("hex")}`;
const WINDOW_MS = 60_000;
const TWO_A_MINUTE = { name: "intClock", max: 2, windowMs: WINDOW_MS };

type Limiter = typeof import("@/lib/security/rate-limit");

/** The limiter on a database client of its own, whose sessions run on `zone`. */
async function limiterOn(zone: string): Promise<{ limiter: Limiter; client: PrismaClient }> {
  const shared = globalThis as { prisma?: PrismaClient };
  const kept = shared.prisma;
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", `-c timezone=${zone}`);
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", url.toString());
  shared.prisma = undefined;
  try {
    const { prisma: client } = await import("@/lib/db/client");
    return { limiter: await import("@/lib/security/rate-limit"), client };
  } finally {
    shared.prisma = kept;
    vi.unstubAllEnvs();
  }
}

const rowOf = (key: string) => prisma.rateLimitBucket.findUnique({ where: { bucketKey: key } });

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: { startsWith: PREFIX } } });
});

describe.each(["UTC", "America/Los_Angeles", "Asia/Tokyo"])("on a session in %s", (zone) => {
  const key = `${PREFIX}:${zone}`;
  let limiter: Limiter;
  let client: PrismaClient;

  beforeAll(async () => {
    ({ limiter, client } = await limiterOn(zone));
    const [session] = await client.$queryRaw<Array<{ TimeZone: string }>>`SHOW timezone`;
    expect(session?.TimeZone).toBe(zone);
  });

  afterAll(() => client.$disconnect());

  it("holds a key past its limit, and tells when it ends", async () => {
    const before = Date.now();
    expect((await limiter.rateLimit(key, TWO_A_MINUTE)).ok).toBe(true);
    expect((await limiter.rateLimit(key, TWO_A_MINUTE)).ok).toBe(true);
    const held = await limiter.rateLimit(key, TWO_A_MINUTE);
    expect(held.ok).toBe(false);
    for (const ends of [held.resetAt, (await rowOf(key))!.resetAt.getTime()]) {
      expect(ends).toBeGreaterThanOrEqual(before + WINDOW_MS);
      expect(ends).toBeLessThanOrEqual(Date.now() + WINDOW_MS);
    }
    const row = (await rowOf(key))!;
    for (const written of [row.createdAt, row.updatedAt]) {
      expect(Math.abs(written.getTime() - Date.now())).toBeLessThan(WINDOW_MS);
    }
  });

  it("keeps the running count through a clean-up, and reads it as full", async () => {
    await limiter.pruneExpiredRateLimits();
    expect((await rowOf(key))?.count).toBe(3);
    expect((await limiter.rateLimitFull(key, TWO_A_MINUTE)).full).toBe(true);
  });

  it("starts again at one when the window has ended, and not before", async () => {
    const ends = (await rowOf(key))!.resetAt.getTime();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(ends - 1_000);
    expect((await limiter.rateLimit(key, TWO_A_MINUTE)).ok).toBe(false);
    vi.setSystemTime(ends + 1_000);
    expect((await limiter.rateLimitFull(key, TWO_A_MINUTE)).full).toBe(false);
    expect((await limiter.rateLimit(key, TWO_A_MINUTE)).ok).toBe(true);
    const row = (await rowOf(key))!;
    expect(row.count).toBe(1);
    expect(row.resetAt.getTime()).toBe(ends + 1_000 + WINDOW_MS);
  });
});
