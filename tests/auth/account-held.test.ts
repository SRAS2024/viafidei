/**
 * What a member reads whose account is on hold: one plain sentence with support's address, in
 * every language the site speaks. It is said only after the right password, so that a stranger
 * trying addresses never learns which accounts there are or which are on hold; the routes'
 * side of that is in tests/integration/account-holds.test.ts.
 */
import { describe, expect, it } from "vitest";

import { ACCOUNT_HELD_ERROR, ACCOUNT_HELD_PATH, accountHeldMessage } from "@/lib/auth/account-held";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";
import { SUPPORT_ADDRESS } from "@/lib/support/fields";

const sentence = (locale: (typeof SUPPORTED_LOCALES)[number]) =>
  accountHeldMessage(createTranslator(locale));

describe("the sentence of an account on hold", () => {
  it.each(SUPPORTED_LOCALES)("names support's address once, in one sentence: %s", (locale) => {
    const words = sentence(locale);
    expect(words.split(SUPPORT_ADDRESS)).toHaveLength(2);
    expect(words).not.toContain("{");
    // One full stop beside the address's own dot, at the very end.
    expect(words.replace(SUPPORT_ADDRESS, "").match(/[.!?。]/g)).toHaveLength(1);
    expect(words).toMatch(/[.。]$/);
  });

  it("is in each language's own words", () => {
    expect(new Set(SUPPORTED_LOCALES.map(sentence)).size).toBe(SUPPORTED_LOCALES.length);
    expect(sentence("en")).toBe(
      "This account is on hold: for help, write to support@averentium.com.",
    );
  });

  it("is reached by the code the log in page knows", () => {
    expect(ACCOUNT_HELD_PATH).toBe(`/login?error=${ACCOUNT_HELD_ERROR}`);
  });
});
