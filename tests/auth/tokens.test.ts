import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));
// The schema self-heal calls ensureAccountEmailTables(); stub it so the
// retry path is deterministic without running real DDL against the mock.
vi.mock("@/lib/startup/ensure-email-tables", () => ({
  ensureAccountEmailTables: vi.fn().mockResolvedValue(undefined),
}));

import {
  consumeEmailVerificationToken,
  liveVerificationKind,
  verifyEmailCode,
  consumePasswordResetToken,
  hasWorkingPasswordResetLink,
  hashRawToken,
  issueEmailVerificationToken,
  issuePasswordResetToken,
  pruneExpiredTokens,
  RESET_LINK_MIN_LIFE_MS,
  verifyCurrentPassword,
  withdrawPasswordResetToken,
} from "@/lib/auth/tokens";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { EMAIL_CODE_MAX_TRIES, emailCodeHash } from "@/lib/auth/email-code";

import crypto from "node:crypto";

function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

beforeEach(() => {
  resetPrismaMock();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("hashRawToken", () => {
  it("returns the SHA-256 hex of the token and never the raw value", () => {
    expect(hashRawToken("a-raw-token")).toBe(sha256Hex("a-raw-token"));
    expect(hashRawToken("a-raw-token")).not.toBe("a-raw-token");
  });
});

describe("table self-heal (withTableSelfHeal)", () => {
  it("creates the missing schema and retries the write exactly once on 'relation does not exist'", async () => {
    prismaMock.passwordResetToken.create
      .mockRejectedValueOnce(new Error('relation "PasswordResetToken" does not exist'))
      .mockResolvedValueOnce({});
    const issued = await issuePasswordResetToken("u1");
    expect(issued.token).toBeTruthy();
    // First attempt threw, the catch self-healed, the second attempt succeeded.
    expect(prismaMock.passwordResetToken.create).toHaveBeenCalledTimes(2);
  });

  it("re-throws a non-schema error without retrying (no infinite loop)", async () => {
    prismaMock.passwordResetToken.create.mockRejectedValue(
      new Error("permission denied for table"),
    );
    await expect(issuePasswordResetToken("u1")).rejects.toThrow("permission denied");
    expect(prismaMock.passwordResetToken.create).toHaveBeenCalledTimes(1);
  });
});

describe("issuePasswordResetToken", () => {
  it("creates a hashed token row and returns the raw token + expiry ~15min ahead", async () => {
    prismaMock.passwordResetToken.create.mockResolvedValue({});
    const before = Date.now();
    const issued = await issuePasswordResetToken("u1");
    const after = Date.now();

    expect(issued.token).toMatch(/^[A-Za-z0-9_-]+$/);
    // 15-minute TTL: short enough that an intercepted email loses
    // attack value quickly, long enough for the user to find the email
    // and click the link.
    expect(issued.expiresAt.getTime() - before).toBeGreaterThanOrEqual(15 * 60 * 1000 - 5);
    expect(issued.expiresAt.getTime() - after).toBeLessThanOrEqual(15 * 60 * 1000);

    const writeArgs = prismaMock.passwordResetToken.create.mock.calls[0][0] as {
      data: { userId: string; tokenHash: string };
    };
    expect(writeArgs.data.userId).toBe("u1");
    // The stored hash must match sha256(token) and never the raw token.
    expect(writeArgs.data.tokenHash).toBe(sha256Hex(issued.token));
    expect(writeArgs.data.tokenHash).not.toBe(issued.token);
  });
});

// A reset request is held only while a link that still works is already in the member's
// inbox (src/lib/auth/password-reset-request.ts).
describe("hasWorkingPasswordResetLink", () => {
  it("looks for an unused link with at least five minutes left", async () => {
    prismaMock.passwordResetToken.findFirst.mockResolvedValue({ id: "t1" });
    const now = new Date("2026-12-05T12:00:00Z");
    expect(await hasWorkingPasswordResetLink("u1", now)).toBe(true);
    expect(RESET_LINK_MIN_LIFE_MS).toBe(5 * 60_000);
    expect(prismaMock.passwordResetToken.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "u1",
        usedAt: null,
        expiresAt: { gt: new Date("2026-12-05T12:05:00Z") },
      },
      select: { id: true },
    });
  });

  it("answers no when there is none", async () => {
    prismaMock.passwordResetToken.findFirst.mockResolvedValue(null);
    expect(await hasWorkingPasswordResetLink("u1")).toBe(false);
  });

  it("answers no when the database cannot say, so nobody is held on a guess", async () => {
    prismaMock.passwordResetToken.findFirst.mockRejectedValue(new Error("db down"));
    expect(await hasWorkingPasswordResetLink("u1")).toBe(false);
  });
});

