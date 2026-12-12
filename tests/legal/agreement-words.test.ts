/**
 * The Agreement and the product use the same words (owner, 2026-12-11), in every language:
 * the names of its two pages, the one control's sentence, which section 2 quotes, the
 * prayer streak and the way to erase it. The names are the ones the website's and the apps'
 * own dictionaries are held to; a sentence may need them in another case.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { AGREEMENT_CHANGE_SUMMARIES, agreementDocument } from "@/lib/legal/agreement";
import { plainText, type AgreementBlock } from "@/lib/legal/markdown";

interface Words {
  /** What the website and the apps call the Agreement, quoted as this language quotes. */
  called: string;
  /** The box's words, quoted. */
  box: string;
  /** Both pages' names as a sentence writes them. */
  terms: RegExp;
  privacy: RegExp;
  /** The Privacy Policy page's own title. */
  privacyTitle: string;
  streak: RegExp;
  savedReadings: RegExp;
  /** The apps' page where the streak is erased. */
  profileSettings: string;
  /** Giving, which an app never mentions. */
  giving: RegExp;
}

const WORDS: Record<Locale, Words> = {
  en: {
    called: '"Terms & Conditions"',
    box: '"I Agree with Terms & Conditions"',
    terms: /Terms & Conditions/,
    privacy: /Privacy Policy/,
    privacyTitle: "Privacy Policy",
    streak: /prayer streak/i,
    savedReadings: /saved readings?|readings you save/,
    profileSettings: "Profile settings",
    giving: /\bgiv(e|es|ing)\b|gift|donat|stripe/i,
  },
  es: {
    called: '"Términos y condiciones"',
    box: '"Acepto los Términos y condiciones"',
    terms: /Términos y condiciones/,
    privacy: /Política de privacidad/,
    privacyTitle: "Política de privacidad",
    streak: /racha de oración/,
    savedReadings: /lecturas? guardadas?|lecturas que guardas/,
    profileSettings: "Ajustes del perfil",
    giving: /donativ|donar|donaci|stripe/i,
  },
  fr: {
    called: "« Conditions générales »",
    box: "« J’accepte les Conditions générales »",
    terms: /Conditions générales/,
    privacy: /Politique de confidentialité/,
    privacyTitle: "Politique de confidentialité",
    streak: /série de prières/,
    savedReadings: /lectures? enregistrées?|lectures que vous enregistrez/,
    profileSettings: "Paramètres du profil",
    giving: /\bdons?\b|donat|stripe/i,
  },
  it: {
    called: "“Termini e condizioni”",
    box: "“Accetto i Termini e condizioni”",
    terms: /Termini e condizioni/,
    privacy: /Informativa sulla privacy/,
    privacyTitle: "Informativa sulla privacy",
    streak: /serie di preghiera/,
    savedReadings: /lettur(e|a) salvat(e|a)|letture che salvi/,
    profileSettings: "Impostazioni del profilo",
    giving: /offert[ae]|donazion|stripe/i,
  },
  de: {
    called: "„Allgemeine Geschäftsbedingungen“",
    box: "„Ich stimme den Allgemeinen Geschäftsbedingungen zu“",
    terms: /Allgemeinen? Geschäftsbedingungen/,
    privacy: /Datenschutzerklärung/,
    privacyTitle: "Datenschutzerklärung",
    streak: /Gebetsserie/,
    savedReadings: /[Gg]espeicherten? Lesung(en)?|Lesungen, die Sie speichern/,
    profileSettings: "Profileinstellungen",
    giving: /spende|stripe/i,
  },
  pt: {
    called: '"Termos e Condições"',
    box: '"Concordo com os Termos e Condições"',
    terms: /Termos e Condições/,
    privacy: /Política de Privacidade/,
    privacyTitle: "Política de Privacidade",
    streak: /sequência de oração/,
    savedReadings: /leituras? salvas?|leituras que você salva/,
    profileSettings: "Configurações do perfil",
    giving: /doaç|doar\b|stripe/i,
  },
  pl: {
    called: "„Regulaminem”",
    box: "„Akceptuję Regulamin”",
    terms: /Regulamin(u|em|owi|ie)?(?!\p{L})/u,
    privacy: /Polityk(a|i|ę|ą|ce) prywatności/,
    privacyTitle: "Polityka prywatności",
    streak: /seri(a|i|ę|ą) modlitwy/,
    savedReadings: /zapisan(e|ych) czyta(nie|nia|ń)|czytania, które zapisujesz/,
    profileSettings: "Ustawienia profilu",
    giving: /darowizn|ofiar|stripe/i,
  },
  la: {
    called: '"Leges et condiciones"',
    box: '"Legibus et condicionibus assentior"',
    terms: /Leg(es|ibus|um) et condici(ones|onibus|onum)/,
    privacy: /Ration?(i|e|em|is|o)? (quoque )?secreti tuendi/,
    privacyTitle: "Ratio secreti tuendi",
    streak: /seri(es|ei|em|e) orationum/i,
    savedReadings: /lection(es|em) servata(s|e|m)|lectiones quas servas/,
    profileSettings: "Optiones paginae tuae",
    giving: /\bdon(um|a|orum|is|are)\b|stripe/i,
  },
  tl: {
    called: '"Mga Tuntunin at Kundisyon"',
    box: '"Sumasang-ayon ako sa Mga Tuntunin at Kundisyon"',
    terms: /Mga Tuntunin at Kundisyon/,
    privacy: /Patakaran sa Privacy/,
    privacyTitle: "Patakaran sa Privacy",
    streak: /sunod-sunod na panalangin/i,
    savedReadings: /naka-save na pagbasa|pagbasang sine-save/,
    profileSettings: "Mga setting ng profile",
    giving: /handog|pagbibigay|stripe/i,
  },
  vi: {
    called: '"Điều khoản và Điều kiện"',
    box: '"Tôi đồng ý với Điều khoản và Điều kiện"',
    terms: /Điều khoản và Điều kiện/,
    privacy: /Chính sách quyền riêng tư/,
    privacyTitle: "Chính sách quyền riêng tư",
    streak: /chuỗi cầu nguyện/i,
    savedReadings: /bài đọc đã lưu|bài đọc bạn lưu/,
    profileSettings: "Cài đặt hồ sơ",
    giving: /dâng tặng|quyên góp|stripe/i,
  },
  ko: {
    called: '"약관"',
    box: '"약관에 동의합니다"',
    terms: /약관/,
    privacy: /개인정보 처리방침/,
    privacyTitle: "개인정보 처리방침",
    streak: /연속 기도/,
    savedReadings: /저장한 독서/,
    profileSettings: "프로필 설정",
    giving: /후원|기부|stripe/i,
  },
  zh: {
    called: '"条款和条件"',
    box: '"我同意条款和条件"',
    terms: /条款和条件/,
    privacy: /隐私政策/,
    privacyTitle: "隐私政策",
    streak: /连续祈祷/,
    savedReadings: /已保存的读经|保存的读经/,
    profileSettings: "个人资料设置",
    giving: /奉献|捐|stripe/i,
  },
};

