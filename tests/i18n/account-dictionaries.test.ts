/**
 * The words of the journal's messages and the forgot-password confirmation, in every site
 * language. Every non-English dictionary starts as a copy of English, so a key someone
 * forgot would silently show English to a Polish reader. A screen reader would then voice
 * it with the wrong language's sounds.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { tPlural } from "@/lib/i18n/plural";
import { createTranslator } from "@/lib/i18n/translator";

const EN = DICTIONARIES.en!;

/** Each key with the placeholders its code fills in. */
const KEYS: Record<string, string[]> = {
  "auth.forgot.success": ["{email}"],
  "auth.forgot.invalidAddress": [],
  // The sign-in page's holds: the account's, and a network's (with how long it lasts).
  "auth.error.accountLocked": [],
  "auth.error.networkHeld": ["{duration}"],
  // The sign-up form's bot guards: what a person hears if one ever turns them back, and
  // the label of the field only a machine fills in (seen where styles never load).
  "auth.error.retry": ["{button}"],
  "auth.error.dailyLimit": [],
  "auth.leaveEmpty": [],
  "auth.register.needsScript": [],
  "profile.journal.empty": [],
  "profile.journal.emptyFavorites": [],
  "profile.journal.saved": [],
  "profile.journal.titleTooLong": ["{count}", "{max}"],
  "profile.journal.bodyTooLong": ["{count}", "{max}"],
  "profile.journal.signedOut": [],
  "profile.journal.logInNewTab": [],
  "profile.journal.rateLimited": [],
  "profile.journal.saveFailed": [],
  "profile.journal.serverFailed": [],
  "profile.journal.draftBack": [],
  "profile.journal.leaveWarning": [],
  "profile.journal.notSaved": ["{titleMax}", "{bodyMax}"],
  "profile.journal.pdfLabel": ["{title}"],
  "profile.journal.printButton": [],
};

/** The control's name, the same on the website and in the apps (the 1.4 design's table). */
const LOG_OUT_EVERYWHERE: Record<Locale, string> = {
  en: "Log out of every device",
  es: "Cerrar sesión en todos los dispositivos",
  fr: "Se déconnecter de tous les appareils",
  it: "Esci da tutti i dispositivi",
  de: "Auf allen Geräten abmelden",
  pt: "Sair de todos os dispositivos",
  pl: "Wyloguj się ze wszystkich urządzeń",
  la: "Exi ex omnibus instrumentis",
  tl: "Mag-log out sa lahat ng device",
  vi: "Đăng xuất khỏi mọi thiết bị",
  ko: "모든 기기에서 로그아웃",
  zh: "在所有设备上退出登录",
};