describe("withdrawPasswordResetToken", () => {
  it("deletes the link by its hash, never by the raw value", async () => {
    prismaMock.passwordResetToken.deleteMany.mockResolvedValue({ count: 1 });
    await withdrawPasswordResetToken("raw-link-token");
    expect(prismaMock.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: sha256Hex("raw-link-token") },
    });
  });

  it("never throws", async () => {
    prismaMock.passwordResetToken.deleteMany.mockRejectedValue(new Error("db down"));
    await expect(withdrawPasswordResetToken("raw-link-token")).resolves.toBeUndefined();
  });
});

describe("consumePasswordResetToken", () => {
  it("returns not_found when the token doesn't exist", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue(null);
    const result = await consumePasswordResetToken("anything", "new-password-123");
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("returns expired when the token is past expiry", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() - 1000),
      usedAt: null,
    });
    const result = await consumePasswordResetToken("anything", "new-password-123");
    expect(result).toEqual({ ok: false, reason: "expired" });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("returns used when the token has already been consumed", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: new Date(),
    });
    const result = await consumePasswordResetToken("anything", "new-password-123");
    expect(result).toEqual({ ok: false, reason: "used" });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("rotates the password, marks the token used, and clears all sessions", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    prismaMock.user.update.mockResolvedValue({});
    prismaMock.passwordResetToken.update.mockResolvedValue({});
    prismaMock.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 2 });

    const result = await consumePasswordResetToken("anything", "rotated-password-1234");
    expect(result).toEqual({ ok: true, userId: "u1" });

    // The new password is hashed (not stored as plaintext) and verifies.
    const userUpdateArgs = prismaMock.user.update.mock.calls[0][0] as {
      data: { passwordHash: string };
    };
    expect(userUpdateArgs.data.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(userUpdateArgs.data.passwordHash, "rotated-password-1234")).toBe(
      true,
    );

    // Token is marked used (with usedAt date) so it cannot be reused.
    const tokenUpdateArgs = prismaMock.passwordResetToken.update.mock.calls[0][0] as {
      data: { usedAt: Date };
    };
    expect(tokenUpdateArgs.data.usedAt).toBeInstanceOf(Date);

    // Any other outstanding tokens for this user are also invalidated.
    expect(prismaMock.passwordResetToken.updateMany).toHaveBeenCalledTimes(1);
    const updateManyArgs = prismaMock.passwordResetToken.updateMany.mock.calls[0][0] as {
      where: { userId: string; usedAt: null; id: { not: string } };
      data: { usedAt: Date };
    };
    expect(updateManyArgs.where.userId).toBe("u1");
    expect(updateManyArgs.where.usedAt).toBe(null);
    expect(updateManyArgs.data.usedAt).toBeInstanceOf(Date);

    // All existing sessions are torn down so old cookies cannot keep working.
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });

    // All four writes happen inside a single transaction.
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it("gives the account a new credential version, which is what ends cookie sign-ins", async () => {
    prismaMock.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    prismaMock.user.update.mockResolvedValue({});
    prismaMock.passwordResetToken.update.mockResolvedValue({});
    prismaMock.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 0 });

    await consumePasswordResetToken("first", "rotated-password-1234");
    await consumePasswordResetToken("second", "rotated-password-5678");

    const versions = prismaMock.user.update.mock.calls.map(
      (call) => (call[0] as { data: { credentialVersion: string } }).data.credentialVersion,
    );
    // A plain value and not `{ increment: 1 }`: NULL + 1 is NULL in SQL, so an account
    // that has never been reset would never get a version at all.
    expect(typeof versions[0]).toBe("string");
    expect(versions[0]!.length).toBeGreaterThanOrEqual(32);
    expect(versions[1]).not.toBe(versions[0]);
  });
});

