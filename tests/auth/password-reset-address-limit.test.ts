/**
 * Reset emails to one account are capped from every connection together
 * (RATE_POLICIES.passwordResetAddress). Before 2026-12-05 only the per-connection limit
 * applied, so anyone could send a member dozens of genuine reset emails an hour from many
 * connections (each also a new token row), spending the sending allowance that admin
 * sign-in codes share. The cap is applied off the response path and only for real
 * accounts, so the answer still never says whether an account exists.
 *
 * A cap must never keep a member from a link: the first version (3 an hour, 6 a day) let
 * anyone who asked 6 times a day keep a member from ever getting a link that worked
 * (links last 15 minutes) while the page said one was sent. So now a request is held only
 * while a link that still works is already in the member's inbox; the window is a link's
 * life, with no daily cap; a link whose email never went out is withdrawn; and a browser
 * or app install that has signed in to the account before is never held.
 *
 * All of this is for members who have verified their address. One that nobody has verified
 * may be a stranger's: tests/auth/password-reset-unverified.test.ts.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const rateLimitMock = vi.fn();
const findUserByEmailMock = vi.fn();
const issuePasswordResetTokenMock = vi.fn();
const hasWorkingPasswordResetLinkMock = vi.fn();
const withdrawPasswordResetTokenMock = vi.fn();
const sendPasswordResetEmailMock = vi.fn();
const isKnownDeviceForUserMock = vi.fn();

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});
vi.mock("@/lib/auth", () => ({
  findUserByEmail: (...args: unknown[]) => findUserByEmailMock(...args),
  issuePasswordResetToken: (...args: unknown[]) => issuePasswordResetTokenMock(...args),
  hasWorkingPasswordResetLink: (...args: unknown[]) => hasWorkingPasswordResetLinkMock(...args),
  withdrawPasswordResetToken: (...args: unknown[]) => withdrawPasswordResetTokenMock(...args),
}));
vi.mock("@/lib/email", () => ({
  sendPasswordResetEmail: (...args: unknown[]) => sendPasswordResetEmailMock(...args),
}));
vi.mock("@/lib/security/auth-storage", () => ({
  checkAuthTokenStorage: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/auth/login-guard", () => ({
  isKnownDeviceForUser: (...args: unknown[]) => isKnownDeviceForUserMock(...args),
  signInNetwork: (ip: string | null | undefined) => ip ?? "unknown",
}));

import { deliverPasswordReset, type RecoveryUser } from "@/lib/auth/password-reset-request";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const MEMBER = {
  id: "u1",
  email: "maria@example.test",
  firstName: "Maria",
  lastName: "G",
  language: "en",
  role: "USER",
  emailVerifiedAt: new Date("2026-12-01T09:00:00Z"),
} as RecoveryUser;
const ACCOUNT_KEY = `forgot-address:${privateKeyPart(MEMBER.email)}`;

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
  hasWorkingPasswordResetLinkMock.mockReset();
  withdrawPasswordResetTokenMock.mockReset();
  sendPasswordResetEmailMock.mockReset();
  isKnownDeviceForUserMock.mockReset();
  isKnownDeviceForUserMock.mockResolvedValue(false);
  hasWorkingPasswordResetLinkMock.mockResolvedValue(false);
  withdrawPasswordResetTokenMock.mockResolvedValue(undefined);
  full();
  issuePasswordResetTokenMock.mockResolvedValue({
    token: "raw-token",
    expiresAt: new Date(Date.now() + 15 * 60_000),
  });
  sendPasswordResetEmailMock.mockResolvedValue({ ok: true, delivery: "sent" });
});

describe("reset emails to one account", () => {
  it("are sent while the account's allowance has room, counted without the address", async () => {
    await deliverPasswordReset(MEMBER, "req-1");
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    expect(bucketKeys()).toEqual([ACCOUNT_KEY]);
    expect(JSON.stringify(rateLimitMock.mock.calls)).not.toContain("maria");
    expect(rateLimitMock).toHaveBeenCalledWith(ACCOUNT_KEY, RATE_POLICIES.passwordResetAddress, {
      userId: "u1",
    });
  });

  it("are held once the allowance is used, while a working link is already in the inbox", async () => {
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(true);
    await deliverPasswordReset(MEMBER, "req-2");
    expect(hasWorkingPasswordResetLinkMock).toHaveBeenCalledWith("u1");
    expect(issuePasswordResetTokenMock).not.toHaveBeenCalled();
    expect(sendPasswordResetEmailMock).not.toHaveBeenCalled();
  });

  it("are never held while no working link is in the inbox, whatever the allowance", async () => {
    // Someone asking again and again has used the allowance; the member's own links have
    // expired (or been used). The member's request still gets a link.
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(false);
    await deliverPasswordReset(MEMBER, "req-3");
    expect(issuePasswordResetTokenMock).toHaveBeenCalledWith("u1");
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
  });

  it("look for a working link before the cap", async () => {
    await deliverPasswordReset(MEMBER, "req-4");
    const looked = hasWorkingPasswordResetLinkMock.mock.invocationCallOrder[0]!;
    const counted = rateLimitMock.mock.invocationCallOrder[0]!;
    expect(looked).toBeLessThan(counted);
  });

  it("withdraw a link whose email the email service refused, so it never counts as sent", async () => {
    sendPasswordResetEmailMock.mockResolvedValue({
      ok: false,
      reason: "delivery_failed",
      statusCode: 503,
    });
    await deliverPasswordReset(MEMBER, "req-5");
    expect(withdrawPasswordResetTokenMock).toHaveBeenCalledWith("raw-token");
  });

  it("withdraw a link whose send failed outright", async () => {
    sendPasswordResetEmailMock.mockRejectedValue(new Error("socket hang up"));
    await deliverPasswordReset(MEMBER, "req-6");
    expect(withdrawPasswordResetTokenMock).toHaveBeenCalledWith("raw-token");
  });

  it("keep a link that was sent", async () => {
    await deliverPasswordReset(MEMBER, "req-7");
    expect(withdrawPasswordResetTokenMock).not.toHaveBeenCalled();
  });

  it("never hold back the member's own browser, which is not counted", async () => {
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(true);
    isKnownDeviceForUserMock.mockResolvedValue(true);
    const device = { kind: "web", credential: "members-own-browser" } as const;
    await deliverPasswordReset(MEMBER, "req-8", device);
    expect(isKnownDeviceForUserMock).toHaveBeenCalledWith("u1", device);
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
    expect(rateLimitMock).not.toHaveBeenCalled();
  });

  it("never hold back the member's own app install either", async () => {
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(true);
    isKnownDeviceForUserMock.mockResolvedValue(true);
    const device = { kind: "app", installId: "install-0123456789abcdef" } as const;
    await deliverPasswordReset(MEMBER, "req-9", device);
    expect(isKnownDeviceForUserMock).toHaveBeenCalledWith("u1", device);
    expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1);
  });

  it("are capped at 3 in a link's 15-minute life, with no daily cap", () => {
    expect(RATE_POLICIES.passwordResetAddress).toEqual({ windowMs: 15 * 60_000, max: 3 });
    expect(RATE_POLICIES).not.toHaveProperty("passwordResetAddressDaily");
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
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(true);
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

describe("the apps' forgot-password (POST /api/v1/auth/forgot-password)", () => {
  function appPost(body: unknown): NextRequest {
    return new Request("http://localhost/api/v1/auth/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.2" },
      body: JSON.stringify(body),
    }) as unknown as NextRequest;
  }

  it("still takes { email } alone", async () => {
    const { POST } = await import("@/app/api/v1/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(MEMBER);
    const res = await POST(appPost({ email: MEMBER.email }));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ sent: true });
    await vi.waitFor(() => expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1));
    expect(isKnownDeviceForUserMock).not.toHaveBeenCalled();
  });

  it("passes the install along, so the member's own app may always ask", async () => {
    const { POST } = await import("@/app/api/v1/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(MEMBER);
    full(ACCOUNT_KEY);
    hasWorkingPasswordResetLinkMock.mockResolvedValue(true);
    isKnownDeviceForUserMock.mockResolvedValue(true);
    const res = await POST(
      appPost({ email: MEMBER.email, device: { installId: "install-0123456789abcdef" } }),
    );
    expect(res.status).toBe(202);
    await vi.waitFor(() => expect(sendPasswordResetEmailMock).toHaveBeenCalledTimes(1));
    expect(isKnownDeviceForUserMock).toHaveBeenCalledWith("u1", {
      kind: "app",
      installId: "install-0123456789abcdef",
    });
  });

  it("takes the same device object the apps send at sign-in", async () => {
    const { POST } = await import("@/app/api/v1/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(null);
    const res = await POST(
      appPost({
        email: "someone@example.test",
        device: {
          name: "Emma's iPhone",
          platform: "ios",
          installId: "install-0123456789abcdef",
          appVersion: "1.0.0 (12)",
        },
      }),
    );
    expect(res.status).toBe(202);
  });

  it("answers the same, account or not, with or without a device", async () => {
    const { POST } = await import("@/app/api/v1/auth/forgot-password/route");
    findUserByEmailMock.mockResolvedValue(null);
    const none = await POST(appPost({ email: "nobody@example.test" }));
    findUserByEmailMock.mockResolvedValue(MEMBER);
    const known = await POST(
      appPost({ email: MEMBER.email, device: { installId: "install-0123456789abcdef" } }),
    );
    expect(none.status).toBe(known.status);
    expect(await none.json()).toEqual(await known.json());
  });

  it("refuses a device field it does not know, or an install id that is not one", async () => {
    const { POST } = await import("@/app/api/v1/auth/forgot-password/route");
    const extra = await POST(appPost({ email: MEMBER.email, device: { serial: "ABC" } }));
    expect(extra.status).toBe(400);
    const bad = await POST(appPost({ email: MEMBER.email, device: { installId: "x" } }));
    expect(bad.status).toBe(400);
  });
});
