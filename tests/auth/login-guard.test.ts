import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

const reportSuspiciousActivityMock = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/security/security-events", () => ({
  reportSuspiciousActivity: (...args: unknown[]) => reportSuspiciousActivityMock(...args),
  reportSecurityBreach: vi.fn().mockResolvedValue(undefined),
}));

import {
  clearSignInFailures,
  isKnownDeviceForUser,
  recordSignInFailure,
  recordSignInSuccess,
  signInDeviceHash,
  signInGate,
  signInNetwork,
} from "@/lib/auth/login-guard";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const EMAIL = "Emma.Dawson@example.com";
const KEY = `login-account:${privateKeyPart(EMAIL)}`;
const IP = "203.0.113.9";
const NETWORK_KEY = `login-network:${IP}`;
const NETWORK_DAY_KEY = `login-network-day:${IP}`;
const WEB = { kind: "web", credential: "dev-credential-1234567890" } as const;
const APP = { kind: "app", installId: "install-0123456789abcdef" } as const;

/** Bucket counts by key (absent keys are empty), each ending 10 minutes from now. */
function buckets(counts: Record<string, number>) {
  prismaMock.rateLimitBucket.findUnique.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) =>
      where.bucketKey in counts
        ? { count: counts[where.bucketKey], resetAt: new Date(Date.now() + 10 * 60_000) }
        : null,
  );
}

/** The bucket each counted failure lands in, and the count the database answers with. */
function counting(counts: Record<string, number> = {}) {
  const keys: string[] = [];
  prismaMock.$queryRaw.mockImplementation(async (sql: { values: unknown[] }) => {
    const key = String(sql.values[1]);
    keys.push(key);
    return [{ count: counts[key] ?? 1, resetAt: new Date(Date.now() + 10 * 60_000) }];
  });
  return keys;
}

beforeEach(() => {
  resetPrismaMock();
  reportSuspiciousActivityMock.mockClear();
});

describe("wrong passwords at one account", () => {
  it("leave the account open below the limit, without counting the attempt itself", async () => {
    buckets({ [KEY]: RATE_POLICIES.loginAccount.max - 1 });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.rateLimitBucket.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { bucketKey: KEY } }),
    );
  });

  it("are counted only when one is recorded, against the account and the connection", async () => {
    const keys = counting();
    await recordSignInFailure(EMAIL, IP);
    expect(keys).toEqual(
      expect.arrayContaining([KEY, NETWORK_KEY, NETWORK_DAY_KEY, "login-site-failures"]),
    );
    expect(keys).toHaveLength(4);
    expect(JSON.stringify(prismaMock.$queryRaw.mock.calls)).not.toContain("Emma");
  });

  it("at the limit keep out a device that never signed in here", async () => {
    buckets({ [KEY]: RATE_POLICIES.loginAccount.max });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
    const gate = await signInGate(EMAIL, WEB, IP);
    expect(gate.open).toBe(false);
    if (!gate.open) {
      expect(gate.reason).toBe("account");
      expect(gate.retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it("at the limit still let in a browser or an app install that signed in before", async () => {
    buckets({ [KEY]: RATE_POLICIES.loginAccount.max + 5 });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue({ id: "k1" });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
    expect(prismaMock.knownSignInDevice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deviceHash: signInDeviceHash(WEB), user: { email: "emma.dawson@example.com" } },
      }),
    );
    expect(await signInGate(EMAIL, APP, IP)).toEqual({ open: true });
  });

  it("at the limit keep out a request with no device at all", async () => {
    buckets({ [KEY]: RATE_POLICIES.loginAccount.max });
    expect((await signInGate(EMAIL, { kind: "app", installId: undefined }, IP)).open).toBe(false);
    expect(prismaMock.knownSignInDevice.findFirst).not.toHaveBeenCalled();
  });

  it("are forgotten once the window ends", async () => {
    prismaMock.rateLimitBucket.findUnique.mockResolvedValue({
      count: 999,
      resetAt: new Date(Date.now() - 1),
    });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
  });

  it("are cleared by a password reset", async () => {
    await clearSignInFailures(EMAIL);
    expect(prismaMock.rateLimitBucket.deleteMany).toHaveBeenCalledWith({
      where: { bucketKey: KEY },
    });
  });
});