describe("issueEmailVerificationToken", () => {
  it("creates a hashed token row with a 24h TTL and a keyed hash of its six-digit code", async () => {
    prismaMock.emailVerificationToken.create.mockResolvedValue({});
    const before = Date.now();
    const issued = await issueEmailVerificationToken("u1");
    expect(issued.expiresAt.getTime() - before).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 5);
    expect(issued.code).toMatch(/^[0-9]{6}$/);

    const writeArgs = prismaMock.emailVerificationToken.create.mock.calls[0][0] as {
      data: { tokenHash: string; codeHash: string; codeAttempts: number };
    };
    expect(writeArgs.data.tokenHash).toBe(sha256Hex(issued.token));
    // Only the HMAC of the code is stored, salted with the token's hash: never the code,
    // and never a plain digest that a table dump could reverse.
    expect(writeArgs.data.codeHash).toBe(emailCodeHash(writeArgs.data.tokenHash, issued.code));
    expect(writeArgs.data.codeHash).not.toContain(issued.code);
    expect(writeArgs.data.codeHash).not.toBe(sha256Hex(issued.code));
    expect(writeArgs.data.codeAttempts).toBe(0);
  });

  it("draws a new code each time", async () => {
    prismaMock.emailVerificationToken.create.mockResolvedValue({});
    const codes = new Set<string>();
    for (let i = 0; i < 20; i += 1) codes.add((await issueEmailVerificationToken("u1")).code);
    expect(codes.size).toBeGreaterThan(15);
  });
});

describe("consumeEmailVerificationToken (the link)", () => {
  it("returns not_found when the token doesn't exist", async () => {
    prismaMock.emailVerificationToken.findUnique.mockResolvedValue(null);
    const result = await consumeEmailVerificationToken("anything");
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });

  it("returns expired when the token is past expiry and the address is not verified", async () => {
    prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() - 1000),
      usedAt: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({ emailVerifiedAt: null });
    const result = await consumeEmailVerificationToken("anything");
    expect(result).toEqual({ ok: false, reason: "expired" });
  });

  it("returns used when the token has already been consumed and the address is not verified", async () => {
    prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: new Date(),
    });
    prismaMock.user.findUnique.mockResolvedValue({ emailVerifiedAt: null });
    const result = await consumeEmailVerificationToken("anything");
    expect(result).toEqual({ ok: false, reason: "used" });
  });

  it("says verified for a used or run-out link when the address is verified anyway", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ emailVerifiedAt: new Date() });
    for (const row of [
      { expiresAt: new Date(Date.now() + 60_000), usedAt: new Date() },
      { expiresAt: new Date(Date.now() - 1000), usedAt: null },
    ]) {
      prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
        id: "t1",
        userId: "u1",
        tokenHash: "h",
        ...row,
      });
      expect(await consumeEmailVerificationToken("anything")).toEqual({
        ok: true,
        userId: "u1",
        alreadyVerified: true,
      });
    }
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("verifies the address (keeping a first verification's time) and ends every link and code, in one transaction", async () => {
    const now = new Date("2026-12-05T12:00:00Z");
    prismaMock.emailVerificationToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      tokenHash: "h",
      expiresAt: new Date(now.getTime() + 60_000),
      usedAt: null,
    });
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.emailVerificationToken.updateMany.mockResolvedValue({ count: 2 });

    const result = await consumeEmailVerificationToken("anything", now);
    expect(result).toEqual({ ok: true, userId: "u1", alreadyVerified: false });
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    expect(prismaMock.emailVerificationToken.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", usedAt: null },
      data: { usedAt: now },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });
});

