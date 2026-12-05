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
  it("takes from the connection for every request, and the account's only for a real try", async () => {
    let hook: (() => Promise<{ ok: boolean }>) | undefined;
    verifyEmailCode.mockImplementation(async (_u, _c, _now, beforeTry) => {
      hook = beforeTry;
      return { ok: false, reason: "expired" };
    });
    expect(await submitEmailCode("u1", "042917", IP)).toEqual({ ok: false, reason: "expired" });
    // An answer that compared nothing (here: no live code) took only the connection's.
    expect(taken()).toEqual([[`email-code-net:${IP}`, RATE_POLICIES.emailCodeNetwork]]);
    expect(verifyEmailCode).toHaveBeenCalledWith(
      "u1",
      "042917",
      expect.any(Date),
      expect.any(Function),
    );
    // The hook verifyEmailCode calls just before a real try takes the account's quarter-hour
    // and day.
    rateLimit.mockClear();
    expect(await hook!()).toEqual({ ok: true });
    expect(taken()).toEqual([
      ["email-code:u1", RATE_POLICIES.emailCodeAccount],
      ["email-code-day:u1", RATE_POLICIES.emailCodeAccountDaily],
    ]);
  });

  it("refuses with the longer wait when the account's limits are full", async () => {
    let hook: (() => Promise<{ ok: boolean; retryAfterSeconds?: number }>) | undefined;
    verifyEmailCode.mockImplementation(async (_u, _c, _now, beforeTry) => {
      hook = beforeTry;
      return { ok: true, alreadyVerified: false };
    });
    await submitEmailCode("u1", "042917", IP);
    rateLimit
      .mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 30_000 })
      .mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 600_000 });
    const refused = await hook!();
    expect(refused.ok).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(590);
  });

  it("refuses at once when the connection is full, without looking at the code", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 120_000 });
    const outcome = await submitEmailCode("u1", "042917", IP);
    expect(outcome).toMatchObject({ ok: false, reason: "rate_limited" });
    expect(verifyEmailCode).not.toHaveBeenCalled();
  });

  it("counts an IPv6 connection by its /64, as sign-in does", async () => {
    verifyEmailCode.mockResolvedValue({ ok: false, reason: "expired" });
    await submitEmailCode("u1", "042917", "2001:db8:1:2:aaaa:bbbb:cccc:dddd");
    await submitEmailCode("u1", "042917", "2001:db8:1:2:1111:2222:3333:4444");
    expect(taken().map(([key]) => key)).toEqual([
      "email-code-net:2001:db8:1:2::/64",
      "email-code-net:2001:db8:1:2::/64",
    ]);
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

  it("keeps the limits as reviewed: ten a quarter-hour and twenty a day per account", () => {
    expect(RATE_POLICIES.emailCodeAccount).toEqual({ windowMs: 15 * 60_000, max: 10 });
    expect(RATE_POLICIES.emailCodeAccountDaily).toEqual({ windowMs: 24 * 60 * 60_000, max: 20 });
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
    rateLimit.mockClear();
    await openVerificationLink(token, "2001:db8:5:6::9");
    expect(taken()[0]![0]).toBe("verify-link:2001:db8:5:6::/64");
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
      ["verify-email-issue-day:u1", RATE_POLICIES.emailVerificationDaily],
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

  it("refuses past five an hour, or ten a day, for the account", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 1_800_000 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });
    rateLimit.mockResolvedValueOnce({ ok: true, remaining: 1, resetAt: Date.now() + 60_000 });
    rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 80_000_000 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
    expect(RATE_POLICIES.emailVerification).toEqual({ windowMs: 60 * 60_000, max: 5 });
    expect(RATE_POLICIES.emailVerificationDaily).toEqual({ windowMs: 24 * 60 * 60_000, max: 10 });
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
