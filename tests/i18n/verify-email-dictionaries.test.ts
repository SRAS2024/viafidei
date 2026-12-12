/**
 * Verifying the email address, in every site language (src/lib/i18n/dictionaries/verify-email.ts).
 * Every non-English dictionary starts as a copy of English, so a key someone forgot would
 * silently show English to a Polish reader, and a screen reader would then voice it with
 * the wrong language's sounds. Each message that names a button names it as it reads.
 */
import { describe, expect, it } from "vitest";

import { translateEmail } from "@/lib/email/translations";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import {
  VERIFY_EMAIL_NEW_KEYS,
  VERIFY_EMAIL_TRANSLATED_KEYS,
  VERIFY_EMAIL_TRIES_LEFT_KEY,
} from "@/lib/i18n/dictionaries/verify-email";
import { pluralCategory } from "@/lib/i18n/plural";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const EN = DICTIONARIES.en!;

/** Keys whose code fills in the member's address. */
const WITH_EMAIL = new Set([
  "auth.verify.code.sent",
  "auth.verify.code.resent",
  "auth.verify.code.leadLinkOnly",
]);

describe("the verify-email words", () => {
  it("says the owner's words in English", () => {
    expect(EN["auth.verify.code.sent"]).toBe(
      "We have sent a verification email to {email}. Open it and select “Verify email”, or enter the 6-digit code below.",
    );
    expect(EN["auth.verify.success"]).toBe("Your email is verified. Thank you!");
    expect(EN["auth.verify.title"]).toBe("Verify email");
  });

  for (const key of VERIFY_EMAIL_NEW_KEYS) {
    it(`${key} is written out in all twelve languages`, () => {
      for (const locale of SUPPORTED_LOCALES) {
        const text = DICTIONARIES[locale]?.[key];
        expect(text, `${locale} has ${key}`).toBeTruthy();
        if (WITH_EMAIL.has(key)) {
          expect(text, `${locale} ${key} keeps {email} once`).toContain("{email}");
          expect(text!.split("{email}"), `${locale} ${key}`).toHaveLength(2);
        } else {
          expect(text, `${locale} ${key} has no placeholder`).not.toMatch(/\{[a-z]+\}/);
        }
        if (locale !== "en") {
          expect(text, `${locale} ${key} is translated`).not.toBe(EN[key]);
        }
      }
    });
  }

  for (const key of VERIFY_EMAIL_TRANSLATED_KEYS) {
    it(`${key}, English until now, is in each language's own words`, () => {
      expect(EN[key], `en ${key}`).toBeTruthy();
      for (const locale of SUPPORTED_LOCALES) {
        if (locale === "en") continue;
        expect(DICTIONARIES[locale]?.[key], `${locale} ${key}`).toBeTruthy();
        expect(DICTIONARIES[locale]?.[key], `${locale} ${key}`).not.toBe(EN[key]);
      }
    });
  }

  it("names the email's button as the email writes it", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const button = translateEmail(locale).verify_cta;
      const dict = DICTIONARIES[locale]!;
      expect(dict["auth.verify.code.sent"], locale).toContain(button);
      expect(dict["auth.verify.code.tooManyTries"], locale).toContain(button);
      expect(dict["auth.verify.code.leadLinkOnly"], locale).toContain(button);
    }
  });

  it("names the Resend button as it reads on the page", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale]!;
      const resend = dict["auth.verify.resend"]!;
      for (const key of [
        "auth.verify.unverifiedNotice",
        "auth.verify.code.notSent",
        "auth.verify.code.expired",
        "auth.verify.code.tooManyTries",
        "auth.verify.code.leadExpired",
        "auth.verify.code.leadLinkOnly",
      ]) {
        expect(dict[key], `${locale} ${key}`).toContain(resend);
      }
    }
  });

  // On a day when the automatic emails are used up an account is made without one
  // (src/lib/auth/app-registration.ts). The code page then finds no live email, as when all
  // have run out, so its words must be true of a member who was never sent any.
  it("never tells a member who was sent no email that theirs has expired, full stop", () => {
    const orCouldNotBeSent: Record<string, string> = {
      en: "or could not be sent",
      es: "o no se pudo enviar",
      fr: "ou n’a pas pu être envoyé",
      it: "o non è stato possibile inviarla",
      de: "oder konnte nicht gesendet werden",
      pt: "ou não pôde ser enviado",
      pl: "albo nie udało się go wysłać",
      la: "aut mitti non potuit",
      tl: "o hindi ito naipadala",
      vi: "hoặc không gửi được",
      ko: "만료되었거나 전송되지 않았습니다",
      zh: "已过期或未能发送",
    };
    for (const locale of SUPPORTED_LOCALES) {
      expect(DICTIONARIES[locale]!["auth.verify.code.leadExpired"], locale).toContain(
        orCouldNotBeSent[locale],
      );
    }
  });

  it("says the tries left in each language's own plural, for every count a code can have", () => {
    expect(EN[`${VERIFY_EMAIL_TRIES_LEFT_KEY}.one`]).toBe(
      "That code is not right. You have {count} try left.",
    );
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale]!;
      expect(dict[`${VERIFY_EMAIL_TRIES_LEFT_KEY}.other`], `${locale} has .other`).toBeTruthy();
      for (const count of [1, 2, 3, 4]) {
        const key = `${VERIFY_EMAIL_TRIES_LEFT_KEY}.${pluralCategory(locale, count)}`;
        const text = dict[key];
        expect(text, `${locale} ${count} → ${key}`).toBeTruthy();
        expect(text, `${locale} ${key}`).toContain("{count}");
        if (locale !== "en") expect(text, `${locale} ${key}`).not.toBe(EN[key]);
      }
    }
    // Polish says "1 próbę", "2 próby".
    expect(DICTIONARIES.pl![`${VERIFY_EMAIL_TRIES_LEFT_KEY}.one`]).toContain("próbę");
    expect(DICTIONARIES.pl![`${VERIFY_EMAIL_TRIES_LEFT_KEY}.few`]).toContain("próby");
  });

  it("gives the code field, Verify, Not now and Continue distinct names in each language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale]!;
      const names = [
        dict["auth.verify.code.label"],
        dict["auth.verify.code.submit"],
        dict["auth.verify.resend"],
        dict["auth.verify.code.later"],
        dict["auth.verify.code.continue"],
      ];
      expect(new Set(names).size, locale).toBe(names.length);
    }
  });
});
