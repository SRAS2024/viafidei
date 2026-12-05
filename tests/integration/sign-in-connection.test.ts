// Integration: the sign-in limit per connection (RATE_POLICIES.loginNetwork) against a real
// Postgres. Each attempt takes its place in the connection's count in one database
// statement before the password is checked, so attempts sent all at once cannot all slip
// past (review of a262f0ef: the first version read the count and added to it only after
// the check); the place is given back unless the password was wrong. A held connection is
// answered with its own reason. The local test database's session runs on America/Denver,
// not UTC, so this also shows the give-back does not depend on the session's time zone.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database.

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { recordSignInSuccess, releaseSignInSlot, signInGate } from "@/lib/auth/login-guard";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";

const PREFIX = `int-signin-net-${randomBytes(3).toString("hex")}`;
const EMAIL = `${PREFIX}@integration.test`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;
// One connection for the file (TEST-NET-2), its count emptied before and after.
const IP = `198.51.100.${(randomBytes(1)[0]! % 250) + 1}`;
const NETWORK_KEY = `login-network:${IP}`;
const KNOWN = { platform: "ios" as const, installId: `known-${randomBytes(12).toString("hex")}` };
// An install that never signs in here (the held answer is for such a one).
const STRANGER = {
  platform: "ios" as const,
  installId: `stranger-${randomBytes(12).toString("hex")}`,
};
// A new phone the member signs in from in the first case (it becomes known by doing so).
const NEW_PHONE = {
  platform: "android" as const,
  installId: `new-phone-${randomBytes(12).toString("hex")}`,
};

let userId = "";

function login(email: string, password: string, device: object): Promise<Response> {
  return loginPost(
    new NextRequest("https://etviafidei.com/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": IP },
      body: JSON.stringify({ email, password, device }),
    }),
  );
}

async function connectionCount(): Promise<number> {
  const row = await prisma.rateLimitBucket.findUnique({ where: { bucketKey: NETWORK_KEY } });
  return row?.count ?? 0;
}

async function emptyConnection(): Promise<void> {
  await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: NETWORK_KEY } });
}

beforeAll(async () => {
  await emptyConnection();
  const user = await prisma.user.create({
    data: {
      email: EMAIL,
      passwordHash: await hashPassword(PASSWORD),
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
  userId = user.id;
  // The member's own phone has signed in to the account before.
  await recordSignInSuccess(userId, { kind: "app", installId: KNOWN.installId });
});

afterAll(async () => {
  await emptyConnection();
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
});

describe("wrong passwords from one connection (real DB)", () => {
  it("takes nothing from the count for a right password", async () => {
    for (let i = 0; i < 3; i += 1) {
      const res = await login(EMAIL, PASSWORD, NEW_PHONE);
      expect(res.status).toBe(200);
    }
    expect(await connectionCount()).toBe(0);
  });

  it("fill it at one guess per account, then a new install is told the network is held", async () => {
    for (let i = 0; i < RATE_POLICIES.loginNetwork.max; i += 1) {
      const res = await login(`${PREFIX}-nobody-${i}@integration.test`, PASSWORD, STRANGER);
      expect(res.status).toBe(401);
    }
    expect(await connectionCount()).toBe(RATE_POLICIES.loginNetwork.max);

    const held = await login(EMAIL, PASSWORD, STRANGER);
    expect(held.status).toBe(429);
    const body = (await held.json()) as { error: { code: string; reason?: string } };
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.reason).toBe("network_held");
    const retryAfter = Number(held.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(15 * 60);
    // Refused before the password: not counted.
    expect(await connectionCount()).toBe(RATE_POLICIES.loginNetwork.max);
  });

  it("still lets in the member's own install, and gives its place back", async () => {
    const mine = await login(EMAIL, PASSWORD, KNOWN);
    expect(mine.status).toBe(200);
    expect(await connectionCount()).toBe(RATE_POLICIES.loginNetwork.max);
  });

  it("lets exactly the limit through when a burst arrives all at once", async () => {
    await emptyConnection();
    for (let i = 0; i < 15; i += 1) {
      await rateLimit(NETWORK_KEY, RATE_POLICIES.loginNetwork, { ipAddress: IP });
    }
    const device = { kind: "web" as const, credential: null };
    const gates = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        signInGate(`${PREFIX}-burst-${i}@integration.test`, device, IP),
      ),
    );
    expect(gates.filter((gate) => gate.open)).toHaveLength(RATE_POLICIES.loginNetwork.max - 15);
    expect(gates.filter((gate) => !gate.open && gate.reason === "network")).toHaveLength(5);
    expect(await connectionCount()).toBe(RATE_POLICIES.loginNetwork.max);
    // Those let through, had their passwords been right, give their places back.
    for (let i = 0; i < 5; i += 1) await releaseSignInSlot(IP);
    expect(await connectionCount()).toBe(15);
  });
});
