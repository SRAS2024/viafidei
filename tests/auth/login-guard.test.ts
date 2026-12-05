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
  releaseSignInSlot,
  signInDeviceHash,
  signInGate,
  signInNetwork,
} from "@/lib/auth/login-guard";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const EMAIL = "Emma.Dawson@example.com";
const KEY = `login-account:${privateKeyPart(EMAIL)}`;
const IP = "203.0.113.9";
const NETWORK_KEY = `login-network:${IP}`;
const SITE_KEY = "login-site-failures";
const WEB = { kind: "web", credential: "dev-credential-1234567890" } as const;
const APP = { kind: "app", installId: "install-0123456789abcdef" } as const;

/**
 * The rate-limit table as the database keeps it: a count per key, each window ending 10
 * minutes from now. rateLimit() adds one in a single statement (as the real upsert does),
 * rateLimitFull() reads, releaseRateLimit() takes one away (never below zero).
 */
function table(initial: Record<string, number> = {}) {
  const counts = new Map<string, number>(Object.entries(initial));
  const resetAt = () => new Date(Date.now() + 10 * 60_000);
  prismaMock.$queryRaw.mockImplementation(async (sql: { values: unknown[] }) => {
    const key = String(sql.values[1]);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return [{ count, resetAt: resetAt() }];
  });
  prismaMock.rateLimitBucket.findUnique.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) =>
      counts.has(where.bucketKey)
        ? { count: counts.get(where.bucketKey), resetAt: resetAt() }
        : null,
  );
  prismaMock.rateLimitBucket.updateMany.mockImplementation(
    async ({ where }: { where: { bucketKey: string } }) => {
      const count = counts.get(where.bucketKey) ?? 0;
      if (count <= 0) return { count: 0 };
      counts.set(where.bucketKey, count - 1);
      return { count: 1 };
    },
  );
  return counts;
}

/** The keys rateLimit() added one to, in order. */
function takenKeys(): string[] {
  return prismaMock.$queryRaw.mock.calls.map((call) =>
    String((call[0] as { values: unknown[] }).values[1]),
  );
}

beforeEach(() => {
  resetPrismaMock();
  reportSuspiciousActivityMock.mockClear();
  prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
});

