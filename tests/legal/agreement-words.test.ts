/**
 * The Agreement and the product use the same words (owner, 2026-12-11), in every language:
 * the names of its two pages, the one control's sentence, which section 2 quotes, the
 * prayer streak and the way to erase it, and every other page, button and path that the text
 * sends a reader to. A published text cannot be changed, so a button or a page gets another
 * name only together with a new version. The website's names are read from its dictionaries,
 * the apps' own are listed here; a sentence may need them in another case.
 */
import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { AGREEMENT_CHANGE_SUMMARIES, agreementDocument } from "@/lib/legal/agreement";
import { plainText, type AgreementBlock, type AgreementDocument } from "@/lib/legal/markdown";
import { SUPPORT_STRINGS } from "@/lib/support/email-strings";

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
  /** The apps' tab, and what a member chooses there. */
  myParish: RegExp;
  /** The apps' button for the nearest parishes. */
  nearMe: string;
  /** The audio that prays along, and what its settings are called. */
  prayAlong: RegExp;
  /** A page's title as a sentence has to write it, where the title cannot stand in one. */
  inSentences?: Record<string, { title: string; written: RegExp }>;
  device: RegExp;
  reminders: RegExp;
  pastNotifications: RegExp;
  favorites: RegExp;
  /** The marks on prayers that were prayed. */
  prayed: RegExp;
  /** Words are on the device before they are sent, and unsaved ones only come back. */
  typed: RegExp;
  unsaved: RegExp;
  /** What is kept of a typed email address in place of it. */
  fingerprint: RegExp;
  /** The kind of email that no member gets. */
  security: RegExp;
  /** What someone says who takes note of a policy without agreeing to it. */
  noted: RegExp;
  /** The log of sign-ups and logins. */
  history: RegExp;
  /** The team that answers members. */
  support: RegExp;
  /** What an account on hold is. */
  suspended: RegExp;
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
    myParish: /My Parish/,
    nearMe: "Parishes near me",
    prayAlong: /[Pp]ray.along/,
    device: /device/,
    reminders: /[Rr]eminders/,
    pastNotifications: /past notifications/,
    favorites: /favorites/,
    prayed: /prayers you marked as prayed/,
    typed: /even before you send it/,
    unsaved: /not saved yet comes back/,
    fingerprint: /fingerprint/,
    security: /security/i,
    noted: /acknowledg/i,
    history: /history of your sign-up and logins/i,
    support: /Via Fidei Support/,
    suspended: /suspend/i,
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
    myParish: /Mi parroquia/,
    nearMe: "Parroquias cerca de mí",
    prayAlong: /audio para rezar juntos/,
    device: /dispositivo/,
    reminders: /[Rr]ecordatorios/,
    pastNotifications: /notificaciones anteriores/,
    favorites: /favoritos/,
    prayed: /oraciones que has marcado como rezadas/,
    typed: /incluso antes de que lo envíes/,
    unsaved: /aún no habías guardado vuelve/,
    fingerprint: /huella/,
    security: /seguridad/i,
    noted: /reconozco/i,
    history: /historial de la creación de tu cuenta y de tus inicios de sesión/i,
    support: /equipo de soporte de Via Fidei/,
    suspended: /suspend/i,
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
    myParish: /Ma paroisse/,
    nearMe: "Paroisses près de moi",
    prayAlong: /audio pour prier ensemble/,
    device: /appareil/,
    reminders: /[Rr]appels/,
    pastNotifications: /notifications passées/,
    favorites: /favoris/,
    prayed: /prières que vous avez marquées comme priées/,
    typed: /même avant que vous l’envoyiez/,
    unsaved: /pas encore enregistré revient/,
    fingerprint: /empreinte/,
    security: /sécurité/i,
    noted: /prends acte/i,
    history: /historique de votre inscription et de vos connexions/i,
    support: /équipe d’assistance de Via Fidei/,
    suspended: /suspen[ds]/i,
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
    myParish: /Mia parrocchia/,
    nearMe: "Parrocchie vicino a me",
    prayAlong: /audio per pregare insieme/,
    device: /dispositivo/,
    reminders: /promemoria/,
    pastNotifications: /notifiche passate/,
    favorites: /preferiti/,
    prayed: /preghiere che hai segnato come pregate/,
    typed: /anche prima che tu lo invii/,
    unsaved: /non avevi ancora salvato ritorna/,
    fingerprint: /impronta/,
    security: /sicurezza/i,
    noted: /prendo atto/i,
    history: /cronologia della tua registrazione e dei tuoi accessi/i,
    support: /team di assistenza di Via Fidei/,
    suspended: /sospen[ds]/i,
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
    myParish: /Meine Pfarrei/,
    nearMe: "Pfarreien in meiner Nähe",
    prayAlong: /Mitbeten/,
    inSentences: {
      "give.title": { title: "Spenden", written: /Spendenseite/ },
    },
    device: /Gerät/,
    reminders: /Erinnerungen/,
    pastNotifications: /früheren Mitteilungen/,
    favorites: /Favoriten/,
    prayed: /als gebetet markierten Gebete/,
    typed: /auch bevor Sie es senden/,
    unsaved: /noch nicht gespeichert hatten, kommt zurück/,
    fingerprint: /Fingerabdr[uü]ck/,
    security: /Sicherheit/i,
    noted: /zur Kenntnis/i,
    history: /Verlauf Ihrer Registrierung und Ihrer Anmeldungen/,
    support: /Support-Teams? von Via Fidei/,
    suspended: /sperr/i,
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
    myParish: /Minha paróquia/,
    nearMe: "Paróquias perto de mim",
    prayAlong: /áudio para rezar junto/,
    device: /dispositivo/,
    reminders: /lembretes/,
    pastNotifications: /notificações anteriores/,
    favorites: /favoritos/,
    prayed: /orações que você marcou como rezadas/,
    typed: /mesmo antes de você enviar/,
    unsaved: /ainda não tinha salvado volta/,
    fingerprint: /impressão digital/,
    security: /segurança/i,
    noted: /reconheço/i,
    history: /histórico do seu cadastro e das suas entradas na conta/i,
    support: /equipe de suporte (do )?Via Fidei/i,
    suspended: /suspend/i,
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
    myParish: /Moj(a|ą) parafi(a|ę)/,
    nearMe: "Parafie w pobliżu",
    prayAlong: /[Aa]udio do wspólnej modlitwy/,
    device: /urządzeni/,
    reminders: /[Pp]rzypomnienia/,
    pastNotifications: /wcześniejszych powiadomień/,
    favorites: /ulubione/,
    prayed: /oznaczenia odmówionych modlitw/,
    typed: /także zanim to wyślesz/,
    unsaved: /nie zostało jeszcze zapisane, wraca/,
    fingerprint: /odcisk/,
    security: /bezpiecze/i,
    noted: /do wiadomości/i,
    history: /histori[aę] Twojej rejestracji i Twoich logowań/i,
    support: /zesp(ół|ołu) pomocy Via Fidei/i,
    suspended: /zawie[sś]/i,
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
    myParish: /Paroeciam? meam?/,
    nearMe: "Paroeciae prope me",
    prayAlong: /[Ss]on(i|orum) ad simul orandum/,
    inSentences: {
      "give.title": { title: "Dona", written: /pagina Donorum/ },
      "sources.title": { title: "Fontes", written: /[Pp]agina Fontium/ },
      "support.title": { title: "Auxilium", written: /pagin(a|am) Auxilii/ },
    },
    device: /instrument/,
    reminders: /[Mm]onita/,
    pastNotifications: /nuntiorum tuorum praeteritorum/,
    favorites: /dilecta/,
    prayed: /orationes quas ut oratas notavisti/,
    typed: /etiam antequam ea mittis/,
    unsaved: /nondum servaveras redit/,
    fingerprint: /vestigium/,
    security: /securitas/i,
    noted: /agnosco/i,
    history: /historiam? creationis rationis tuae et introituum tuorum/i,
    support: /coet(us|u|um) auxilii Via Fidei/i,
    suspended: /suspen[ds]/i,
  },
  tl: {
    called: '"Mga Tuntunin at Kundisyon"',
    box: '"Sumasang-ayon ako sa Mga Tuntunin at Kundisyon"',
    terms: /Mga Tuntunin at Kundisyon/,
    privacy: /Patakaran (nito )?sa Privacy/,
    privacyTitle: "Patakaran sa Privacy",
    streak: /sunod-sunod na panalangin/i,
    savedReadings: /naka-save na pagbasa|pagbasang sine-save/,
    profileSettings: "Mga setting ng profile",
    giving: /handog|pagbibigay|stripe/i,
    myParish: /Parokya Ko/,
    nearMe: "Mga parokyang malapit sa akin",
    prayAlong: /sabayang pagdarasal/,
    device: /device/,
    reminders: /paalala/,
    pastNotifications: /nakaraang abiso/,
    favorites: /paborito/,
    prayed: /panalanging minarkahan mong nadasal na/,
    typed: /kahit bago mo ipadala/,
    unsaved: /hindi mo pa na-save ay bumabalik/,
    fingerprint: /fingerprint/,
    security: /seguridad/i,
    noted: /kinikilala/i,
    history: /kasaysayan ng iyong pag-sign up at mga pag-log in/i,
    support: /koponan ng suporta ng Via Fidei/i,
    suspended: /suspin/i,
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
    myParish: /Giáo xứ tôi/,
    nearMe: "Giáo xứ gần tôi",
    prayAlong: /cầu nguyện cùng/,
    device: /thiết bị/,
    reminders: /[Ll]ời nhắc/,
    pastNotifications: /thông báo trước đây/,
    favorites: /mục yêu thích/,
    prayed: /kinh bạn đã đánh dấu là đã cầu nguyện/,
    typed: /kể cả trước khi bạn gửi đi/,
    unsaved: /chưa lưu sẽ trở lại/,
    fingerprint: /dấu vân tay/,
    security: /bảo mật/i,
    noted: /xác nhận/i,
    history: /lịch sử đăng ký và đăng nhập của bạn/i,
    support: /đội ngũ hỗ trợ Via Fidei/i,
    suspended: /tạm ngưng/i,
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
    myParish: /나의 본당/,
    nearMe: "내 주변 본당",
    prayAlong: /함께 기도하기/,
    inSentences: {
      "give.title": { title: "후원하기", written: /후원 페이지/ },
    },
    device: /기기/,
    reminders: /알림/,
    pastNotifications: /지난 알림/,
    favorites: /즐겨찾기/,
    prayed: /바친 것으로 표시한 기도문/,
    typed: /보내기 전이라도/,
    unsaved: /아직 저장하지 않은 내용은/,
    fingerprint: /지문/,
    security: /보안/i,
    noted: /확인했/i,
    history: /가입 및 로그인 이력/,
    support: /Via Fidei 지원팀/,
    suspended: /정지/,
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
    myParish: /我的堂区/,
    nearMe: "我附近的堂区",
    prayAlong: /一同祈祷/,
    device: /设备/,
    reminders: /提醒/,
    pastNotifications: /过往通知/,
    favorites: /收藏/,
    prayed: /标记为已祈祷的祈祷文/,
    typed: /即使您尚未发送/,
    unsaved: /尚未保存的内容会恢复/,
    fingerprint: /指纹/,
    security: /安全/i,
    noted: /知悉/i,
    history: /注册和登录历史/,
    support: /Via Fidei 支持团队/,
    suspended: /暂停/,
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

const sectionOf = (doc: AgreementDocument, number: number) =>
  doc.parts.flatMap((part) => part.sections).find((s) => s.number === number)!;

/** Every paragraph, list item and table row of a section, in order. */
function linesOf(doc: AgreementDocument, number: number): string[] {
  return sectionOf(doc, number).blocks.flatMap((block) =>
    block.kind === "paragraph"
      ? [plainText(block.runs)]
      : block.kind === "list"
        ? block.items.map(plainText)
        : [block.head, ...block.rows].map((row) => row.map(plainText).join(" | ")),
  );
}

describe.each(SUPPORTED_LOCALES)("the Agreement in %s", (locale) => {
  const words = WORDS[locale];
  const doc = agreementDocument(locale);
  const section = (number: number) => textOf(sectionOf(doc, number).blocks);

  /**
   * The line of a section that begins with `start` in English, or one `further` down: every
   * language has the same lines in the same order (agreement-parity.test.ts).
   */
  const line = (number: number, start: string, further = 0): string => {
    const at = linesOf(agreementDocument("en"), number).findIndex((text) => text.startsWith(start));
    expect(at, `section ${number}: ${start}`).toBeGreaterThanOrEqual(0);
    return linesOf(doc, number)[at + further]!;
  };

  /** What the website shows under a key: the reader's own words, or the English ones. */
  const shown = (key: string): string => DICTIONARIES[locale]![key] ?? DICTIONARIES.en![key]!;

  /** A page's title, as a sentence writes it. */
  const titled = (key: string): string | RegExp => {
    const inflected = words.inSentences?.[key];
    if (!inflected) return shown(key);
    expect(shown(key), key).toBe(inflected.title);
    return inflected.written;
  };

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

  it("gives both paths to Log out of every device with the names on the screens", () => {
    const stolen = line(5, "(c) ");
    expect(stolen).toContain(shown("nav.profile"));
    expect(stolen).toContain(words.profileSettings);
    expect(stolen).toContain(shown("nav.settings"));
    // Once for the apps and once for the website; Korean's own sentence has the words as well.
    expect(stolen.split(shown("account.logoutAll.heading")).length - 1).toBeGreaterThanOrEqual(2);
  });

  it("calls the way to delete an account what its button says", () => {
    for (const number of [16, 38]) {
      expect(section(number), `section ${number}`).toContain(shown("account.delete.heading"));
    }
  });

  it("quotes the buttons that send a location", () => {
    const location = line(31, "(l) Location.");
    expect(location).toContain(words.nearMe);
    expect(location).toContain(shown("parishes.locate.button"));
  });

  it("has one name for My Parish: the tab's", () => {
    for (const place of [line(31, "(b) "), line(31, "(l) "), line(32, "In the apps, ")]) {
      expect(place).toMatch(words.myParish);
    }
  });

  it("calls the pages by their titles", () => {
    for (const number of [28, 39]) {
      expect(section(number), `section ${number}`).toMatch(titled("support.title"));
    }
    expect(line(11, "(e) ")).toMatch(titled("sources.title"));
    expect(sectionOf(doc, 12).heading).toMatch(titled("sources.title"));
    for (const number of [32, 35, 46, 48]) {
      expect(section(number), `section ${number}`).toMatch(titled("give.title"));
    }
  });

  it("has one name for Pray along", () => {
    for (const start of ["(b) ", "(c) ", "(o) "]) {
      expect(line(31, start), start).toMatch(words.prayAlong);
    }
    expect(section(32)).toMatch(words.prayAlong);
  });

  it("says that a typed email address is counted by its fingerprint", () => {
    expect(line(31, "short-lived counters")).toMatch(words.fingerprint);
    expect(line(37, "Request counters")).toMatch(words.fingerprint);
  });

  it("names no security emails: an account's emails are three others", () => {
    expect(line(31, "(j) ")).not.toMatch(words.security);
  });

  it("says what stays on the device, also after a login ends", () => {
    const here = "(n) ";
    for (const said of [words.device, words.streak, words.reminders, words.pastNotifications]) {
      expect(line(31, here)).toMatch(said);
    }
    for (const said of [words.device, words.reminders, words.pastNotifications]) {
      expect(line(31, here, 1)).toMatch(said);
    }
    expect(line(31, here)).toMatch(words.typed);
    expect(line(31, here, 1)).toMatch(words.unsaved);
    expect(line(31, here, 2)).toBe(line(31, "(o) "));
  });

  it("keeps from the next one who logs in there all that stays when a member logs out", () => {
    const { favorites, reminders, prayed, pastNotifications } = words;
    const told = line(31, "(n) ", 1);
    // Named where the text says what stays, and again where it says what others never see.
    for (const said of [favorites, reminders, prayed, pastNotifications]) {
      expect(told.split(said).length - 1, String(said)).toBeGreaterThanOrEqual(2);
    }
    expect(told).toMatch(words.myParish);
    // Apps before 1.4 do not do this, and stay on some devices.
    expect(told).toContain("1.4");
  });

  // The apps 1.2 to 1.3.1 show these two boxes and take their words from the website's API.
  it("has the older apps' two boxes ask for what the one control stands for", () => {
    const agrees = shown("agreement.check.agreement");
    expect(agrees).toMatch(words.privacy);
    expect(agrees).not.toMatch(words.noted);
    const keeps = shown("agreement.check.faith");
    for (const said of [words.savedReadings, words.streak, words.privacy]) {
      expect(keeps).toMatch(said);
    }
    expect(keeps.toLowerCase()).toContain(
      shown("profile.tab.milestones").replace(/^Mga /, "").toLowerCase(),
    );
  });

  // In 31(e) it is a paragraph of its own, so that it is one stop for a screen reader.
  it("has one name for the history of logins, and one time for it", () => {
    for (const place of [line(31, "(e) ", 1), line(37, "History of your sign-up")]) {
      expect(place).toMatch(words.history);
      expect(place).toContain("400");
    }
  });

  it("has one name for Via Fidei Support: the one under its emails and on its page", () => {
    expect(SUPPORT_STRINGS[locale].signoffTeam).toMatch(words.support);
    expect(shown("support.privacy.before")).toMatch(words.support);
    const requests = line(37, "Support requests");
    for (const place of [section(14), line(31, "(h) "), line(35, "(b) "), requests]) {
      expect(place).toMatch(words.support);
    }
  });

  it("calls a suspended account that wherever it says what can be done to one", () => {
    for (const place of [line(16, "(b) "), line(31, "a record of changes"), section(38)]) {
      expect(place).toMatch(words.suspended);
    }
  });

  it("says in Part 3 where to read what Averentium sees of a card: in 31(i)", () => {
    expect(line(47, "(a) ")).toMatch(/31\D{0,3}\(i\)/);
  });

  it("sums up what changed, and never says a word about giving", () => {
    const summary = AGREEMENT_CHANGE_SUMMARIES![locale]!;
    for (const said of [words.privacy, words.history, words.device, words.support]) {
      expect(summary).toMatch(said);
    }
    expect(summary).toMatch(words.suspended);
    expect(summary).toContain("400");
    expect(summary).not.toMatch(words.giving);
    expect(summary).toBe(summary.trim());
    expect(summary).not.toContain("\n");
    // The word list above is the Agreement's own: Part 3 is all about giving.
    expect(textOf(doc.parts[2]!.sections.flatMap((s) => s.blocks))).toMatch(words.giving);
  });
});

it("calls the Privacy Policy by one Latin name on every page", () => {
  const other = Object.entries(DICTIONARIES.la!).filter(([, words]) => /servandi/.test(words));
  expect(other).toEqual([]);
});