function textOf(blocks: readonly AgreementBlock[]): string {
  return blocks
    .flatMap((block) =>
      block.kind === "paragraph"
        ? [plainText(block.runs)]
        : block.kind === "list"
          ? block.items.map(plainText)
          : [...block.head, ...block.rows.flat()].map(plainText),
    )
    .join("\n");
}

describe.each(SUPPORTED_LOCALES)("the Agreement in %s", (locale) => {
  const words = WORDS[locale];
  const doc = agreementDocument(locale);
  const section = (number: number) =>
    textOf(doc.parts.flatMap((part) => part.sections).find((s) => s.number === number)!.blocks);

  it("calls itself what the website and the apps call it", () => {
    expect(section(1)).toContain(words.called);
    expect(section(29)).toContain(words.called);
    // The Privacy Policy page is Part 2, and the part has the page's name.
    expect(doc.parts[1]!.name).toBe(words.privacyTitle);
  });

  it("says at the top, in section 2 and in both policies that agreeing is agreeing to both", () => {
    const points = textOf(doc.preamble).split("\n");
    expect(points.some((point) => words.terms.test(point) && words.privacy.test(point))).toBe(true);
    for (const number of [1, 2, 23, 29, 44]) {
      // Section 23 names the Privacy Policy as part of "this Agreement"; the policy's own
      // sections, 29 and 44, call themselves "this policy".
      if (number !== 23) expect(section(number), `section ${number}`).toMatch(words.terms);
      if (number < 29) expect(section(number), `section ${number}`).toMatch(words.privacy);
    }
  });

  it("quotes the one control's sentence exactly", () => {
    expect(section(2)).toContain(words.box);
  });

  // The website's own words for the control (dictionaries/terms.ts, the link's in square
  // brackets). They cannot change alone: section 2 quotes them, so it needs a new version.
  it("quotes the words the box shows on the website", () => {
    expect(words.box).toContain(DICTIONARIES[locale]!["terms.check"]!.replace(/[[\]]/g, ""));
    expect(DICTIONARIES[locale]!["terms.privacyTitle"]).toBe(words.privacyTitle);
  });

  it("names the saved readings and the prayer streak wherever it lists what an account keeps", () => {
    for (const number of [2, 6, 10, 30, 31, 33, 38, 39]) {
      expect(section(number), `section ${number}`).toMatch(words.streak);
    }
    for (const number of [2, 10, 30, 31, 33, 37, 38, 39]) {
      expect(section(number), `section ${number}`).toMatch(words.savedReadings);
    }
  });

  // The Italian and the Filipino text each had a word of their own for them.
  it("calls the milestones what the page that lists them is called", () => {
    const name = DICTIONARIES[locale]!["profile.tab.milestones"]!.replace(/^Mga /, "");
    for (const number of [10, 30, 31, 37, 38]) {
      expect(section(number).toLowerCase(), `section ${number}`).toContain(name.toLowerCase());
    }
  });

  it("says where in the apps the prayer streak is erased", () => {
    expect(section(39)).toContain(words.profileSettings);
  });

  it("sums up what changed with both pages' names, and never a word about giving", () => {
    const summary = AGREEMENT_CHANGE_SUMMARIES![locale]!;
    expect(summary).toMatch(words.terms);
    expect(summary).toMatch(words.privacy);
    expect(summary).toMatch(words.streak);
    expect(summary).not.toMatch(words.giving);
    expect(summary).toBe(summary.trim());
    expect(summary).not.toContain("\n");
    // The word list above is the Agreement's own: Part 3 is all about giving.
    expect(textOf(doc.parts[2]!.sections.flatMap((s) => s.blocks))).toMatch(words.giving);
  });
});
