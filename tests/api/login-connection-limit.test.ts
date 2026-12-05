/**
 * Credential stuffing: one breached password tried at each of many accounts. Both sign-in
 * routes pass the connection (the edge's address) to the sign-in gate, so wrong passwords
 * from one connection at any accounts are counted together (src/lib/auth/login-guard.ts,
 * tested in tests/auth/login-guard.test.ts). Here: what a held connection is told on the
 * website and in the apps (its own reason, not "too many requests, wait a moment"), that
 * the password is never checked while it is held, and that the place the gate took in the
 * connection's count is given back unless the password was wrong.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const signInGateMock = vi.fn();
const recordSignInFailureMock = vi.fn().mockResolvedValue(undefined);
const releaseSignInSlotMock = vi.fn().mockResolvedValue(undefined);
const authenticateMock = vi.fn();
const rateLimitMock = vi.fn();

vi.mock("@/lib/auth/login-guard", () => ({
  signInGate: (...args: unknown[]) => signInGateMock(...args),
  recordSignInFailure: (...args: unknown[]) => recordSignInFailureMock(...args),
  releaseSignInSlot: (...args: unknown[]) => releaseSignInSlotMock(...args),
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
vi.mock("@/lib/legal/acceptance", () => ({
  agreementStatusFor: vi.fn().mockResolvedValue({ required: false }),
}));
vi.mock("@/lib/api-v1/agreement", () => ({ agreementForMe: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/auth/app-session", () => ({
  createAppSession: vi.fn().mockResolvedValue({
    tokens: { accessToken: "a", refreshToken: "r" },
    session: { id: "s1" },
  }),
  authenticateAccessToken: vi.fn().mockResolvedValue(null),
  APP_PLATFORMS: ["ios", "android"],
}));
vi.mock("@/lib/api-v1/account", () => ({ presentUser: (u: { id: string }) => ({ id: u.id }) }));

const HELD = { open: false, reason: "network", retryAfterSeconds: 600 } as const;
const LOCKED = { open: false, reason: "account", retryAfterSeconds: 300 } as const;
const MEMBER = { id: "u1", email: "victim@example.com", language: null };

beforeEach(() => {
  signInGateMock.mockReset();
  recordSignInFailureMock.mockClear();
  releaseSignInSlotMock.mockClear();
  authenticateMock.mockReset();
  rateLimitMock.mockReset();
  rateLimitMock.mockResolvedValue({ ok: true, remaining: 4, resetAt: Date.now() + 60_000 });
});

function webLogin(email: string, next?: string): NextRequest {
  const form = new URLSearchParams({ email, password: "Password-from-a-breach-1" });
  if (next) form.set("next", next);
  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "x-forwarded-for": "203.0.113.50",
    },
    body: form.toString(),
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
  it("passes the connection to the gate, and tells a held one it is the network", async () => {
    signInGateMock.mockResolvedValue(HELD);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com"));
    expect(res.status).toBe(303);
    // Its own reason, with the minutes left; not "Too many requests. Please wait a moment".
    expect(res.headers.get("location")).toMatch(/\/login\?error=network_held&minutes=10$/);
    expect(signInGateMock).toHaveBeenCalledWith(
      "victim@example.com",
      { kind: "web", credential: "dev-1" },
      "203.0.113.50",
    );
    expect(authenticateMock).not.toHaveBeenCalled();
  });

  it("keeps the page the reader was going to", async () => {
    signInGateMock.mockResolvedValue(HELD);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com", "/prayers/hail-mary"));
    expect(res.headers.get("location")).toMatch(
      /\/login\?error=network_held&minutes=10&next=%2Fprayers%2Fhail-mary$/,
    );
  });

  it("still says the account is held when it is the account", async () => {
    signInGateMock.mockResolvedValue(LOCKED);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com"));
    expect(res.headers.get("location")).toMatch(/\/login\?error=account_locked$/);
  });

  it("counts a wrong password against the connection it came from, keeping its place", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(null);
    const { POST } = await import("@/app/api/auth/login/route");
    await POST(webLogin("victim@example.com"));
    expect(recordSignInFailureMock).toHaveBeenCalledWith("victim@example.com", "203.0.113.50");
    expect(releaseSignInSlotMock).not.toHaveBeenCalled();
  });

  it("gives the connection's place back for a right password", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(MEMBER);
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(webLogin("victim@example.com"));
    expect(res.headers.get("location")).toMatch(/\/profile$/);
    expect(releaseSignInSlotMock).toHaveBeenCalledWith("203.0.113.50");
    expect(recordSignInFailureMock).not.toHaveBeenCalled();
  });

  it("gives the connection's place back when the check itself fails", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockRejectedValue(new Error("database unreachable"));
    const { POST } = await import("@/app/api/auth/login/route");
    await POST(webLogin("victim@example.com"));
    expect(releaseSignInSlotMock).toHaveBeenCalledWith("203.0.113.50");
    expect(recordSignInFailureMock).not.toHaveBeenCalled();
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
  it("answers a held connection with 429 network_held and Retry-After", async () => {
    signInGateMock.mockResolvedValue(HELD);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(429);
    const body = (await res.json()) as {
      error: { code: string; reason?: string; retryAfter?: number };
    };
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.reason).toBe("network_held");
    expect(body.error.retryAfter).toBe(600);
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
    expect(res.headers.get("retry-after")).toBe("300");
  });

  it("counts a wrong password against the connection it came from, keeping its place", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(null);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(401);
    expect(recordSignInFailureMock).toHaveBeenCalledWith("victim@example.com", "203.0.113.50");
    expect(releaseSignInSlotMock).not.toHaveBeenCalled();
  });

  it("gives the connection's place back for a right password", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockResolvedValue(MEMBER);
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(200);
    expect(releaseSignInSlotMock).toHaveBeenCalledWith("203.0.113.50");
  });

  it("gives the connection's place back when the check itself fails", async () => {
    signInGateMock.mockResolvedValue({ open: true });
    authenticateMock.mockRejectedValue(new Error("database unreachable"));
    const { POST } = await import("@/app/api/v1/auth/login/route");
    const res = await POST(appLogin("victim@example.com"));
    expect(res.status).toBe(500);
    expect(releaseSignInSlotMock).toHaveBeenCalledWith("203.0.113.50");
  });
});
