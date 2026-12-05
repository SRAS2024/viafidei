/**
 * Reset emails to one account are capped from every connection together
 * (RATE_POLICIES.passwordResetAddress / passwordResetAddressDaily). Before 2026-12-05 only
 * the per-connection limit applied, so anyone could send a member dozens of genuine reset
 * emails an hour from many connections (each also a new token row), spending the sending
 * allowance that admin sign-in codes share. The cap is applied off the response path and
 * only for real accounts, so the answer still never says whether an account exists; and
 * a browser that has signed in to the account before is never held by it.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const rateLimitMock = vi.fn();
const findUserByEmailMock = vi.fn();
const issuePasswordResetTokenMock = vi.fn();
const sendPasswordResetEmailMock = vi.fn();
const isKnownDeviceForUserMock = vi.fn();

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});
vi.mock("@/lib/auth", () => ({
  findUserByEmail: (...args: unknown[]) => findUserByEmailMock(...args),
  issuePasswordResetToken: (...args: unknown[]) => issuePasswordResetTokenMock(...args),
}));
vi.mock("@/lib/email", () => ({
  sendPasswordResetEmail: (...args: unknown[]) => sendPasswordResetEmailMock(...args),
}));
vi.mock("@/lib/security/auth-storage", () => ({
  checkAuthTokenStorage: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/auth/login-guard", () => ({
  isKnownDeviceForUser: (...args: unknown[]) => isKnownDeviceForUserMock(...args),
}));

import { deliverPasswordReset } from "@/lib/auth/password-reset-request";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const MEMBER = {
  id: "u1",
  email: "maria@example.test",
  firstName: "Maria",
  lastName: "G",
  language: "en",
};
const HOUR_KEY = `forgot-address:${privateKeyPart(MEMBER.email)}`;
const DAY_KEY = `forgot-address-day:${privateKeyPart(MEMBER.email)}`;

/** Every bucket answers ok except those named, which are full. */
function full(...keys: string[]) {
  rateLimitMock.mockImplementation(async (key: string) => ({
    ok: !keys.includes(key),
    remaining: keys.includes(key) ? 0 : 1,
    resetAt: Date.now() + 60_000,
  }));
}

const bucketKeys = () => rateLimitMock.mock.calls.map((call) => call[0] as string);

beforeEach(() => {
  rateLimitMock.mockReset();
  findUserByEmailMock.mockReset();
  issuePasswordResetTokenMock.mockReset();
  sendPasswordResetEmailMock.mockReset();
  isKnownDeviceForUserMock.mockReset();
  isKnownDeviceForUserMock.mockResolvedValue(false);
  full();
  issuePasswordResetTokenMock.mockResolvedValue({
    token: "raw-token",
    expiresAt: new Date(Date.now() + 15 * 60_000),
  });
  sendPasswordResetEmailMock.mockResolvedValue({ ok: true, delivery: "sent" });
});

describe("reset emails to one account", () => {
  it("are sent while the account's hour and day have room, counted without the address", async () => {
    await deliverPasswordReset(MEMBER, "req-1");
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    expect(bucketKeys()).toEqual([HOUR_KEY, DAY_KEY]);
    expect(JSON.stringify(rateLimitMock.mock.calls)).not.toContain("maria");
    expect(rateLimitMock).toHaveBeenCalledWith(HOUR_KEY, RATE_POLICIES.passwordResetAddress, {
      userId: "u1",
    });
  });

  it("stop once the hour is used: no token, no email, and the day is not spent", async () => {
    full(HOUR_KEY);
    await deliverPasswordReset(MEMBER, "req-2");
    expect(issuePasswordResetTokenMock).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
    expect(bucketKeys()).toEqual([HOUR_KEY]);
  });

  it("stop once the day is used", async () => {
    full(DAY_KEY);
    await deliverPasswordReset(MEMBER, "req-3");
    expect(issuePasswordResetTokenMock).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
  });

  it("never hold back the member's own browser, which is not counted", async () => {
    full(HOUR_KEY, DAY_KEY);
    isKnownDeviceForUserMock.mockResolvedValue(true);
    const device = { kind: "web", credential: "members-own-browser" } as const;
    await deliverPasswordReset(MEMBER, "req-4", device);
    expect(isKnownDeviceForUserMock).toHaveBeenCalledWith("u1", device);
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    expect(rateLimitMock).not.toHaveBeenCalled();
  });

  it("are capped at 3 an hour and 6 a day", () => {
    expect(RATE_POLICIES.passwordResetAddress).toEqual({ windowMs: 60 * 60_000, max: 3 });
    expect(RATE_POLICIES.passwordResetAddressDaily).toEqual({
      windowMs: 24 * 60 * 60_000,
      max: 6,
    });
  });
});

describe("the forgot-password answer", () => {
  function post(email: string): NextRequest {
    return new Request("http://localhost/api/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.1" },
      body: JSON.stringify({ email }),
    }) as unknown as NextRequest;
  }

  it("is the same for a held account, a free account and no account", async () => {
    const { POST } = await import("@/app/api/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(null);
    const none = await POST(post("nobody@example.test"));
    findUserByEmailMock.mockResolvedValue(MEMBER);
    const free = await POST(post(MEMBER.email));
    await vi.waitFor(() => expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1));
    full(HOUR_KEY);
    const held = await POST(post(MEMBER.email));
    const bodies = await Promise.all([none, free, held].map((r) => r.json()));
    expect(new Set([none.status, free.status, held.status])).toEqual(new Set([200]));
    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
  });

  it("never counts an address with no account against anything but the connection", async () => {
    const { POST } = await import("@/app/api/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(null);
    await POST(post("nobody@example.test"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(bucketKeys()).toEqual(["forgot:203.0.113.1"]);
  });

  it("passes the asking browser along, so the member's own may always ask", async () => {
    const { POST } = await import("@/app/api/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(MEMBER);
    isKnownDeviceForUserMock.mockResolvedValue(true);
    const req = Object.assign(post(MEMBER.email), {
      cookies: { get: (name: string) => (name === "vf_dev_id" ? { value: "dev-9" } : undefined) },
    }) as unknown as NextRequest;
    await POST(req);
    await vi.waitFor(() =>
      expect(isKnownDeviceForUserMock).toHaveBeenCalledWith("u1", {
        kind: "web",
        credential: "dev-9",
      }),
    );
  });
});
