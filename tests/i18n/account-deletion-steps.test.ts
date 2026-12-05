/**
 * The public account-deletion page (Google Play's required deletion URL) gives the apps'
 * steps in the words the 1.1 apps show: Profile, then Account management (called Account
 * in version 1.0), Delete account, confirm, then the password (docs/api-v1.md §7.4).
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const KEY = "account.deletion.appSteps";

/** The app's own words for the group, in each language (the apps' profile.accountManagement). */
const ACCOUNT_MANAGEMENT: Record<string, string> = {
  en: "Account management",
  es: "Gestión de la cuenta",
  fr: "Gestion du compte",
  it: "Gestione dell’account",
  de: "Kontoverwaltung",
  pt: "Gerenciamento da conta",
  pl: "Zarządzanie kontem",
  la: "Rationis administrationem",
  tl: "Pamamahala ng account",
  vi: "Quản lý tài khoản",
  ko: "계정 관리",
  zh: "账户管理",
};

describe("the account-deletion page's steps in the apps", () => {
  it("says the 1.1 path in English", () => {
    expect(DICTIONARIES.en![KEY]).toBe(
      "In the Via Fidei app on iPhone, iPad or Android: open Profile, go to Account management (called Account in version 1.0), choose Delete account, confirm, and type your password.",
    );
  });

  it.each(SUPPORTED_LOCALES)(
    "%s: written in its own language, naming Account management and 1.0",
    (locale) => {
      const text = DICTIONARIES[locale]![KEY];
      expect(typeof text).toBe("string");
      if (locale !== "en") expect(text).not.toBe(DICTIONARIES.en![KEY]);
      expect(text).toContain(ACCOUNT_MANAGEMENT[locale]);
      expect(text).toContain("1.0");
      expect(text).not.toMatch(/choose Account, then/);
    },
  );
});
