/**
 * The one Via Fidei Agreement (terms, privacy, giving), which the website and the apps show
 * as the Terms & Conditions and the Privacy Policy: its version, the exact text in each
 * language it exists in, and that text's SHA-256 (docs/legal/implementation.md §2).
 *
 * The words never change without a new version: bump AGREEMENT_VERSION (an ISO date)
 * and AGREEMENT_EFFECTIVE_DATE together with any edit of the Markdown, say in
 * AGREEMENT_MATERIAL and AGREEMENT_CHANGE_SUMMARIES what kind of change it is, then run
 * scripts/legal/build-agreement-text.mjs. Every site language has its own translation
 * (docs/legal/via-fidei-agreement.<locale>.md, same numbered parts and sections; a parity
 * test holds them to the English), each stored and hashed as its own text of the version.
 * English governs: each translation says so at its top, and the pages link to the English.
 * A language with no text of its own is shown the English text.
 */
import crypto from "node:crypto";

import { AGREEMENT_SOURCES } from "./agreement-text.generated";
import { parseAgreement, withSectionAliases, type AgreementDocument } from "./markdown";

export const AGREEMENT_VERSION = "2026-12-12";
/** The day this version takes effect (ISO). */
export const AGREEMENT_EFFECTIVE_DATE = "2026-12-12";
/**
 * True when this version changes rights, duties or data use, so everyone accepts it again
 * (docs/legal/implementation.md §6). False for a correction or clarification: an acceptance
 * of an earlier version still counts while every version since is non-material
 * (agreementStatusFor), and no one is asked again.
 */
export const AGREEMENT_MATERIAL = true;
/**
 * What changed since the last version, in short, in every language the text exists in; null
 * for the first version. Members read it when they are asked to accept the version or told of
 * it (section 23), and each language's stored row keeps its own. The apps show it too, so it
 * never speaks of giving.
 */