describe("wrong passwords at one account", () => {
  it("leave the account open below the limit; the account itself is only read", async () => {
    table({ [KEY]: RATE_POLICIES.loginAccount.max - 1 });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
    expect(takenKeys()).toEqual([NETWORK_KEY]);
    expect(prismaMock.rateLimitBucket.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { bucketKey: KEY } }),
    );
  });

  it("are counted when one is recorded, against the account and the whole site", async () => {
    const counts = table();
    await signInGate(EMAIL, WEB, IP);
    await recordSignInFailure(EMAIL, IP);
    // The connection is counted first, at the gate; the account and the site after the check.
    expect(takenKeys()).toEqual([NETWORK_KEY, KEY, SITE_KEY]);
    // The connection counted the attempt once, at the gate, and keeps it.
    expect(counts.get(NETWORK_KEY)).toBe(1);
    expect(prismaMock.rateLimitBucket.updateMany).not.toHaveBeenCalled();
    expect(JSON.stringify(prismaMock.$queryRaw.mock.calls)).not.toContain("Emma");
  });

  it("at the limit keep out a device that never signed in here, giving its place back", async () => {
    const counts = table({ [KEY]: RATE_POLICIES.loginAccount.max });
    const gate = await signInGate(EMAIL, WEB, IP);
    expect(gate.open).toBe(false);
    if (!gate.open) {
      expect(gate.reason).toBe("account");
      expect(gate.retryAfterSeconds).toBeGreaterThan(0);
    }
    expect(counts.get(NETWORK_KEY)).toBe(0);
  });

  it("at the limit still let in a browser or an app install that signed in before", async () => {
    table({ [KEY]: RATE_POLICIES.loginAccount.max + 5 });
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
    table({ [KEY]: RATE_POLICIES.loginAccount.max });
    expect((await signInGate(EMAIL, { kind: "app", installId: undefined }, IP)).open).toBe(false);
    expect(prismaMock.knownSignInDevice.findFirst).not.toHaveBeenCalled();
  });

  it("are forgotten once the window ends", async () => {
    table();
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
    const counts = table({ [NETWORK_KEY]: RATE_POLICIES.loginNetwork.max });
    const gate = await signInGate("someone-else@example.com", WEB, IP);
    expect(gate).toEqual({ open: false, reason: "network", retryAfterSeconds: expect.any(Number) });
    expect(RATE_POLICIES.loginNetwork).toEqual({ windowMs: 15 * 60_000, max: 20 });
    // The refused attempt was not a wrong password: its place is given back.
    expect(counts.get(NETWORK_KEY)).toBe(RATE_POLICIES.loginNetwork.max);
  });

  it("let exactly the limit through when a burst arrives all at once", async () => {
    // Before the fix the gate only read the count, and counted after the password check:
    // thirty attempts sent together all read 15 and all went through.
    const counts = table({ [NETWORK_KEY]: 15 });
    const gates = await Promise.all(
      Array.from({ length: 30 }, (_, i) => signInGate(`member-${i}@example.com`, WEB, IP)),
    );
    expect(gates.filter((g) => g.open)).toHaveLength(RATE_POLICIES.loginNetwork.max - 15);
    expect(gates.filter((g) => !g.open && g.reason === "network")).toHaveLength(25);
    // The 25 refused gave their places back; the 5 let through hold theirs.
    expect(counts.get(NETWORK_KEY)).toBe(RATE_POLICIES.loginNetwork.max);
  });

  it("count a right password not at all: its place is given back", async () => {
    const counts = table();
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
    expect(counts.get(NETWORK_KEY)).toBe(1);
    await releaseSignInSlot(IP);
    expect(counts.get(NETWORK_KEY)).toBe(0);
    expect(prismaMock.rateLimitBucket.updateMany).toHaveBeenCalledWith({
      where: { bucketKey: NETWORK_KEY, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
  });

  it("are held for at most the 15-minute window: there is no daily count", async () => {
    table();
    await signInGate(EMAIL, WEB, IP);
    await recordSignInFailure(EMAIL, IP);
    expect(takenKeys().some((key) => key.includes("day"))).toBe(false);
    expect(RATE_POLICIES).not.toHaveProperty("loginNetworkDaily");
  });

  it("never keep out the member's own browser or app on a shared connection", async () => {
    table({ [NETWORK_KEY]: 500 });
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue({ id: "k1" });
    expect(await signInGate(EMAIL, WEB, IP)).toEqual({ open: true });
  });

  it("leave other connections open", async () => {
    table({ [NETWORK_KEY]: 500 });
    expect(await signInGate(EMAIL, WEB, "198.51.100.7")).toEqual({ open: true });
  });

  it("say the account is held, not the connection, when both are full", async () => {
    table({ [KEY]: 999, [NETWORK_KEY]: 999 });
    const gate = await signInGate(EMAIL, WEB, IP);
    expect(gate.open).toBe(false);
    if (!gate.open) expect(gate.reason).toBe("account");
  });

  it("count an unknown address in one shared bucket rather than none", async () => {
    table();
    await signInGate(EMAIL, WEB, null);
    expect(takenKeys()).toContain("login-network:unknown");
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
    table({ [SITE_KEY]: RATE_POLICIES.loginSiteAlarm.max - 1 });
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
    table({ [SITE_KEY]: RATE_POLICIES.loginSiteAlarm.max - 2 });
    await recordSignInFailure(EMAIL, IP);
    table({ [SITE_KEY]: RATE_POLICIES.loginSiteAlarm.max });
    await recordSignInFailure(EMAIL, IP);
    expect(reportSuspiciousActivityMock).not.toHaveBeenCalled();
  });

  // A long run reaches the alarm every 15 minutes: 96 emails a day before 2026-12-05.
  it("email at most four times a day; later warnings are recorded, not mailed", async () => {
    table({ [SITE_KEY]: RATE_POLICIES.loginSiteAlarm.max - 1 });
    await recordSignInFailure(EMAIL, IP);
    const event = reportSuspiciousActivityMock.mock.calls[0]![0] as {
      emailAllowance?: { key: string; policy: string };
      recommendedAction: string;
    };
    expect(event.emailAllowance).toEqual({
      key: "security-alerts:login-site",
      policy: "loginSiteAlarmEmails",
    });
    expect(RATE_POLICIES.loginSiteAlarmEmails).toEqual({ windowMs: 24 * 60 * 60_000, max: 4 });
    expect(event.recommendedAction).toContain("At most 4 of these warnings are emailed a day");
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
