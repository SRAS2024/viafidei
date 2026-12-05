/**
 * The apps' email verification (docs/api-v1.md §7.6): the six-digit code typed in the app
 * (POST /auth/verify-email, signed in), a new email (POST /auth/resend-verification, signed
 * in), and the "Verify email" link the app was opened with (POST /auth/verify-email-link,
 * no sign-in needed). One error body: 400 invalid_request with `reason`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authenticateAccessToken = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return {
    ...actual,
    authenticateAccessToken: (...a: unknown[]) => authenticateAccessToken(...a),
  };
});

const submitEmailCode = vi.fn();
const resendVerificationEmail = vi.fn();
const openVerificationLink = vi.fn();
vi.mock("@/lib/auth/email-verification", () => ({
  submitEmailCode: (...a: unknown[]) => submitEmailCode(...a),
  resendVerificationEmail: (...a: unknown[]) => resendVerificationEmail(...a),
  openVerificationLink: (...a: unknown[]) => openVerificationLink(...a),
}));

const findUnique = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: (...a: unknown[]) => findUnique(...a) } },
}));

import { NextRequest } from "next/server";

import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { POST as resendPost } from "@/app/api/v1/auth/resend-verification/route";
import { POST as linkPost } from "@/app/api/v1/auth/verify-email-link/route";

const MEMBER = {
  id: "u1",
  email: "emma@example.com",
  emailVerifiedAt: null as Date | null,
  firstName: "Emma",
  lastName: "Dawson",
  language: "en",
  createdAt: new Date("2026-12-04T12:00:00Z"),
};
const SESSION = { id: "s1", userId: "u1", platform: "ios" };
const TOKEN = "t".repeat(43);

function call(path: string, body?: unknown, bearer?: string) {
  const headers: Record<string, string> = {
    // Railway's edge appends the address it saw; limits read it from the right.
    "x-forwarded-for": "198.51.100.9, 203.0.113.7",
    "x-client": "viafidei-ios/1",
  };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  return new NextRequest(
    new Request(`https://etviafidei.com${path}`, {
      method: "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authenticateAccessToken.mockImplementation(async (token: string) =>
    token === "vfa_good" ? { user: MEMBER, session: SESSION } : null,
  );
  findUnique.mockResolvedValue({ ...MEMBER, emailVerifiedAt: new Date("2026-12-05T04:00:00Z") });
});

describe("POST /api/v1/auth/verify-email (the code)", () => {
  it("needs a signed-in member", async () => {
    const res = await verifyPost(call("/api/v1/auth/verify-email", { code: "123456" }));
    expect(res.status).toBe(401);
    expect((await res.json()).error.reason).toBe("missing_token");
    expect(submitEmailCode).not.toHaveBeenCalled();
  });

  it("answers 200 with the member's standing, emailVerified true", async () => {
    submitEmailCode.mockResolvedValue({ ok: true, alreadyVerified: false });
    const res = await verifyPost(
      call("/api/v1/auth/verify-email", { code: "123 456" }, "vfa_good"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.user).toMatchObject({ id: "u1", email: "emma@example.com", emailVerified: true });
    expect(submitEmailCode).toHaveBeenCalledWith("u1", "123 456", "203.0.113.7");
  });

  it("answers 200 for an address verified already", async () => {
    submitEmailCode.mockResolvedValue({ ok: true, alreadyVerified: true });
    const res = await verifyPost(call("/api/v1/auth/verify-email", { code: "000000" }, "vfa_good"));
    expect(res.status).toBe(200);
    expect((await res.json()).user.emailVerified).toBe(true);
  });

  it("refuses a wrong code as invalid_code with the tries left", async () => {
    submitEmailCode.mockResolvedValue({ ok: false, reason: "invalid_code", triesLeft: 2 });
    const res = await verifyPost(call("/api/v1/auth/verify-email", { code: "000000" }, "vfa_good"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({
      code: "invalid_request",
      reason: "invalid_code",
      triesLeft: 2,
    });
  });

  it.each(["expired", "too_many_tries"] as const)("refuses as %s", async (reason) => {
    submitEmailCode.mockResolvedValue({ ok: false, reason });
    const res = await verifyPost(call("/api/v1/auth/verify-email", { code: "000000" }, "vfa_good"));
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error).toMatchObject({ code: "invalid_request", reason });
    expect(error.triesLeft).toBeUndefined();
  });

  it("answers 429 with Retry-After when the account or connection is limited", async () => {
    submitEmailCode.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 240,
    });
    const res = await verifyPost(call("/api/v1/auth/verify-email", { code: "000000" }, "vfa_good"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("240");
    expect((await res.json()).error).toMatchObject({ code: "rate_limited", retryAfter: 240 });
  });

  it("refuses a body that is not { code } before anything is counted", async () => {
    for (const bad of [{}, { code: 123456 }, { code: "123456", extra: 1 }]) {
      const res = await verifyPost(call("/api/v1/auth/verify-email", bad, "vfa_good"));
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("invalid_request");
    }
    expect(submitEmailCode).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/resend-verification", () => {
  it("needs a signed-in member", async () => {
    const res = await resendPost(call("/api/v1/auth/resend-verification"));
    expect(res.status).toBe(401);
  });

  it("answers 202 with the address the email went to", async () => {
    resendVerificationEmail.mockResolvedValue({ ok: true, email: "emma@example.com" });
    const res = await resendPost(call("/api/v1/auth/resend-verification", undefined, "vfa_good"));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ sent: true, email: "emma@example.com" });
    expect(resendVerificationEmail).toHaveBeenCalledWith("u1", {
      ip: "203.0.113.7",
      requestId: undefined,
    });
  });

  it("answers 409 already_verified, 429 with Retry-After, and 503 email_not_sent", async () => {
    resendVerificationEmail.mockResolvedValue({ ok: false, reason: "already_verified" });
    let res = await resendPost(call("/api/v1/auth/resend-verification", undefined, "vfa_good"));
    expect(res.status).toBe(409);
    expect((await res.json()).error.reason).toBe("already_verified");

    resendVerificationEmail.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 1800,
    });
    res = await resendPost(call("/api/v1/auth/resend-verification", undefined, "vfa_good"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("1800");

    for (const reason of ["token_failed", "delivery_failed", "not_configured"]) {
      resendVerificationEmail.mockResolvedValue({ ok: false, reason });
      res = await resendPost(call("/api/v1/auth/resend-verification", undefined, "vfa_good"));
      expect(res.status).toBe(503);
      expect((await res.json()).error).toMatchObject({
        code: "unavailable",
        reason: "email_not_sent",
      });
    }
  });
});

describe("POST /api/v1/auth/verify-email-link (the link the app was opened with)", () => {
  it("verifies with no sign-in at all", async () => {
    openVerificationLink.mockResolvedValue({ ok: true, userId: "u1", alreadyVerified: false });
    const res = await linkPost(call("/api/v1/auth/verify-email-link", { token: TOKEN }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ verified: true });
    expect(openVerificationLink).toHaveBeenCalledWith(TOKEN, "203.0.113.7");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("adds the member's standing when the app is signed in as the same member", async () => {
    openVerificationLink.mockResolvedValue({ ok: true, userId: "u1", alreadyVerified: false });
    const res = await linkPost(
      call("/api/v1/auth/verify-email-link", { token: TOKEN }, "vfa_good"),
    );
    const body = await res.json();
    expect(body.verified).toBe(true);
    expect(body.user).toMatchObject({ id: "u1", emailVerified: true });
  });

  it("never shows another member's account to an app signed in as someone else", async () => {
    openVerificationLink.mockResolvedValue({ ok: true, userId: "u2", alreadyVerified: false });
    const res = await linkPost(
      call("/api/v1/auth/verify-email-link", { token: TOKEN }, "vfa_good"),
    );
    expect(await res.json()).toEqual({ verified: true });
  });

  it.each([
    ["not_found", "invalid_link"],
    ["expired", "expired"],
    ["used", "used"],
  ])("refuses %s as reason %s", async (outcome, reason) => {
    openVerificationLink.mockResolvedValue({ ok: false, reason: outcome });
    const res = await linkPost(call("/api/v1/auth/verify-email-link", { token: TOKEN }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ code: "invalid_request", reason });
  });

  it("answers 429 with Retry-After", async () => {
    openVerificationLink.mockResolvedValue({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 90,
    });
    const res = await linkPost(call("/api/v1/auth/verify-email-link", { token: TOKEN }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("90");
  });

  it("refuses a token of the wrong shape before looking it up", async () => {
    for (const bad of [{}, { token: "short" }, { token: "x".repeat(300) }]) {
      const res = await linkPost(call("/api/v1/auth/verify-email-link", bad));
      expect(res.status).toBe(400);
    }
    expect(openVerificationLink).not.toHaveBeenCalled();
  });
});