export const AGREEMENT_CHANGE_SUMMARIES: Readonly<Record<string, string>> | null = {
  en: "Agreeing to the Terms & Conditions is now also agreeing to the Privacy Policy, at sign-up and when either is updated, and members are notified of every update. When an update does not affect your rights, you agree to it if you keep using your account after you are notified. The Privacy Policy now also names the age question at sign-up, saved readings and the prayer streak, says what the apps keep on your device, and is more exact about cookies, location and support. You are asked again because your agreement now includes the Privacy Policy, and your consent also covers saved readings and the days you pray.",
  es: "Aceptar los Términos y condiciones es ahora aceptar también la Política de privacidad, al crear la cuenta y cuando se actualiza cualquiera de los dos textos, y se avisa a los miembros de cada actualización. Cuando una actualización no afecta a tus derechos, la aceptas si sigues usando tu cuenta después de recibir el aviso. La Política de privacidad menciona ahora también la pregunta sobre la edad al crear la cuenta, las lecturas guardadas y la racha de oración, dice qué conservan las aplicaciones en tu dispositivo y es más precisa sobre las cookies, la ubicación y la asistencia. Se te pide de nuevo que aceptes porque tu acuerdo incluye ahora la Política de privacidad y tu consentimiento abarca también las lecturas guardadas y los días en que rezas.",
  fr: "Accepter les Conditions générales, c’est désormais aussi accepter la Politique de confidentialité, à l’inscription et à chaque mise à jour de l’un ou l’autre de ces textes, et les membres sont avertis de chaque mise à jour. Lorsqu’une mise à jour ne touche pas à vos droits, vous l’acceptez si vous continuez d’utiliser votre compte après en avoir reçu l’avis. La Politique de confidentialité mentionne désormais aussi la question sur l’âge à l’inscription, les lectures enregistrées et la série de prières, indique ce que les applications conservent sur votre appareil, et elle est plus précise sur les cookies, la localisation et l’assistance. Votre accord vous est de nouveau demandé parce qu’il inclut désormais la Politique de confidentialité et que votre consentement couvre aussi les lectures enregistrées et les jours où vous priez.",
  it: "Accettare i Termini e condizioni significa ora accettare anche l’Informativa sulla privacy, alla registrazione e quando uno dei due testi viene aggiornato, e i membri vengono avvisati di ogni aggiornamento. Quando un aggiornamento non incide sui tuoi diritti, lo accetti se continui a usare il tuo account dopo l’avviso. L’Informativa sulla privacy ora menziona anche la domanda sull’età alla registrazione, le letture salvate e la serie di preghiera, dice che cosa le app conservano sul tuo dispositivo ed è più precisa su cookie, posizione e assistenza. Ti viene chiesto di accettare di nuovo perché il tuo accordo comprende ora l’Informativa sulla privacy e il tuo consenso riguarda anche le letture salvate e i giorni in cui preghi.",
  de: "Mit der Zustimmung zu den Allgemeinen Geschäftsbedingungen stimmen Sie jetzt auch der Datenschutzerklärung zu, bei der Registrierung und bei jeder Aktualisierung eines der beiden Texte, und Mitglieder werden über jede Aktualisierung benachrichtigt. Berührt eine Aktualisierung Ihre Rechte nicht, stimmen Sie ihr zu, wenn Sie Ihr Konto nach der Benachrichtigung weiter nutzen. Die Datenschutzerklärung nennt jetzt auch die Altersfrage bei der Registrierung, gespeicherte Lesungen und die Gebetsserie, sagt, was die Apps auf Ihrem Gerät aufbewahren, und ist genauer zu Cookies, Standort und Hilfe. Sie werden erneut gefragt, weil Ihre Zustimmung jetzt die Datenschutzerklärung einschließt und Ihre Einwilligung auch gespeicherte Lesungen und die Tage umfasst, an denen Sie beten.",
  pt: "Concordar com os Termos e Condições agora é também concordar com a Política de Privacidade, no cadastro e quando um dos dois textos é atualizado, e os membros são avisados de cada atualização. Quando uma atualização não afeta os seus direitos, você concorda com ela se continuar usando a sua conta depois do aviso. A Política de Privacidade agora também menciona a pergunta sobre a idade no cadastro, as leituras salvas e a sequência de oração, diz o que os aplicativos guardam no seu dispositivo e é mais precisa sobre cookies, localização e suporte. Pedimos que você concorde novamente porque o seu acordo agora inclui a Política de Privacidade e o seu consentimento abrange também as leituras salvas e os dias em que você reza.",
  pl: "Akceptacja Regulaminu oznacza teraz także akceptację Polityki prywatności, przy rejestracji i przy każdej aktualizacji jednego z tych tekstów, a członkowie są powiadamiani o każdej aktualizacji. Jeżeli aktualizacja nie wpływa na Twoje prawa, akceptujesz ją, gdy po powiadomieniu nadal korzystasz z konta. Polityka prywatności wymienia teraz także pytanie o wiek przy rejestracji, zapisane czytania i serię modlitwy, mówi, co aplikacje przechowują na Twoim urządzeniu, oraz dokładniej opisuje pliki cookie, lokalizację i pomoc. Prosimy Cię o ponowną akceptację, ponieważ obejmuje ona teraz Politykę prywatności, a Twoja zgoda dotyczy także zapisanych czytań i dni, w których się modlisz.",
  la: "Legibus et condicionibus assentiri nunc est etiam Rationi secreti tuendi assentiri, cum ratio creatur et cum alteruter textus renovatur, et sodales de unaquaque renovatione certiores fiunt. Cum renovatio iura tua non afficit, ei assentiris si ratione tua uti pergis postquam certior factus es. Ratio secreti tuendi nunc etiam nominat quaestionem de aetate cum ratio creatur, lectiones servatas et seriem orationum, dicit quid applicationes in instrumento tuo servent, et de crustulis, loco et auxilio accuratior est. Assensus tuus iterum petitur quia nunc Rationem secreti tuendi complectitur, et consensus tuus etiam lectiones servatas et dies quibus oras continet.",
  tl: "Ang pagsang-ayon sa Mga Tuntunin at Kundisyon ay pagsang-ayon na rin ngayon sa Patakaran sa Privacy, sa pag-sign up at kapag na-update ang alinman sa dalawa, at inaabisuhan ang mga miyembro tungkol sa bawat update. Kapag hindi nakaaapekto sa iyong mga karapatan ang isang update, sumasang-ayon ka rito kung patuloy mong gagamitin ang iyong account pagkatapos kang maabisuhan. Binabanggit na rin ngayon ng Patakaran sa Privacy ang tanong tungkol sa edad sa pag-sign up, ang mga naka-save na pagbasa at ang sunod-sunod na panalangin, sinasabi nito kung ano ang itinatago ng mga app sa iyong device, at mas tiyak na ito tungkol sa mga cookie, lokasyon at suporta. Muli kang hinihingan ng pagsang-ayon dahil kasama na rito ngayon ang Patakaran sa Privacy, at saklaw na rin ng iyong pahintulot ang mga naka-save na pagbasa at ang mga araw na nananalangin ka.",
  vi: "Đồng ý với Điều khoản và Điều kiện nay cũng là đồng ý với Chính sách quyền riêng tư, khi đăng ký và khi một trong hai văn bản được cập nhật, và thành viên được thông báo về mọi bản cập nhật. Khi một bản cập nhật không ảnh hưởng đến quyền của bạn, bạn đồng ý với bản đó nếu tiếp tục dùng tài khoản sau khi được thông báo. Chính sách quyền riêng tư nay cũng nêu câu hỏi về tuổi khi đăng ký, bài đọc đã lưu và chuỗi cầu nguyện, cho biết các ứng dụng giữ những gì trên thiết bị của bạn, và nói rõ hơn về cookie, vị trí và hỗ trợ. Bạn được yêu cầu đồng ý lại vì thỏa thuận của bạn nay bao gồm Chính sách quyền riêng tư, và sự đồng ý của bạn cũng bao gồm các bài đọc đã lưu và những ngày bạn cầu nguyện.",
  ko: "이제 약관에 동의하면 가입할 때와 둘 중 하나가 변경될 때 모두 개인정보 처리방침에도 동의하게 되며, 모든 변경 사항은 회원에게 알립니다. 변경 사항이 귀하의 권리에 영향을 주지 않는 경우, 알림을 받은 뒤에도 계정을 계속 사용하면 그 변경에 동의하는 것입니다. 개인정보 처리방침에는 이제 가입할 때 묻는 나이, 저장한 독서, 연속 기도와 앱이 귀하의 기기에 보관하는 내용도 명시되어 있으며, 쿠키, 위치, 고객 지원에 관한 설명이 더 정확해졌습니다. 이제 약관 동의에 개인정보 처리방침이 포함되고, 저장한 독서와 기도한 날의 보관에 대한 동의도 포함되므로 다시 동의를 요청드립니다.",
  zh: "现在，同意条款和条件即表示您也同意隐私政策，注册时以及其中任何一项更新时均如此；每次更新都会通知会员。如果某次更新不影响您的权利，您在收到通知后继续使用账户，即表示同意该更新。隐私政策现在还列明了注册时询问的年龄、已保存的读经和连续祈祷，说明了应用在您的设备上保存哪些内容，并对 Cookie、位置和客户支持作了更准确的说明。之所以再次请您同意，是因为您的同意现在包括隐私政策，也涵盖已保存的读经和您祈祷的日期。",
};

