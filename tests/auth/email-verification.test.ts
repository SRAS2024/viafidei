/**
 * Verifying the address, as the website and the apps share it
 * (src/lib/auth/email-verification.ts): which limits each entrance takes, and what a new
 * email carries.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = vi.fn();
const releaseRateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    rateLimit: (...a: unknown[]) => rateLimit(...a),
    releaseRateLimit: (...a: unknown[]) => releaseRateLimit(...a),
  };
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

import { verificationMailbox } from "@/lib/auth/app-registration";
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
  releaseRateLimit.mockResolvedValue(undefined);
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

  // Three hundred people may sign up behind one address in a day, all of them in one hour
  // (design D11 of 1.4); at thirty links an hour most of them were told to wait when they
  // opened theirs.
  it("has room for everybody who can sign up there in one day, twice over", () => {
    const { appRegisterDaily, emailVerificationLink, emailCodeNetwork } = RATE_POLICIES;
    expect(emailVerificationLink).toEqual({ windowMs: 60 * 60_000, max: 600 });
    expect(emailVerificationLink.max).toBeGreaterThanOrEqual(2 * appRegisterDaily.max);
    // The other way to verify, the code: each may mistype it once and enter it again within
    // the same quarter-hour. At sixty, a hall where each did so had room for thirty.
    expect(emailCodeNetwork).toEqual({ windowMs: 15 * 60_000, max: 600 });
    expect(emailCodeNetwork.max).toBeGreaterThanOrEqual(2 * appRegisterDaily.max);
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
  const ACCOUNT_HOUR = "verify-email-issue:u1";
  const ACCOUNT_DAY = "verify-email-issue-day:u1";
  const MAILBOX = verificationMailbox(MEMBER.email).key;
  const CONNECTION = `verify-email-issue-net:${IP}`;
  const SERVICE = "verify-email-issue-site-day";

  /** The limiter's counts, as the database keeps them: a refused try is counted too. */
  function countsFrom(initial: Record<string, number> = {}, endsIn: Record<string, number> = {}) {
    const counts = new Map(Object.entries(initial));
    rateLimit.mockImplementation(async (key: string, policy: { max: number }) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      const resetAt = Date.now() + (endsIn[key] ?? 60_000);
      return { ok: count <= policy.max, remaining: Math.max(0, policy.max - count), resetAt };
    });
    releaseRateLimit.mockImplementation(async (key: string) => {
      counts.set(key, Math.max(0, (counts.get(key) ?? 0) - 1));
    });
    return (key: string) => counts.get(key) ?? 0;
  }

  function emailGoesOut() {
    issueEmailVerificationToken.mockResolvedValue({
      token: "raw",
      code: "042917",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    sendEmailVerificationEmail.mockResolvedValue({ ok: true, delivery: "sent" });
  }

  /** The warnings and errors written with this message. */
  function logged(msg: string): Array<Record<string, unknown>> {
    return vi
      .mocked(console.error)
      .mock.calls.map((call) => String(call[0]))
      .filter((text) => text.includes(`"msg":"${msg}"`))
      .map((text) => JSON.parse(text) as Record<string, unknown>);
  }

  it("sends a new link and its code in the member's language, from the account's, the mailbox's, the connection's and the service's allowance", async () => {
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
      [MAILBOX, RATE_POLICIES.emailVerificationMailboxDaily],
      [`verify-email-issue-net:${IP}`, RATE_POLICIES.emailVerificationNetwork],
      ["verify-email-issue-site-day", RATE_POLICIES.emailVerificationSiteDaily],
    ]);
    expect(releaseRateLimit).not.toHaveBeenCalled();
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

  // Design D11 of 1.4: a parish hall's members may each have to ask for their first email.
  it("has room for sixty an hour from one connection, and five hundred a day for the service", () => {
    expect(RATE_POLICIES.emailVerificationNetwork).toEqual({ windowMs: 60 * 60_000, max: 60 });
    expect(RATE_POLICIES.emailVerificationSiteDaily).toEqual({
      windowMs: 24 * 60 * 60_000,
      max: 500,
    });
  });

  it("gives a member whose sign-up email was held back their email with one press", async () => {
    emailGoesOut();
    // The apps' automatic emails are used up for everyone; Resend has an allowance of its own.
    const count = countsFrom({ "app-welcome-site-day": 300, [`app-welcome-day:${IP}`]: 60 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: true,
      email: "emma@example.com",
    });
    expect(sendEmailVerificationEmail).toHaveBeenCalledTimes(1);
    expect(count(SERVICE)).toBe(1);
  });

  it("takes nothing from others when a press is refused, however often it is made", async () => {
    emailGoesOut();
    const count = countsFrom({
      [ACCOUNT_HOUR]: 5,
      [ACCOUNT_DAY]: 5,
      [CONNECTION]: 7,
      [SERVICE]: 9,
    });
    for (let press = 0; press < 40; press += 1) {
      expect(await resendVerificationEmail("u1", { ip: IP })).toMatchObject({
        ok: false,
        reason: "rate_limited",
      });
    }
    expect([ACCOUNT_HOUR, ACCOUNT_DAY, CONNECTION, SERVICE].map((key) => count(key))).toEqual([
      5, 5, 7, 9,
    ]);
    expect(rateLimit.mock.calls.map((call) => call[0])).not.toContain(SERVICE);
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
    expect(logged("auth.email_verification.rate_limited")[0]).toMatchObject({
      level: "warn",
      userId: "u1",
      scope: "account",
    });
  });

  it("keeps the member's own presses when the connection or the service is full, and says for how long", async () => {
    emailGoesOut();
    let count = countsFrom({ [CONNECTION]: 60 }, { [CONNECTION]: 1_800_000 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 1800,
    });
    expect([ACCOUNT_HOUR, ACCOUNT_DAY, CONNECTION, SERVICE].map((key) => count(key))).toEqual([
      0, 0, 60, 0,
    ]);
    expect(logged("auth.email_verification.rate_limited").at(-1)).toMatchObject({
      level: "warn",
      scope: "connection",
    });

    count = countsFrom({ [SERVICE]: 500 }, { [SERVICE]: 36_000_000 });
    expect(await resendVerificationEmail("u1", { ip: IP })).toEqual({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 36_000,
    });
    expect([ACCOUNT_HOUR, ACCOUNT_DAY, CONNECTION, SERVICE].map((key) => count(key))).toEqual([
      0, 0, 0, 500,
    ]);
    expect(logged("auth.email_verification.rate_limited").at(-1)).toMatchObject({
      level: "error",
      scope: "service",
    });
    // The next day the same member, who used up nothing by asking, has the email.
    countsFrom();
    expect((await resendVerificationEmail("u1", { ip: IP })).ok).toBe(true);
  });

  // Deleting an account and making it again starts the account's own counts afresh; without a
  // count of the mailbox one connection could send one stranger sixty emails a day, and many
  // connections hundreds.
  it("stops at a mailbox's day, whichever of its accounts asks, and takes nothing from the rest", async () => {
    emailGoesOut();
    const count = countsFrom({ [MAILBOX]: 30 }, { [MAILBOX]: 7_200_000 });
    findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      ...MEMBER,
      id: where.id,
      email: where.id === "u3" ? "lucia@example.com" : `Emma+${where.id}@example.com`,
    }));
    for (const id of ["u1", "u2"]) {
      expect(await resendVerificationEmail(id, { ip: IP })).toEqual({
        ok: false,
        reason: "rate_limited",
        retryAfterSeconds: 7200,
      });
      expect(count(`verify-email-issue:${id}`)).toBe(0);
    }
    expect([CONNECTION, SERVICE].map((key) => count(key))).toEqual([0, 0]);
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
    expect(logged("auth.email_verification.rate_limited").at(-1)).toMatchObject({
      level: "warn",
      scope: "mailbox",
    });
    // Somebody else's is another mailbox.
    expect((await resendVerificationEmail("u3", { ip: IP })).ok).toBe(true);
  });

  it("sends one of two that cross at the service's last place of the day", async () => {
    emailGoesOut();
    const count = countsFrom({ [SERVICE]: 499 });
    findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      ...MEMBER,
      id: where.id,
    }));
    const crossing = await Promise.all([
      resendVerificationEmail("u1", { ip: IP }),
      resendVerificationEmail("u2", { ip: "198.51.100.9" }),
    ]);
    expect(crossing.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(sendEmailVerificationEmail).toHaveBeenCalledTimes(1);
    expect(count(SERVICE)).toBe(500);
  });

  it("leaves the service's place to somebody else when the email does not go out", async () => {
    const count = countsFrom({ [SERVICE]: 20 });
    issueEmailVerificationToken.mockRejectedValueOnce(new Error("no table"));
    await resendVerificationEmail("u1", { ip: IP });
    emailGoesOut();
    sendEmailVerificationEmail.mockResolvedValueOnce({ ok: false, reason: "delivery_failed" });
    await resendVerificationEmail("u1", { ip: IP });
    sendEmailVerificationEmail.mockRejectedValueOnce(new Error("socket closed"));
    await expect(resendVerificationEmail("u1", { ip: IP })).rejects.toThrow("socket closed");
    expect(count(SERVICE)).toBe(20);
    // The account and the connection keep theirs, so a failing send has an end too.
    expect(count(ACCOUNT_HOUR)).toBe(3);
    expect(count(CONNECTION)).toBe(3);
  });
});
