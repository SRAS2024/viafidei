/**
 * Several limits on one thing, taken together or not at all
 * (src/lib/security/rate-limit-group.ts): the apps' sign-up, its welcome email, and Resend.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable, rateLimitTableDown } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import { RATE_POLICIES } from "@/lib/security/rate-limit";
import { takePlaces } from "@/lib/security/rate-limit-group";

const HOUR = { key: "mine-hour", policy: "emailVerification" } as const;
const DAY = { key: "mine-day", policy: "emailVerificationDaily" } as const;
const CONNECTION = { key: "connection", policy: "emailVerificationNetwork" } as const;
const SERVICE = { key: "service", policy: "emailVerificationSiteDaily" } as const;
const STEPS = [[HOUR, DAY], [CONNECTION], [SERVICE]];

beforeEach(() => resetPrismaMock());

describe("takePlaces", () => {
  it("takes one place in every bucket, the narrowest first", async () => {
    const table = rateLimitTable(prismaMock);
    const places = await takePlaces(STEPS);
    expect(places.ok).toBe(true);
    expect(table.taken).toEqual(["mine-hour", "mine-day", "connection", "service"]);
    expect(STEPS.flat().map(({ key }) => table.count(key))).toEqual([1, 1, 1, 1]);
  });

  it("gives them all back once, however often it is asked", async () => {
    const table = rateLimitTable(prismaMock, { service: 7 });
    const places = await takePlaces(STEPS);
    if (!places.ok) throw new Error("expected a place in each");
    await places.giveBack();
    await places.giveBack();
    expect(STEPS.flat().map(({ key }) => table.count(key))).toEqual([0, 0, 0, 7]);
  });

  it("never touches a wider count when a narrower one is full, and uses up nothing", async () => {
    const full = RATE_POLICIES.emailVerificationNetwork.max;
    const table = rateLimitTable(prismaMock, { connection: full }, { connection: 1_500_000 });
    for (let press = 0; press < 25; press += 1) {
      expect(await takePlaces(STEPS)).toEqual({
        ok: false,
        refusedBy: "emailVerificationNetwork",
        retryAfterSeconds: 1500,
      });
    }
    expect(table.taken).not.toContain("service");
    expect(table.count("mine-hour")).toBe(0);
    expect(table.count("mine-day")).toBe(0);
    // Its own refused tries are given back too, so one place freed is one place to have.
    expect(table.count("connection")).toBe(full);
  });

  it("tells the longest wait of one step, not the first it meets", async () => {
    const table = rateLimitTable(
      prismaMock,
      {
        "mine-hour": RATE_POLICIES.emailVerification.max,
        "mine-day": RATE_POLICIES.emailVerificationDaily.max,
      },
      { "mine-hour": 60_000, "mine-day": 30_000_000 },
    );
    expect(await takePlaces(STEPS)).toEqual({
      ok: false,
      refusedBy: "emailVerificationDaily",
      retryAfterSeconds: 30_000,
    });
    expect(table.taken).toEqual(["mine-hour", "mine-day"]);
  });

  it("gives the last place to one of two requests that cross, and to the next once it is back", async () => {
    const last = RATE_POLICIES.emailVerificationSiteDaily.max - 1;
    const table = rateLimitTable(prismaMock, { service: last });
    const crossing = await Promise.all([
      takePlaces([[{ key: "a", policy: "emailVerification" }], [SERVICE]]),
      takePlaces([[{ key: "b", policy: "emailVerification" }], [SERVICE]]),
    ]);
    expect(crossing.filter((p) => p.ok)).toHaveLength(1);
    expect(table.count("service")).toBe(last + 1);
    expect(table.count("a") + table.count("b")).toBe(1);

    const winner = crossing.find((p) => p.ok);
    if (winner?.ok) await winner.giveBack();
    expect((await takePlaces([[SERVICE]])).ok).toBe(true);
    expect((await takePlaces([[SERVICE]])).ok).toBe(false);
  });

  it("counts the same way in memory while the database is down", async () => {
    rateLimitTableDown(prismaMock);
    const key = `memory-${Math.random()}`;
    const steps = [[{ key, policy: "emailVerification" as const }]];
    for (let i = 0; i < RATE_POLICIES.emailVerification.max; i += 1) {
      expect((await takePlaces(steps)).ok).toBe(true);
    }
    // Refused, and refused again: a refusal frees no place that somebody else holds.
    expect((await takePlaces(steps)).ok).toBe(false);
    expect((await takePlaces(steps)).ok).toBe(false);
  });
});
