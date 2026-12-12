/**
 * The public account-deletion page (Google Play's required deletion URL) and the Agreement
 * (sections 16(a) and 38, which /privacy shows) give the apps' steps in the exact words the
 * 1.3 apps show: Profile, then Account management, then Delete account, confirm, then the
 * password (docs/api-v1.md §7.4). No member ever had version 1.0, so no older name is given.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { agreementDocument } from "@/lib/legal/agreement";
import { plainText, type AgreementBlock } from "@/lib/legal/markdown";

const KEY = "account.deletion.appSteps";

/**
 * The apps' own labels on the way, in each language: the tab, the Settings group and its
 * row (mobile site:nav.profile, profile.accountManagement, site:account.delete.heading).
 * Latin's page sentence uses them as objects (Paginam tuam, Rationis administrationem).
 */
const LABELS: Record<
  string,
  { tab: string; group: string; row: string; steps?: [string, string] }
> = {
  en: { tab: "Profile", group: "Account management", row: "Delete account" },
  es: { tab: "Perfil", group: "Gestión de la cuenta", row: "Eliminar la cuenta" },
  fr: { tab: "Profil", group: "Gestion du compte", row: "Supprimer le compte" },
  it: { tab: "Profilo", group: "Gestione dell’account", row: "Elimina l’account" },
  de: { tab: "Profil", group: "Kontoverwaltung", row: "Konto löschen" },
  pt: { tab: "Perfil", group: "Gerenciamento da conta", row: "Excluir a conta" },
  pl: { tab: "Profil", group: "Zarządzanie kontem", row: "Usuń konto" },
  la: {
    tab: "Pagina tua",
    group: "Rationis administratio",
    row: "Rationem dele",
    steps: ["Paginam tuam", "Rationis administrationem"],
  },
  tl: { tab: "Profile", group: "Pamamahala ng account", row: "Burahin ang account" },
  vi: { tab: "Hồ sơ", group: "Quản lý tài khoản", row: "Xóa tài khoản" },
  ko: { tab: "프로필", group: "계정 관리", row: "계정 삭제" },
  zh: { tab: "个人资料", group: "账户管理", row: "删除账户" },
};

/** The app path as the Agreement writes it, in each language. */
const AGREEMENT_PATH: Record<string, string> = {
  en: "in the app (Profile, then Account management, then Delete account)",
  es: "en la aplicación (Perfil, luego Gestión de la cuenta, luego Eliminar la cuenta)",
  fr: "dans l’application (Profil, puis Gestion du compte, puis Supprimer le compte)",
  it: "nell’app (Profilo, poi Gestione dell’account, poi Elimina l’account)",
  de: "(Profil, dann Kontoverwaltung, dann Konto löschen)",
  pt: "no aplicativo (Perfil, depois Gerenciamento da conta, depois Excluir a conta)",
  pl: "w aplikacji (Profil, następnie Zarządzanie kontem, następnie Usuń konto)",
  la: "in applicatione (Pagina tua, deinde Rationis administratio, deinde Rationem dele)",
  tl: "sa app (Profile, pagkatapos ay Pamamahala ng account, pagkatapos ay Burahin ang account)",
  vi: "trong ứng dụng (Hồ sơ, rồi Quản lý tài khoản, rồi Xóa tài khoản)",
  ko: "앱(프로필, 계정 관리, 계정 삭제 순)",
  zh: '在应用中（依次点按"个人资料"、"账户管理"、"删除账户"）',
};

function inOrder(text: string, words: readonly string[]) {
  let at = -1;
  for (const word of words) {
    const found = text.indexOf(word, at + 1);
    expect(found, `"${word}" after position ${at} in: ${text}`).toBeGreaterThan(at);
    at = found;
  }
}

function sectionText(locale: string, number: number): string {
  const section = agreementDocument(locale)
    .parts.flatMap((p) => p.sections)
    .find((s) => s.number === number)!;
  const runs = (block: AgreementBlock) =>
    block.kind === "paragraph"
      ? plainText(block.runs)
      : block.kind === "list"
        ? block.items.map(plainText).join("\n")
        : "";
  return section.blocks.map(runs).join("\n");
}

describe("the account-deletion page's steps in the apps", () => {
  it("says the 1.3 path in English", () => {
    expect(DICTIONARIES.en![KEY]).toBe(
      "In the Via Fidei app on iPhone, iPad or Android: open Profile, go to Account management, choose Delete account, confirm, and type your password.",
    );
  });

  it.each(SUPPORTED_LOCALES)(
    "%s: written in its own language, naming the tab, the group and the row in order",
    (locale) => {
      const text = DICTIONARIES[locale]![KEY];
      expect(typeof text).toBe("string");
      if (locale !== "en") expect(text).not.toBe(DICTIONARIES.en![KEY]);
      const { tab, group, row, steps } = LABELS[locale]!;
      inOrder(text!, [...(steps ?? [tab, group]), row]);
      expect(text).not.toContain("1.0");
      expect(text).not.toMatch(/choose Account, then/);
    },
  );
});

describe("the Agreement's sections 16(a) and 38", () => {
  it.each(SUPPORTED_LOCALES)("%s: names the apps' path with their exact labels", (locale) => {
    const { tab, group, row } = LABELS[locale]!;
    expect(AGREEMENT_PATH[locale]).toBeDefined();
    for (const number of [16, 38]) {
      const text = sectionText(locale, number);
      expect(text).toContain(AGREEMENT_PATH[locale]);
      inOrder(AGREEMENT_PATH[locale]!, [tab, group, row]);
      expect(text).toContain("https://etviafidei.com/account-deletion");
    }
  });
});