describe("account and journal dictionaries", () => {
  it("covers every site language", () => {
    expect(SUPPORTED_LOCALES).toHaveLength(12);
  });

  for (const [key, placeholders] of Object.entries(KEYS)) {
    it(`${key} is written out in all twelve languages, with its placeholders`, () => {
      for (const locale of SUPPORTED_LOCALES) {
        const text = DICTIONARIES[locale]?.[key];
        expect(text, `${locale} has ${key}`).toBeTruthy();
        for (const placeholder of placeholders) {
          expect(text, `${locale} ${key} keeps ${placeholder}`).toContain(placeholder);
        }
        if (locale !== "en") {
          expect(text, `${locale} ${key} is translated`).not.toBe(EN[key]);
        }
      }
    });
  }

  // The print page's line under the title. French writes it as English does; the rest differ.
  it("names the journal in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const text = DICTIONARIES[locale]?.["profile.tab.journal"];
      expect(text, `${locale} has it`).toBeTruthy();
      if (locale !== "en" && locale !== "fr") {
        expect(text, `${locale} is translated`).not.toBe(EN["profile.tab.journal"]);
      }
    }
  });

  it("keeps a lost connection and a server failure apart", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale]!;
      expect(dict["profile.journal.serverFailed"]).not.toBe(dict["profile.journal.saveFailed"]);
    }
    expect(EN["profile.journal.saveFailed"]).toMatch(/connection/);
    expect(EN["profile.journal.serverFailed"]).not.toMatch(/connection/);
  });

  it("does not claim to have sent a reset email to an address that may have no account", () => {
    const t = createTranslator("en");
    const message = t("auth.forgot.success", { email: "nobody@example.test" });
    expect(message).toMatch(/^If an account exists for nobody@example\.test,/);
    expect(EN["auth.forgot.success"]).not.toMatch(/^A password reset email has been sent/);
  });

  // "{count} minutes" in each language's grammar: the plural forms its numbers take,
  // each with its own preposition, so the number agrees ("na 1 minutę", "na 5 minut").
  it("says how long a network is held in every language's own plural forms", () => {
    const categoriesOf = (locale: Locale) =>
      new Intl.PluralRules(locale === "tl" ? "fil" : locale).resolvedOptions().pluralCategories;
    for (const locale of SUPPORTED_LOCALES) {
      for (const category of categoriesOf(locale)) {
        const key = `auth.error.networkHeld.duration.${category}`;
        const text = DICTIONARIES[locale]?.[key];
        expect(typeof text, `${locale} ${key}`).toBe("string");
        expect(text, `${locale} ${key}`).toContain("{count}");
        if (locale !== "en") expect(text, `${locale} ${key}`).not.toBe(EN[key]);
      }
    }
  });

  it("reads the minutes in the reader's grammar", () => {
    const minutes = (locale: Locale, count: number) =>
      tPlural(createTranslator(locale), locale, "auth.error.networkHeld.duration", count);
    expect(minutes("en", 1)).toBe("for 1 minute");
    expect(minutes("en", 12)).toBe("for 12 minutes");
    expect(minutes("pl", 1)).toBe("na 1 minutę");
    expect(minutes("pl", 3)).toBe("na 3 minuty");
    expect(minutes("pl", 12)).toBe("na 12 minut");
    expect(minutes("de", 1)).toBe("für 1 Minute");
    expect(minutes("la", 7)).toBe("per 7 minuta");
    expect(minutes("ko", 12)).toBe("12분 동안");
    expect(minutes("zh", 12)).toBe("12 分钟");
  });

  it("tells a held network what lets the member in now, and that the account is not locked", () => {
    const t = createTranslator("en");
    const message = t("auth.error.networkHeld", { duration: "for 12 minutes" });
    expect(message).toBe(
      "Too many wrong passwords have come from this network, so logging in from it is paused for 12 minutes. Your account is not locked. To log in now, reset your password in this browser, or try again on another network, such as mobile data.",
    );
    // Not the old "wait a moment": the hold lasts up to 15 minutes.
    expect(message).not.toMatch(/moment/);
    expect(EN["auth.error.networkHeld"]).not.toBe(EN["auth.error.accountLocked"]);
  });

  // A login that had ended here means the press logged nobody out: the member is sent to log
  // in and told which control to choose again, so it must be named exactly as it reads.
  it.each(SUPPORTED_LOCALES)("%s: names Log out of every device as the control does", (locale) => {
    const dict = DICTIONARIES[locale]!;
    expect(dict["account.logoutAll.heading"]).toBe(LOG_OUT_EVERYWHERE[locale]);
    expect(dict["account.logoutAll.loginEnded"]).toContain(LOG_OUT_EVERYWHERE[locale]);
    expect(dict["account.logoutAll.done"]).not.toBe(dict["account.logoutAll.loginEnded"]);
    expect(dict["account.logoutAll.failed"]).not.toBe(dict["account.logoutAll.noAnswer"]);
  });

  it("tells the two empty journal views apart", () => {
    expect(EN["profile.journal.emptyFavorites"]).not.toBe(EN["profile.journal.empty"]);
    expect(EN["profile.journal.emptyFavorites"]).toMatch(/favorite/i);
  });
});