// Credential stuffing: one breached password tried at each of many accounts never fills
// any one account's bucket, nor `login` (one connection and one address). Before
// 2026-12-05 nothing else counted, so one connection could try a whole breach list.
describe("wrong passwords from one connection, at any accounts", () => {
  it("are capped per connection, so one guess at each of many accounts runs out", async () => {
    buckets({ [NETWORK_KEY]: RATE_POLICIES.loginNetwork.max });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
    const gate = await signInGate("someone-else@example.com", WEB, IP);
    expect(gate).toEqual({ open: false, reason: "network", retryAfterSeconds: expect.any(Number) });
    expect(RATE_POLICIES.loginNetwork).toEqual({ windowMs: 15 * 60_000, max: 20 });
  });

  it("are capped per day as well", async () => {
    buckets({ [NETWORK_DAY_KEY]: RATE_POLICIES.loginNetworkDaily.max });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
    const gate = await signInGate(EMAIL, APP, IP);
    expect(gate.open).toBe(false);
    if (!gate.open) expect(gate.reason).toBe("network");
    expect(RATE_POLICIES.loginNetworkDaily).toEqual({ windowMs: 24 * 60 * 60_000, max: 100 });
  });

  it("never keep out the member's own browser or app on a shared connection", async () => {
    buckets({ [NETWORK_KEY]: 500, [NETWORK_DAY_KEY]: 500 });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue({ id: "k1" });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
  });

  it("leave other connections open", async () => {
    buckets({ [NETWORK_KEY]: 500, [NETWORK_DAY_KEY]: 500 });
    expect(await signInGate(EMAIL, WEB, "198.51.100.7")).toEqual({ open: true });
  });

  it("say the account is held, not the connection, when both are full", async () => {
    buckets({ [KEY]: 999, [NETWORK_KEY]: 999 });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
    const gate = await signInGate(EMAIL, WEB, IP);
    expect(gate.open).toBe(false);
    if (!gate.open) expect(gate.reason).toBe("account");
  });

  it("count an unknown address in one shared bucket rather than none", async () => {
    const keys = counting();
    await recordSignInFailure(EMAIL, null);
    expect(keys).toContain("login-network:unknown");
  });
});

describe("the connection a sign-in counts against", () => {
  it("is the IPv4 address itself, however it is written", () => {
    expect(signInNetwork("203.0.113.9")).toBe("203.0.113.9");
    expect(signInNetwork("::ffff:203.0.113.9")).toBe("203.0.113.9");
  });

  it("is the /64 of an IPv6 address, written one way", () => {
    const a = signInNetwork("2001:db8:1:2:aaaa:bbbb:cccc:1");
    expect(a).toBe("2001:db8:1:2::/64");
    expect(signInNetwork("2001:0DB8:0001:0002:ffff:ffff:ffff:ffff")).toBe(a);
    expect(signInNetwork("2001:db8:1:2::9")).toBe(a);
    expect(signInNetwork("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(signInNetwork("::1")).toBe("0:0:0:0::/64");
    expect(signInNetwork("2001:db8:1:3::9")).not.toBe(a);
  });

  it("is one shared bucket when the address is unknown", () => {
    for (const ip of [null, undefined, "", "0.0.0.0", "unknown"]) {
      expect(signInNetwork(ip)).toBe("unknown");
    }
  });
});

describe("wrong passwords across the whole site", () => {
  it("warn the administrator once, at the failure that reaches the limit", async () => {
    counting({ "login-site-failures": RATE_POLICIES.loginSiteAlarm.max });
    await recordSignInFailure(EMAIL, IP);
    expect(reportSuspiciousActivityMock).toHaveBeenCalledTimes(1);
    const event = reportSuspiciousActivityMock.mock.calls[0]![0] as {
      kind: string;
      summary: string;
    };
    expect(event.kind).toBe("member_sign_in_failures_site_wide");
    expect(event.summary).not.toContain("Emma");
  });

  it("do not warn below the limit, nor again after it in the same window", async () => {
    counting({ "login-site-failures": RATE_POLICIES.loginSiteAlarm.max - 1 });
    await recordSignInFailure(EMAIL, IP);
    counting({ "login-site-failures": RATE_POLICIES.loginSiteAlarm.max + 1 });
    await recordSignInFailure(EMAIL, IP);
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });
});

describe("known devices", () => {
  it("are held as an HMAC, different for the web cookie and the app install", () => {
    const web = signInDeviceHash({ kind: "web", credential: "same-value-1234567890" });
    const app = signInDeviceHash({ kind: "app", installId: "same-value-1234567890" });
    expect(web).toMatch(/^[0-9a-f]{64}$/);
    expect(app).toMatch(/^[0-9a-f]{64}$/);
    expect(web).not.toBe(app);
  });

  it("are remembered on a successful sign-in", async () => {
    prismaMock.knownSignInDevice.upsert.mockResolvedValue({});
    const now = new Date("2026-11-28T12:00:00Z");
    await recordSignInSuccess("u1", APP, now);
    const call = prismaMock.knownSignInDevice.upsert.mock.calls[0]![0];
    expect(call.where).toEqual({
      userId_deviceHash: { userId: "u1", deviceHash: signInDeviceHash(APP) },
    });
    expect(call.update).toEqual({ lastSignInAt: now });
    expect(JSON.stringify(call)).not.toContain(APP.installId);
  });

  it("are never written for a request without one", async () => {
    await recordSignInSuccess("u1", { kind: "web", credential: null });
    expect(prismaMock.knownSignInDevice.upsert).not.toHaveBeenCalled();
  });

  it("are looked up by account id for a reset request", async () => {
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue({ id: "k1" });
    expect(await isKnownDeviceForUser("u1", WEB)).toBe(true);
    expect(prismaMock.knownSignInDevice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", deviceHash: signInDeviceHash(WEB) } }),
    );
    expect(await isKnownDeviceForUser("u1", { kind: "web", credential: null })).toBe(false);
  });
});
