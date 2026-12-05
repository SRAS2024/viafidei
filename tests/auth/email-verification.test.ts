/**
 * Verifying the address, as the website and the apps share it
 * (src/lib/auth/email-verification.ts): which limits each entrance takes, and what a new
 * email carries.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});

const verifyEmailCode = vi.fn();
const consumeEmailVerificationToken = vi.fn();
const issueEmailVerificationToken = vi.fn();
vi.mock("@/lib/auth", () => ({
  verifyEmailCode: (...a: unknown[]) => verifyEmailCode(...a),
  consumeEmailVerificationToken: (...a: unknown[]) => consumeEmailVerificationToken(...a),
  issueEmailVerificationToken: (...a: unknown[]) => issueEmailVerificationToken(...a),
}));

const sendEmailVerificationEmail = vi.fn();
vi.mock("@/lib/email", () => ({
  sendEmailVerificationEmail: (...a: unknown[]) => sendEmailVerificationEmail(...a),
}));

const findUnique = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: (...a: unknown[]) => findUnique(...a) } },
}));

import {
  openVerificationLink,
  resendVerificationEmail,
  submitEmailCode,
} from "@/lib/auth/email-verification";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const IP = "203.0.113.7";
const MEMBER = {
  id: "u1",
  email: "emma@example.com",
  firstName: "Emma",
  lastName: "Dawson",
  language: "es",
  emailVerifiedAt: null,
};

/** Each rate-limit call as [key, policy]. */
const taken = () => rateLimit.mock.calls.map((call) => [call[0], call[1]]);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  rateLimit.mockResolvedValue({ ok: true, remaining: 3, resetAt: Date.now() + 60_000 });
  findUnique.mockResolvedValue(MEMBER);
});

describe("submitEmailCode", () => {
  it("takes one try from the account's and the connection's limits, then checks the code", async () => {
    verifyEmailCode.mockResolvedValue({ ok: true, alreadyVerified: false });
    expect(await submitEmailCode("u1", "042917", IP)).toEqual({ ok: true, alreadyVerified: false });
    expect(taken()).toEqual([
      ["email-code:u1", RATE_POLICIES.emailCodeAccount],
      [`email-code-net:${IP}`, RATE_POLICIES.emailCodeNetwork],
    ]);
    expect(verifyEmailCode).toHaveBeenCalledWith("u1", "042917");
  });

  it("refuses with the longer wait when either limit is full, without looking at the code", async () => {
    const soon = Date.now() + 30_000;
    const later = Date.now() + 600_000;
    rateLimit
      .mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: soon })
      .mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: later });
    const outcome = await submitEmailCode("u1", "042917", IP);
    expect(outcome).toMatchObject({ ok: false, reason: "rate_limited" });
    expect((outcome as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(590);
    expect(verifyEmailCode).not.toHaveBeenCalled();
  });

  it("never writes the code to the logs", async () => {
    const lines: string[] = [];
    for (const method of ["info", "warn", "error"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        lines.push(args.map(String).join(" "));
      });
    }
    verifyEmailCode.mockResolvedValue({ ok: false, reason: "too_many_tries" });
    await submitEmailCode("u1", "042917", IP);
    verifyEmailCode.mockResolvedValue({ ok: true, alreadyVerified: false });
    await submitEmailCode("u1", "042917", IP);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain("042917");
  });

  it("keeps the limits as briefed: ten tries a quarter-hour per account", () => {
    expect(RATE_POLICIES.emailCodeAccount).toEqual({ windowMs: 15 * 60_000, max: 10 });
    expect(RATE_POLICIES.emailCodeNetwork.windowMs).toBe(15 * 60_000);
    expect(RATE_POLICIES.emailCodeNetwork.max).toBeGreaterThan(RATE_POLICIES.emailCodeAccount.max);
  });
});

describe("openVerificationLink", () => {
  it("is limited per connection and needs no account", async () => {
    consumeEmailVerificationToken.mockResolvedValue({
      ok: true,
      userId: "u1",
      alreadyVerified: false,
    });
    const token = "t".repeat(43);
    expect(await openVerificationLink(token, IP)).toEqual({
      ok: true,
      userId: "u1",
      alreadyVerified: false,
    });
    expect(taken()).toEqual([[`verify-link:${IP}`, RATE_POLICIES.emailVerificationLink]]);
    expect(consumeEmailVerificationToken).toHaveBeenCalledWith(token);
  });

  it("refuses when the connection's limit is full", async () => {
    rateLimit.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    expect(await openVerificationLink("t".repeat(43), IP)).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });
    expect(consumeEmailVerificationToken).not.toHaveBeenCalled();
  });
});

describe("resendVerificationEmail", () => {
  it("sends a new link and its code in the member's language, from the account's and the connection's allowance", async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    issueEmailVerificationToken.mockResolvedValue({ token: "raw", code: "042917", expiresAt });
    sendEmailVerificationEmail.mockResolvedValue({ ok: true, delivery: "sent" });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: true,
      email: "emma@example.com",
    });
    expect(taken()).toEqual([
      ["verify-email-issue:u1", RATE_POLICIES.emailVerification],
      [`verify-email-issue-net:${IP}`, RATE_POLICIES.emailVerificationNetwork],
    ]);
    expect(sendEmailVerificationEmail).toHaveBeenCalledWith({
      user: MEMBER,
      token: "raw",
      code: "042917",
      expiresAt,
    });
  });

  it("sends nothing to an address already verified, and counts nothing", async () => {
    findUnique.mockResolvedValue({ ...MEMBER, emailVerifiedAt: new Date() });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "already_verified",
    });
    expect(rateLimit).not.toHaveBeenCalled();
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
  });

  it("refuses past five an hour for the account", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 1_800_000 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
    expect(RATE_POLICIES.emailVerification).toEqual({ windowMs: 60 * 60_000, max: 5 });
  });

  it("names why no email went out", async () => {
    issueEmailVerificationToken.mockRejectedValue(new Error("db down"));
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "token_failed",
    });
    issueEmailVerificationToken.mockResolvedValue({
      token: "raw",
      code: "042917",
      expiresAt: new Date(),
    });
    sendEmailVerificationEmail.mockResolvedValue({ ok: false, reason: "delivery_failed" });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "delivery_failed",
    });
    sendEmailVerificationEmail.mockResolvedValue({
      ok: true,
      delivery: "skipped",
      reason: "not_configured",
    });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "not_configured",
    });
  });
});