describe("verifyEmailCode (the six-digit code)", () => {
  const NOW = new Date("2026-12-05T12:00:00Z");
  const LIVE = new Date("2026-12-06T11:00:00Z");
  const CODE = "042917";

  /** A row as the database holds it: the code only as its keyed hash. */
  function row(id: string, code: string, extra: Partial<Record<string, unknown>> = {}) {
    const tokenHash = sha256Hex(`token-${id}`);
    return {
      id,
      tokenHash,
      codeHash: emailCodeHash(tokenHash, code),
      codeAttempts: 0,
      expiresAt: LIVE,
      ...extra,
    };
  }

  beforeEach(() => {
    prismaMock.user.findUnique.mockResolvedValue({ emailVerifiedAt: null });
    prismaMock.emailVerificationToken.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
  });

  it("verifies with the right code, typed as the email shows it", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([row("t1", CODE)]);
    expect(await verifyEmailCode("u1", "042 917", NOW)).toEqual({
      ok: true,
      alreadyVerified: false,
    });
    // The try is taken by a conditional update BEFORE the comparison.
    expect(prismaMock.emailVerificationToken.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: "t1", usedAt: null, codeAttempts: { lt: EMAIL_CODE_MAX_TRIES } },
      data: { codeAttempts: { increment: 1 } },
    });
    // Then the address is verified and every link and code of the account is spent.
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", emailVerifiedAt: null },
      data: { emailVerifiedAt: NOW },
    });
    expect(prismaMock.emailVerificationToken.updateMany).toHaveBeenLastCalledWith({
      where: { userId: "u1", usedAt: null },
      data: { usedAt: NOW },
    });
  });

  it("looks only at the member's own unused rows that carry a code", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([]);
    await verifyEmailCode("u1", CODE, NOW);
    expect(prismaMock.emailVerificationToken.findMany.mock.calls[0][0]).toMatchObject({
      where: { userId: "u1", usedAt: null, codeHash: { not: null } },
    });
  });

  it("accepts the code of an earlier email still within its 24 hours", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      row("t2", "111111"),
      row("t1", CODE),
    ]);
    expect(await verifyEmailCode("u1", CODE, NOW)).toEqual({ ok: true, alreadyVerified: false });
  });

  it("refuses a wrong code and says how many tries are left", async () => {
    prismaMock.emailVerificationToken.findMany
      .mockResolvedValueOnce([row("t1", CODE, { codeAttempts: 1 })])
      .mockResolvedValueOnce([{ codeAttempts: 2 }]);
    expect(await verifyEmailCode("u1", "000000", NOW)).toEqual({
      ok: false,
      reason: "invalid_code",
      triesLeft: 3,
    });
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("stops the code after five tries, whatever is typed", async () => {
    prismaMock.emailVerificationToken.findMany
      .mockResolvedValueOnce([row("t1", CODE, { codeAttempts: 4 })])
      .mockResolvedValueOnce([{ codeAttempts: 5 }]);
    expect(await verifyEmailCode("u1", "000000", NOW)).toEqual({
      ok: false,
      reason: "too_many_tries",
    });
    // Five spent: even the right code no longer works (the link in the email still does).
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      row("t1", CODE, { codeAttempts: EMAIL_CODE_MAX_TRIES }),
    ]);
    prismaMock.emailVerificationToken.updateMany.mockClear();
    expect(await verifyEmailCode("u1", CODE, NOW)).toEqual({
      ok: false,
      reason: "too_many_tries",
    });
    expect(prismaMock.emailVerificationToken.updateMany).not.toHaveBeenCalled();
  });

  it("never lets requests sent together get a sixth try: a try that cannot be taken is no try", async () => {
    // The row read shows a try left, but another request took it first.
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      row("t1", CODE, { codeAttempts: 4 }),
    ]);
    prismaMock.emailVerificationToken.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await verifyEmailCode("u1", CODE, NOW)).toEqual({
      ok: false,
      reason: "too_many_tries",
    });
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("says expired when no code is within its 24 hours", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      row("t1", CODE, { expiresAt: new Date("2026-12-05T11:59:59Z") }),
    ]);
    expect(await verifyEmailCode("u1", CODE, NOW)).toEqual({ ok: false, reason: "expired" });
    // An account with no code at all (links only, from before codes) is told the same:
    // ask for a new email.
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([]);
    expect(await verifyEmailCode("u1", CODE, NOW)).toEqual({ ok: false, reason: "expired" });
  });

  it("does not count text that is not six digits as a try", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValue([
      row("t1", CODE, { codeAttempts: 2 }),
    ]);
    for (const typed of ["", "12345", "1234567", "abcdef", 42, null]) {
      expect(await verifyEmailCode("u1", typed, NOW)).toEqual({
        ok: false,
        reason: "invalid_code",
        triesLeft: 3,
      });
    }
    expect(prismaMock.emailVerificationToken.updateMany).not.toHaveBeenCalled();
  });

  it("answers ok at once for an address already verified", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ emailVerifiedAt: new Date() });
    expect(await verifyEmailCode("u1", "000000", NOW)).toEqual({ ok: true, alreadyVerified: true });
    expect(prismaMock.emailVerificationToken.findMany).not.toHaveBeenCalled();
  });

  it("asks beforeTry (the account's limits) only for a real try, just before it is taken", async () => {
    const beforeTry = vi.fn().mockResolvedValue({ ok: true });
    // Not six digits, no live code, every code spent: nothing compared, nothing asked.
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([row("t1", CODE)]);
    await verifyEmailCode("u1", "12", NOW, beforeTry);
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([]);
    await verifyEmailCode("u1", CODE, NOW, beforeTry);
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      row("t1", CODE, { codeAttempts: EMAIL_CODE_MAX_TRIES }),
    ]);
    await verifyEmailCode("u1", CODE, NOW, beforeTry);
    expect(beforeTry).not.toHaveBeenCalled();
    // A real try asks first.
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([row("t1", CODE)]);
    expect(await verifyEmailCode("u1", CODE, NOW, beforeTry)).toEqual({
      ok: true,
      alreadyVerified: false,
    });
    expect(beforeTry).toHaveBeenCalledTimes(1);
  });

  it("takes no try when beforeTry refuses, and says how long to wait", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([row("t1", CODE)]);
    const beforeTry = vi.fn().mockResolvedValue({ ok: false, retryAfterSeconds: 600 });
    expect(await verifyEmailCode("u1", CODE, NOW, beforeTry)).toEqual({
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: 600,
    });
    expect(prismaMock.emailVerificationToken.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("says verified, not too_many_tries, when another request verified the address meanwhile", async () => {
    prismaMock.user.findUnique
      .mockResolvedValueOnce({ emailVerifiedAt: null })
      .mockResolvedValueOnce({ emailVerifiedAt: new Date() });
    prismaMock.emailVerificationToken.findMany
      .mockResolvedValueOnce([row("t1", CODE, { codeAttempts: 4 })])
      // The re-read finds nothing open: the other request spent the rows when it verified.
      .mockResolvedValueOnce([]);
    expect(await verifyEmailCode("u1", "000000", NOW)).toEqual({
      ok: true,
      alreadyVerified: true,
    });
  });

  it("looks at enough rows for every email Resend allows in a day", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([]);
    await verifyEmailCode("u1", CODE, NOW);
    expect(
      (prismaMock.emailVerificationToken.findMany.mock.calls[0][0] as { take: number }).take,
    ).toBeGreaterThanOrEqual(130);
  });

  it("never matches a code against another row's hash (each row is salted by its own token)", async () => {
    const other = row("t9", CODE);
    prismaMock.emailVerificationToken.findMany
      .mockResolvedValueOnce([{ ...row("t1", "999999"), codeHash: other.codeHash }])
      .mockResolvedValueOnce([{ codeAttempts: 1 }]);
    expect(await verifyEmailCode("u1", CODE, NOW)).toMatchObject({
      ok: false,
      reason: "invalid_code",
    });
  });
});