/**
 * Every version published before this one, newest first, with whether it was material. When
 * the version moves, the one it replaces goes first here. With the stored rows, which carry
 * the same flag, this says how far back an acceptance still counts (versionsStillAccepted in
 * acceptance.ts); a version is material if either says so. 2026-12-01 never went out: the
 * first published text is 2026-12-04.
 */
export const AGREEMENT_EARLIER_VERSIONS: readonly { version: string; material: boolean }[] = [
  { version: "2026-12-06", material: false },
  { version: "2026-12-04", material: true },
];

export const AGREEMENT_GOVERNING_LOCALE = "en";
export const AGREEMENT_PATH = "/agreement";

/** The locales that have their own text of this version. */
export const AGREEMENT_TEXT_LOCALES: readonly string[] = Object.keys(AGREEMENT_SOURCES);

const LATIN_MONTHS = [
  "Ianuarii",
  "Februarii",
  "Martii",
  "Aprilis",
  "Maii",
  "Iunii",
  "Iulii",
  "Augusti",
  "Septembris",
  "Octobris",
  "Novembris",
  "Decembris",
];

/** The Intl locale for each site language whose own tag Intl does not know as such. */
const DATE_LOCALES: Readonly<Record<string, string>> = { en: "en-US", tl: "fil", zh: "zh-CN" };

/**
 * "December 1, 2026", as the text prints its effective date, in the text's language
 * ("1 de diciembre de 2026", "2026년 12월 1일", "1 Decembris 2026").
 */
export function formatEffectiveDate(iso: string, locale = "en"): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (locale === "la") return `${d} ${LATIN_MONTHS[m! - 1]} ${y}`;
  return new Intl.DateTimeFormat(DATE_LOCALES[locale] ?? locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/**
 * The canonical form hashed and served: Unicode NFC, LF line endings, no trailing
 * spaces on any line, and exactly one newline at the end.
 */
export function normalizeAgreementText(text: string): string {
  return (
    text
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/, ""))
      .join("\n")
      .replace(/\n+$/, "") + "\n"
  );
}

