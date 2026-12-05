/**
 * Credential stuffing: one breached password tried at each of many accounts. Both sign-in
 * routes now pass the connection (the edge's address) to the sign-in gate, so wrong
 * passwords from one connection at any accounts are counted together
 * (src/lib/auth/login-guard.ts, tested in tests/auth/login-guard.test.ts). Here: what a
 * held connection is told on the website and in the apps, and that the password is never
 * checked while it is held.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const signInGateMock = vi.fn();
const recordSignInFailureMock = vi.fn().mockResolvedValue(undefined);
const authenticateMock = vi.fn();
const rateLimitMock = vi.fn();

vi.mock("@/lib/auth/login-guard", () => ({
  signInGate: (...args: unknown[]) => signInGateMock(...args),
  recordSignInFailure: (...args: unknown[]) => recordSignInFailureMock(...args),
  recordSignInSuccess: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/auth", () => ({
  authenticate: (...args: unknown[]) => authenticateMock(...args),
  loginSchema: {
    safeParse: (v: { email: string; password: string }) =>
      typeof v.email === "string" && v.email.includes("@") && typeof v.password === "string"
        ? { success: true, data: v }
        : { success: false },
  },
  getSession: vi.fn().mockResolvedValue({ save: vi.fn() }),
}));
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});
vi.mock("@/lib/security/security-events", () => ({
  reportSecurityBreach: vi.fn().mockResolvedValue(undefined),
  reportSuspiciousActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/auth/web-session", () => ({ createWebSession: async () => "vfw_test" }));
vi.mock("@/lib/data/profile", () => ({ getProfileForUser: vi.fn().mockResolvedValue(null) }));
vi.mock("next/headers", () => ({ cookies: vi.fn().mockResolvedValue({ set: vi.fn() }) }));

const HELD = { open: false, reason: "network", retryAfterSeconds: 600 } as const;
const LOCKED = { open: false, reason: "account", retryAfterSeconds: 300 } as const;

beforeEach(() => {
  signInGateMock.mockReset();
  recordSignInFailureMock.mockClear();
  authenticateMock.mockReset();
  rateLimitMock.mockReset();
  rateLimitMock.mockResolvedValue({ ok: true, remaining: 4, resetAt: Date.now() + 60_000 });
});

function webLogin(email: string): NextRequest {
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "x-forwarded-for": "203.0.113.50",
    },
    body: new URLSearchParams({ email, password: "Password-from-a-breach-1" }).toString(),
  });
  return Object.assign(req, {
    cookies: { get: (name: string) => (name === "vf_dev_id" ? { value: "dev-1" } : undefined) },
  }) as unknown as NextRequest;
}

function appLogin(email: string): NextRequest {
  return new Request("http://localhost/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.50" },
    body: JSON.stringify({
      email,
      password: "Password-from-a-breach-1",
      device: { platform: "ios", installId: "install-0123456789abcdef" },
    }),
  }) as unknown as NextRequest;
}

describe("the website's sign-in", () => {
  it("passes the connection to the gate, and a held one is asked to wait", async () => {
    signInGateMock.mockResolvedValue(HELD);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/login\?error=rate_limited$/);
    expect(signInGateMock).toHaveBeenCalledWith(
      "victim@example.com",
      { kind: "web", credential: "dev-1" },
      "203.0.113.50",
    );
    expect(authenticateMock).not.toHaveBeenCalled();
  });

  it("still says the account is held when it is the account", async () => {
    signInGateMock.mockResolvedValue(LOCKED);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com"));
    expect(res.headers.get("location")).toMatch(/\/login\?error=account_locked$/);
  });

  it("counts a wrong password against the connection it came from", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(null);
    const { POST } = await import("@/app/api/auth/login/route");
    await POST(webLogin("victim@example.com"));
    expect(recordSignInFailureMock).toHaveBeenCalledWith("victim@example.com", "203.0.113.50");
  });

  it("keys its per-connection, per-address bucket on a hash of the address", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(null);
    const { POST } = await import("@/app/api/auth/login/route");
    await POST(webLogin("Victim@Example.com"));
    const key = rateLimitMock.mock.calls[0]![0] as string;
    expect(key).toMatch(/^login:203\.0\.113\.50:[0-9a-f]{32}$/);
    expect(key).not.toContain("example.com");
  });
});

describe("the apps' sign-in", () => {
  it("answers a held connection with a plain 429 and Retry-After, not account_locked", async () => {
    signInGateMock.mockResolvedValue(HELD);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: { code: string; reason?: string } };
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.reason).toBeUndefined();
    expect(res.headers.get("retry-after")).toBe("600");
    expect(signInGateMock).toHaveBeenCalledWith(
      "victim@example.com",
      { kind: "app", installId: "install-0123456789abcdef" },
      "203.0.113.50",
    );
    expect(authenticateMock).not.toHaveBeenCalled();
  });

  it("keeps account_locked for an account held after many wrong passwords", async () => {
    signInGateMock.mockResolvedValue(LOCKED);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: { reason?: string } };
    expect(body.error.reason).toBe("account_locked");
  });

  it("counts a wrong password against the connection it came from", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(null);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(401);
    expect(recordSignInFailureMock).toHaveBeenCalledWith("victim@example.com", "203.0.113.50");
  });
});
