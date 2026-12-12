// Integration: renewing an app's login (docs/api-v1.md §7.1) through the real routes and a real
// Postgres. A renewal whose answer was lost is granted again however late and however often, as
// long as nobody used the pair it brought; then the old token is a copy and the login ends. The
// requests that meet here truly run at once, which a table in memory cannot show
// (tests/auth/app-session.test.ts holds the rule itself, moment by moment).
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as logoutPost } from "@/app/api/v1/auth/logout/route";
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route";
import { GET as meGet } from "@/app/api/v1/me/route";
import { createAppSession, type AppTokens } from "@/lib/auth/app-session";
import { prisma } from "@/lib/db/client";

const PREFIX = `int-renewal-${randomBytes(3).toString("hex")}`;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
let userId = "";

const call = (path: string, init: { body?: unknown; token?: string } = {}) =>
  new NextRequest(`https://etviafidei.com${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: {
      "x-forwarded-for": "198.18.9.9",
      "content-type": "application/json",
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });

const askAgain = (refreshToken: string) =>
  refreshPost(call("/api/v1/auth/refresh", { body: { refreshToken } }));
async function renew(refreshToken: string): Promise<AppTokens> {
  const res = await askAgain(refreshToken);
  expect(res.status).toBe(200);
  return ((await res.json()) as { tokens: AppTokens }).tokens;
}
const isIn = async (tokens: AppTokens) =>
  (await meGet(call("/api/v1/me", { token: tokens.accessToken }))).status === 200;

async function phone(name = "Emma's iPhone") {
  const { session, tokens } = await createAppSession(userId, { name, platform: "ios" });
  return { id: session.id, tokens };
}
const isLoggedIn = async (id: string) => (await prisma.appSession.count({ where: { id } })) === 1;

/** Lets that much time go by for one login: everything written down so far is that much older. */
async function later(id: string, ms: number) {
  const interval = `${ms / 1000} seconds`;
  await prisma.$executeRaw`
    UPDATE "AppSession"
       SET "rotatedAt" = "rotatedAt" - ${interval}::interval,
           "regrantedAt" = "regrantedAt" - ${interval}::interval,
           "lastSeenAt" = "lastSeenAt" - ${interval}::interval,
           "accessExpiresAt" = "accessExpiresAt" - ${interval}::interval,
           "refreshExpiresAt" = "refreshExpiresAt" - ${interval}::interval
     WHERE "id" = ${id}`;
}

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
  userId = user.id;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
});

describe("an app whose renewal was answered to nobody", () => {
  it.each([
    ["two minutes", 2 * MINUTE],
    ["two days", 2 * DAY],
  ])("stays logged in when it asks again after %s", async (_name, ms) => {
    const { id, tokens } = await phone();
    await renew(tokens.refreshToken);
    await later(id, ms);
    const pair = await renew(tokens.refreshToken);
    expect(await isIn(pair)).toBe(true);
    expect(await isLoggedIn(id)).toBe(true);
  });

  it("stays logged in when the second answer is lost too, and the third", async () => {
    const { id, tokens } = await phone();
    const lost = [await renew(tokens.refreshToken)];
    await later(id, 5_000);
    lost.push(await renew(tokens.refreshToken));
    await later(id, 2 * DAY);
    lost.push(await renew(tokens.refreshToken));
    const pair = await renew(tokens.refreshToken);
    for (const worthless of lost) expect(await isIn(worthless)).toBe(false);
    expect(await isIn(pair)).toBe(true);
    const next = await renew(pair.refreshToken);
    expect(await isIn(next)).toBe(true);
  });
});

describe("a copied token", () => {
  it("ends the login once the pair has been used, for both who hold one", async () => {
    const { id, tokens } = await phone();
    const pair = await renew(tokens.refreshToken);
    expect(await isIn(pair)).toBe(true);
    const copy = await askAgain(tokens.refreshToken);
    expect(copy.status).toBe(401);
    expect((await copy.json()).error.reason).toBe("invalid_token");
    expect(await isLoggedIn(id)).toBe(false);
    expect(await isIn(pair)).toBe(false);
    expect((await askAgain(pair.refreshToken)).status).toBe(401);
  });

  it("whose holder came first is out as soon as the member's own phone asks", async () => {
    const { id, tokens } = await phone();
    const thief = await renew(tokens.refreshToken);
    expect(await isIn(thief)).toBe(true);
    expect((await askAgain(tokens.refreshToken)).status).toBe(401);
    expect(await isLoggedIn(id)).toBe(false);
    expect(await isIn(thief)).toBe(false);
  });

  it("leaves the member's other devices logged in", async () => {
    const one = await phone("Emma's iPhone");
    const two = await phone("Emma's iPad");
    const pair = await renew(one.tokens.refreshToken);
    await isIn(pair);
    expect((await askAgain(one.tokens.refreshToken)).status).toBe(401);
    expect(await isLoggedIn(one.id)).toBe(false);
    expect(await isIn(await renew(two.tokens.refreshToken))).toBe(true);
  });
});

describe("calls at the same moment", () => {
  it("of two phones each get their own, and both stay logged in", async () => {
    const [one, two] = [await phone("Emma's iPhone"), await phone("Emma's iPad")];
    const pairs = await Promise.all([
      renew(one.tokens.refreshToken),
      renew(two.tokens.refreshToken),
    ]);
    expect(await Promise.all(pairs.map(isIn))).toEqual([true, true]);
  });

  it("with one token are all granted, one pair is good, and nobody is logged out", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id, tokens } = await phone();
      const answers = await Promise.all(
        Array.from({ length: 5 }, () => askAgain(tokens.refreshToken)),
      );
      expect(answers.map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
      expect(await isLoggedIn(id)).toBe(true);
      const pairs = await Promise.all(
        answers.map(async (res) => ((await res.json()) as { tokens: AppTokens }).tokens),
      );
      const good: boolean[] = [];
      for (const pair of pairs) good.push(await isIn(pair));
      expect(good.filter(Boolean)).toHaveLength(1);
    }
  });

  it("keep the app in, whichever of its two requests the server took first", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id, tokens } = await phone();
      // One answer reaches the app, the other nobody.
      const [got] = await Promise.all([renew(tokens.refreshToken), renew(tokens.refreshToken)]);
      // As the app does: a call, and if it is refused, a renewal with what it has.
      const pair = (await isIn(got)) ? got : await renew(got.refreshToken);
      expect(await isIn(pair)).toBe(true);
      expect(await isLoggedIn(id)).toBe(true);
    }
  });

  it("with a new pair all pass, and its first use is written down", async () => {
    const { id, tokens } = await phone();
    const pair = await renew(tokens.refreshToken);
    const calls = await Promise.all(Array.from({ length: 8 }, () => isIn(pair)));
    expect(calls).toEqual(Array.from({ length: 8 }, () => true));
    const row = await prisma.appSession.findUniqueOrThrow({ where: { id } });
    expect(row.lastSeenAt.getTime()).toBeGreaterThan(row.rotatedAt!.getTime());
  });

  it("never leave a login that two holders use", async () => {
    // A copy asks in the very moment of the pair's first call: the pair is replaced and the call
    // refused, or the copy is told to come again, or the login ends. Never are both served.
    for (let round = 0; round < 20; round += 1) {
      const { tokens } = await phone();
      const pair = await renew(tokens.refreshToken);
      const [mine, copy] = await Promise.all([isIn(pair), askAgain(tokens.refreshToken)]);
      expect([200, 401, 503]).toContain(copy.status);
      if (copy.status === 200) {
        const theirs = ((await copy.json()) as { tokens: AppTokens }).tokens;
        expect(await isIn(theirs)).toBe(true);
        expect(await isIn(pair)).toBe(false);
      } else if (copy.status === 503) {
        expect(mine).toBe(true);
        expect((await askAgain(tokens.refreshToken)).status).toBe(401);
      }
    }
  });
});

it("logging out still ends it at once", async () => {
  const { id, tokens } = await phone();
  const pair = await renew(tokens.refreshToken);
  await logoutPost(call("/api/v1/auth/logout", { token: pair.accessToken, body: {} }));
  expect(await isLoggedIn(id)).toBe(false);
  expect((await askAgain(pair.refreshToken)).status).toBe(401);
});
