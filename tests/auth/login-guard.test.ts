import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import {
  clearSignInFailures,
  recordSignInFailure,
  recordSignInSuccess,
  signInDeviceHash,
  signInGate,
} from "@/lib/auth/login-guard";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const EMAIL = "Emma.Dawson@example.com";
const KEY = `login-account:${privateKeyPart(EMAIL)}`;
const WEB = { kind: "web", credential: "dev-credential-1234567890" } as const;
const APP = { kind: "app", installId: "install-0123456789abcdef" } as const;

function bucket(count: number) {
  prismaMock.rateLimitBucket.findUnique.mockResolvedValue({
    count,
    resetAt: new Date(Date.now() + 10 * 60_000),
  });
}

beforeEach(() => resetPrismaMock());

describe("wrong passwords at one account", () => {
  it("leave the account open below the limit, without counting the attempt itself", async () => {
    bucket(RATE_POLICIES.loginAccount.max - 1);
    expect(await signInGate(EMAIL, WEB)).toEqual({ open: true });
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.rateLimitBucket.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { bucketKey: KEY } }),
    );
  });

  it("are counted only when one is recorded", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ count: 1, resetAt: new Date() }]);
    await recordSignInFailure(EMAIL, "203.0.113.9");
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(prismaMock.$queryRaw.mock.calls[0])).toContain(KEY);
    expect(JSON.stringify(prismaMock.$queryRaw.mock.calls[0])).not.toContain("Emma");
  });

  it("at the limit keep out a device that never signed in here", async () => {
    bucket(RATE_POLICIES.loginAccount.max);
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue(null);
    const gate = await signInGate(EMAIL, WEB);
    expect(gate.open).toBe(false);
    if (!gate.open) expect(gate.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("at the limit still let in a browser or an app install that signed in before", async () => {
    bucket(RATE_POLICIES.loginAccount.max + 5);
    prismaMock.knownSignInDevice.findFirst.mockResolvedValue({ id: "k1" });
    expect(await signInGate(EMAIL, WEB)).toEqual({ open: true });
    expect(prismaMock.knownSignInDevice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deviceHash: signInDeviceHash(WEB), user: { email: "emma.dawson@example.com" } },
      }),
    );
    expect(await signInGate(EMAIL, APP)).toEqual({ open: true });
  });

  it("at the limit keep out a request with no device at all", async () => {
    bucket(RATE_POLICIES.loginAccount.max);
    expect((await signInGate(EMAIL, { kind: "app", installId: undefined })).open).toBe(false);
    expect(prismaMock.knownSignInDevice.findFirst).not.toHaveBeenCalled();
  });

  it("are forgotten once the window ends", async () => {
    prismaMock.rateLimitBucket.findUnique.mockResolvedValue({
      count: 999,
      resetAt: new Date(Date.now() - 1),
    });
    expect(await signInGate(EMAIL, WEB)).toEqual({ open: true });
  });

  it("are cleared by a password reset", async () => {
    await clearSignInFailures(EMAIL);
    expect(prismaMock.rateLimitBucket.deleteMany).toHaveBeenCalledWith({
      where: { bucketKey: KEY },
    });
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
});
