/**
 * The six-digit code sent with every verification link (src/lib/auth/email-code.ts): how it
 * is drawn, stored, shown and read back.
 */
import crypto from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  EMAIL_CODE_LENGTH,
  EMAIL_CODE_MAX_TRIES,
  emailCodeHash,
  emailCodeHashesMatch,
  formatEmailCode,
  generateEmailCode,
  normalizeEmailCode,
} from "@/lib/auth/email-code";
import { getPurposeKey } from "@/lib/security/keys";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the code", () => {
  it("is six digits, five tries", () => {
    expect(EMAIL_CODE_LENGTH).toBe(6);
    expect(EMAIL_CODE_MAX_TRIES).toBe(5);
  });

  it("comes from the CSPRNG over the whole million, zero-padded", () => {
    const spy = vi.spyOn(crypto, "randomInt");
    spy.mockReturnValueOnce(123 as never);
    expect(generateEmailCode()).toBe("000123");
    expect(spy).toHaveBeenCalledWith(0, 1_000_000);
    spy.mockRestore();
    for (let i = 0; i < 50; i += 1) expect(generateEmailCode()).toMatch(/^[0-9]{6}$/);
  });

  it("is shown in two groups of three, as the email writes it", () => {
    expect(formatEmailCode("042917")).toBe("042 917");
  });
});

describe("reading what a member typed", () => {
  it.each([
    ["042917", "042917"],
    ["042 917", "042917"],
    [" 042-917 ", "042917"],
    ["042 917", "042917"],
    ["042–917", "042917"],
    // Full-width digits from a Chinese or Korean keyboard.
    ["０４２９１７", "042917"],
    ["０４２ ９１７", "042917"],
  ])("reads %j as %s", (typed, digits) => {
    expect(normalizeEmailCode(typed)).toBe(digits);
  });

  it.each([["04291"], ["0429177"], ["abcdef"], ["04291a"], [""], ["٠٤٢٩١٧"], ["x".repeat(100)]])(
    "refuses %j",
    (typed) => {
      expect(normalizeEmailCode(typed)).toBeNull();
    },
  );

  it("refuses anything that is not text", () => {
    for (const value of [42917, null, undefined, {}, ["042917"]]) {
      expect(normalizeEmailCode(value)).toBeNull();
    }
  });
});

describe("the stored form", () => {
  const TOKEN_HASH = "a".repeat(64);

  it("is an HMAC under the email-code key, salted by the row's token hash", () => {
    vi.stubEnv("SESSION_SECRET", "test-session-secret-must-be-at-least-32-characters-long");
    const expected = crypto
      .createHmac("sha256", getPurposeKey("email-code"))
      .update(`email-code:${TOKEN_HASH}:042917`)
      .digest("hex");
    expect(emailCodeHash(TOKEN_HASH, "042917")).toBe(expected);
    // Never the code, never a plain digest a table dump could reverse.
    expect(emailCodeHash(TOKEN_HASH, "042917")).not.toBe(
      crypto.createHash("sha256").update("042917").digest("hex"),
    );
    // The same code on another row stores another value.
    expect(emailCodeHash("b".repeat(64), "042917")).not.toBe(expected);
  });

  it("changes with the server's secret", () => {
    vi.stubEnv("SESSION_SECRET", "test-session-secret-must-be-at-least-32-characters-long");
    const one = emailCodeHash(TOKEN_HASH, "042917");
    vi.stubEnv("SESSION_SECRET", "another-session-secret-also-at-least-32-characters");
    expect(emailCodeHash(TOKEN_HASH, "042917")).not.toBe(one);
  });

  it("is compared in constant time, and only an exact match matches", () => {
    const spy = vi.spyOn(crypto, "timingSafeEqual");
    const hash = emailCodeHash(TOKEN_HASH, "042917");
    expect(emailCodeHashesMatch(hash, emailCodeHash(TOKEN_HASH, "042917"))).toBe(true);
    expect(emailCodeHashesMatch(hash, emailCodeHash(TOKEN_HASH, "042918"))).toBe(false);
    expect(emailCodeHashesMatch(hash, "")).toBe(false);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