describe("pruneExpiredTokens", () => {
  it("deletes both expired password-reset and email-verification rows and sums them", async () => {
    prismaMock.passwordResetToken.deleteMany.mockResolvedValue({ count: 3 });
    prismaMock.emailVerificationToken.deleteMany.mockResolvedValue({ count: 4 });

    const total = await pruneExpiredTokens(new Date("2026-01-01T00:00:00Z"));
    expect(total).toBe(7);

    const resetArgs = prismaMock.passwordResetToken.deleteMany.mock.calls[0][0] as {
      where: { expiresAt: { lt: Date } };
    };
    expect(resetArgs.where.expiresAt.lt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("verifyCurrentPassword", () => {
  it("returns true when the password matches the user's stored hash", async () => {
    const passwordHash = await hashPassword("current-password-1234");
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash });
    expect(await verifyCurrentPassword("u1", "current-password-1234")).toBe(true);
  });

  it("returns false when the password does not match", async () => {
    const passwordHash = await hashPassword("current-password-1234");
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash });
    expect(await verifyCurrentPassword("u1", "wrong-password")).toBe(false);
  });

  it("returns false when the user does not exist", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    expect(await verifyCurrentPassword("u1", "anything")).toBe(false);
  });
});

describe("liveVerificationKind (what the page leads with)", () => {
  const NOW = new Date("2026-12-05T12:00:00Z");

  it("says code while an email with a code is live, link for one from before codes, none otherwise", async () => {
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([
      { codeHash: null },
      { codeHash: "h" },
    ]);
    expect(await liveVerificationKind("u1", NOW)).toBe("code");
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([{ codeHash: null }]);
    expect(await liveVerificationKind("u1", NOW)).toBe("link");
    prismaMock.emailVerificationToken.findMany.mockResolvedValueOnce([]);
    expect(await liveVerificationKind("u1", NOW)).toBe("none");
    expect(prismaMock.emailVerificationToken.findMany.mock.calls[0][0]).toMatchObject({
      where: { userId: "u1", usedAt: null, expiresAt: { gt: NOW } },
    });
  });
});
