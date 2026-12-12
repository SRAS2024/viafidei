/**
 * Words that name a place or a control of the app (1.4): a sentence that sends the reader
 * somewhere uses the very words that stand there, in every language, and the two names that
 * the stores' review notes and the website rely on stay what they are.
 */
import { translate, type Locale, type MessageKey } from "@/i18n";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

const QUOTES: Record<Locale, readonly [string, string]> = {
  en: ["“", "”"],
  es: ["«", "»"],
  fr: ["«", "»"],
  it: ["«", "»"],
  de: ["„", "“"],
  pt: ["“", "”"],
  pl: ["„", "”"],
  la: ["«", "»"],
  tl: ["“", "”"],
  vi: ["“", "”"],
  ko: ["‘", "’"],
  zh: ["“", "”"],
};

describe.each(SUPPORTED_LOCALES)("in %s", (locale) => {
  const t = (key: MessageKey) => translate(locale, key);
  /** The words between the language's own quotes. */
  const quoted = (text: string) => {
    const [open, close] = QUOTES[locale];
    const at = text.indexOf(open);
    return text.slice(at + 1, text.indexOf(close, at + 1)).trim();
  };

  it("offline, Pray along sends the reader to the button that downloads, on the prayer's page", () => {
    const text = t("prayAlong.offlineNotDownloaded");
    expect(quoted(text)).toBe(t("downloads.download"));
    // It used to name Profile › Downloads, where nothing can be downloaded.
    expect(text).not.toContain(t("site:nav.profile"));
  });

  it("a login that had ended sends the reader to the row as it is written", () => {
    expect(quoted(t("account.everywhere.ended"))).toBe(t("account.logOutEverywhere"));
  });
});

it("Account management and Delete account keep their names (the stores' review notes say them)", () => {
  const names = (key: MessageKey) =>
    Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, translate(l, key)]));
  expect(names("profile.accountManagement")).toEqual({
    en: "Account management",
    es: "Gestión de la cuenta",
    fr: "Gestion du compte",
    it: "Gestione dell’account",
    de: "Kontoverwaltung",
    pt: "Gerenciamento da conta",
    pl: "Zarządzanie kontem",
    la: "Rationis administratio",
    tl: "Pamamahala ng account",
    vi: "Quản lý tài khoản",
    ko: "계정 관리",
    zh: "账户管理",
  });
  expect(names("site:account.delete.heading")).toEqual({
    en: "Delete account",
    es: "Eliminar la cuenta",
    fr: "Supprimer le compte",
    it: "Elimina l’account",
    de: "Konto löschen",
    pt: "Excluir a conta",
    pl: "Usuń konto",
    la: "Rationem dele",
    tl: "Burahin ang account",
    vi: "Xóa tài khoản",
    ko: "계정 삭제",
    zh: "删除账户",
  });
});