export function sha256Hex(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export interface AgreementText {
  version: string;
  effectiveDate: string;
  locale: string;
  title: string;
  /** The exact Markdown served and hashed. */
  body: string;
  sha256: string;
}

function fill(source: string, locale: string): string {
  return source
    .replaceAll("{{VERSION}}", AGREEMENT_VERSION)
    .replaceAll("{{EFFECTIVE_DATE}}", formatEffectiveDate(AGREEMENT_EFFECTIVE_DATE, locale));
}

const textCache = new Map<string, AgreementText>();

/** The text of the current version in `locale`, or null when that locale has none of its own. */
export function agreementTextFor(locale: string): AgreementText | null {
  const cached = textCache.get(locale);
  if (cached) return cached;
  const source = AGREEMENT_SOURCES[locale];
  if (source === undefined) return null;
  const body = normalizeAgreementText(fill(source, locale));
  const title = /^# (.+)$/m.exec(body)?.[1]?.trim() ?? "Via Fidei Agreement";
  const text: AgreementText = {
    version: AGREEMENT_VERSION,
    effectiveDate: AGREEMENT_EFFECTIVE_DATE,
    locale,
    title,
    body,
    sha256: sha256Hex(body),
  };
  textCache.set(locale, text);
  return text;
}

/**
 * The language a page shows the current text in: the reader's own when it has a text of
 * its own, English when it has none or when the reader asks for the English (`?text=en`).
 */
export function shownAgreementLocale(locale: string, askedText?: string | string[]): string {
  if (askedText === AGREEMENT_GOVERNING_LOCALE) return AGREEMENT_GOVERNING_LOCALE;
  return agreementTextFor(locale) ? locale : AGREEMENT_GOVERNING_LOCALE;
}

/** The governing English text of the current version. */
export function englishAgreement(): AgreementText {
  return agreementTextFor(AGREEMENT_GOVERNING_LOCALE)!;
}

/** What changed, in `locale`: in English where a language has no summary of its own. */
export function agreementChangeSummary(locale: string): string | null {
  if (AGREEMENT_CHANGE_SUMMARIES === null) return null;
  return (
    AGREEMENT_CHANGE_SUMMARIES[locale] ??
    AGREEMENT_CHANGE_SUMMARIES[AGREEMENT_GOVERNING_LOCALE] ??
    null
  );
}

export interface CurrentAgreement {
  version: string;
  effectiveDate: string;
  /** SHA-256 of the governing English text: what an acceptance must name. */
  sha256: string;
  /** The language whose text is shown (English when the asked one has no reviewed text). */
  locale: string;
  requestedLocale: string;
  translated: boolean;
  /** SHA-256 of the text shown. */
  shownSha256: string;
  title: string;
  body: string;
  material: boolean;
  /** What changed, in the language of the text shown; null for a first version. */
  changeSummary: string | null;
}

/** The current version as a reader of `requestedLocale` is shown it. */
export function currentAgreement(requestedLocale: string): CurrentAgreement {
  const english = englishAgreement();
  const shown = agreementTextFor(requestedLocale) ?? english;
  return {
    version: AGREEMENT_VERSION,
    effectiveDate: AGREEMENT_EFFECTIVE_DATE,
    sha256: english.sha256,
    locale: shown.locale,
    requestedLocale,
    translated: shown.locale !== AGREEMENT_GOVERNING_LOCALE,
    shownSha256: shown.sha256,
    title: shown.title,
    body: shown.body,
    material: AGREEMENT_MATERIAL,
    changeSummary: agreementChangeSummary(shown.locale),
  };
}

const docCache = new Map<string, AgreementDocument>();

/**
 * The current text in `locale` (or English) parsed into parts and sections for display,
 * each numbered section also anchored by its English heading's slug (withSectionAliases).
 */
export function agreementDocument(locale: string): AgreementDocument {
  const text = agreementTextFor(locale) ?? englishAgreement();
  const cached = docCache.get(text.sha256);
  if (cached) return cached;
  const parsed = parseAgreement(text.body);
  const english =
    text.locale === AGREEMENT_GOVERNING_LOCALE
      ? parsed
      : agreementDocument(AGREEMENT_GOVERNING_LOCALE);
  const doc = withSectionAliases(parsed, english);
  docCache.set(text.sha256, doc);
  return doc;
}

/** True when `version` and `sha256` name the current version's governing text. */
export function isCurrentAgreement(version: unknown, sha256: unknown): boolean {
  return version === AGREEMENT_VERSION && sha256 === englishAgreement().sha256;
}
