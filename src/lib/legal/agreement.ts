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

export const AGREEMENT_VERSION = "2026-12-30";
/** The day this version takes effect (ISO). */
export const AGREEMENT_EFFECTIVE_DATE = "2026-12-30";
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
  en: "Via Fidei now keeps a history of your sign-up and logins: when each was, whether it was on the website or in an app, which app and version it was, and a short description of the device. Each login stays in it for 400 days, even after you log out. It is used to help you with your account, to see whether the website and the apps are used, and to leave links to the apps out of emails to members who already use one. The Privacy Policy now also says that support requests are handled by Via Fidei Support, which is part of Averentium, and kept in Via Fidei's own database, and that Averentium keeps a record of what it does to an account, such as suspending it, and why. You are asked again because your logins are now kept longer and used for more than before.",
  es: "Via Fidei conserva ahora un historial de la creación de tu cuenta y de tus inicios de sesión: cuándo tuvo lugar cada uno, si fue en el sitio web o en una aplicación, en qué aplicación y versión, y una breve descripción del dispositivo. Cada inicio de sesión permanece en él durante 400 días, aunque cierres la sesión. Se usa para ayudarte con tu cuenta, para saber si se usan el sitio web y las aplicaciones y para no incluir los enlaces a las aplicaciones en los correos electrónicos a los miembros que ya usan una. La Política de privacidad dice ahora también que las solicitudes de asistencia las atiende el equipo de soporte de Via Fidei, que forma parte de Averentium, que se conservan en la propia base de datos de Via Fidei y que Averentium guarda un registro de lo que hace con una cuenta, como suspenderla, y del motivo. Se te pide de nuevo que aceptes porque tus inicios de sesión se conservan ahora durante más tiempo y se usan para más fines que antes.",
  fr: "Via Fidei conserve désormais un historique de votre inscription et de vos connexions : le moment de chacune, si elle a eu lieu sur le site web ou dans une application, dans quelle application et quelle version, et une courte description de l’appareil. Chaque connexion y reste pendant 400 jours, même après votre déconnexion. Il sert à vous aider avec votre compte, à vérifier si le site web et les applications sont utilisés, et à ne pas mettre les liens vers les applications dans les courriels adressés aux membres qui en utilisent déjà une. La Politique de confidentialité indique désormais aussi que les demandes d’assistance sont traitées par l’équipe d’assistance de Via Fidei, qui fait partie d’Averentium, et conservées dans la base de données propre à Via Fidei, et qu’Averentium garde une trace des mesures qu’elle prend à l’égard d’un compte, comme sa suspension, et de leur motif. Votre accord vous est de nouveau demandé parce que vos connexions sont désormais conservées plus longtemps et utilisées à plus de fins qu’auparavant.",
  it: "Via Fidei conserva ora una cronologia della tua registrazione e dei tuoi accessi: quando sono avvenuti, se sul sito o in un’app, in quale app e versione, e una breve descrizione del dispositivo. Ogni accesso vi resta per 400 giorni, anche dopo l’uscita dall’account. Serve ad aiutarti con il tuo account, a sapere se il sito e le app vengono usati e a non inserire i link alle app nelle email ai membri che ne usano già una. L’Informativa sulla privacy ora dice anche che le richieste di assistenza sono gestite dal team di assistenza di Via Fidei, che fa parte di Averentium, e conservate in un database proprio di Via Fidei, e che Averentium tiene un registro di ciò che fa su un account, come sospenderlo, e del motivo. Ti viene chiesto di accettare di nuovo perché i tuoi accessi ora vengono conservati più a lungo e usati per più scopi di prima.",
  de: "Via Fidei führt jetzt einen Verlauf Ihrer Registrierung und Ihrer Anmeldungen: wann sie jeweils stattfanden, ob auf der Website oder in einer App, in welcher App und Version, und eine kurze Beschreibung des Geräts. Jede Anmeldung bleibt 400 Tage darin, auch nachdem Sie sich abgemeldet haben. Er dient dazu, Ihnen bei Fragen zu Ihrem Konto zu helfen, festzustellen, ob die Website und die Apps genutzt werden, und in E-Mails an Mitglieder, die bereits eine App nutzen, die Links zu den Apps wegzulassen. Die Datenschutzerklärung sagt jetzt auch, dass Support-Anfragen vom Support-Team von Via Fidei bearbeitet werden, das Teil von Averentium ist, und in der eigenen Datenbank von Via Fidei aufbewahrt werden, und dass Averentium festhält, was es mit einem Konto macht, etwa es zu sperren, und warum. Sie werden erneut gefragt, weil Ihre Anmeldungen jetzt länger aufbewahrt und für mehr Zwecke als bisher verwendet werden.",
  pt: "O Via Fidei agora guarda um histórico do seu cadastro e das suas entradas na conta: quando aconteceram, se foram no site ou em um aplicativo, em qual aplicativo e versão, e uma breve descrição do dispositivo. Cada entrada fica nele por 400 dias, mesmo depois que você sai da conta. Ele é usado para ajudar você com a sua conta, para saber se o site e os aplicativos são usados e para não incluir os links dos aplicativos nos e-mails aos membros que já usam um deles. A Política de Privacidade agora também diz que os pedidos de suporte são atendidos pela equipe de suporte do Via Fidei, que faz parte da Averentium, e guardados no próprio banco de dados do Via Fidei, e que a Averentium guarda um registro do que faz com uma conta, como suspendê-la, e do motivo. Pedimos que você concorde novamente porque as suas entradas na conta agora são guardadas por mais tempo e usadas para mais finalidades do que antes.",
  pl: "Via Fidei prowadzi teraz historię Twojej rejestracji i Twoich logowań: kiedy nastąpiły, czy na stronie, czy w aplikacji, w której aplikacji i w jakiej jej wersji, oraz krótki opis urządzenia. Każde logowanie pozostaje w niej przez 400 dni, także po wylogowaniu. Służy ona do tego, aby pomagać Ci w sprawach Twojego konta, sprawdzać, czy strona i aplikacje są używane, oraz pomijać linki do aplikacji w e-mailach do członków, którzy już z którejś korzystają. Polityka prywatności mówi teraz także, że zgłoszenia do pomocy technicznej obsługuje zespół pomocy Via Fidei, który jest częścią Averentium, że są one przechowywane we własnej bazie danych Via Fidei oraz że Averentium zapisuje, co robi z kontem, na przykład że je zawiesza, i z jakiego powodu. Prosimy Cię o ponowną akceptację, ponieważ Twoje logowania są teraz przechowywane dłużej i wykorzystywane do większej liczby celów niż dotychczas.",
  la: "Via Fidei nunc historiam creationis rationis tuae et introituum tuorum servat: quando quidque factum sit, utrum in situ an in applicatione, in qua applicatione eiusque versione, et brevem descriptionem instrumenti. Quisque introitus in ea 400 dies manet, etiam postquam exiisti. Adhibetur ad te in ratione tua adiuvandum, ad cognoscendum utrum situs et applicationes adhibeantur, et ad nexus applicationum omittendos in epistulis electronicis ad sodales qui iam una earum utuntur. Ratio secreti tuendi nunc etiam dicit petitiones auxilii a coetu auxilii Via Fidei, qui pars est Averentium, tractari et in proprio datorum repositorio Via Fidei servari, et Averentium scripto servare quid de ratione fecerit, exempli gratia eam suspensam esse, et cur. Assensus tuus iterum petitur quia introitus tui nunc diutius servantur et ad plura quam antea adhibentur.",
  tl: "Nagtatago na ngayon ang Via Fidei ng kasaysayan ng iyong pag-sign up at mga pag-log in: kung kailan nangyari ang bawat isa, kung sa website ito o sa isang app, kung aling app at bersiyon nito, at isang maikling paglalarawan ng device. Nananatili rito ang bawat pag-log in nang 400 araw, kahit pagkatapos mong mag-log out. Ginagamit ito upang tulungan ka sa iyong account, upang malaman kung ginagamit ang website at ang mga app, at upang hindi na ilagay ang mga link sa mga app sa mga email sa mga miyembrong gumagamit na ng isa sa mga ito. Sinasabi na rin ngayon ng Patakaran sa Privacy na ang koponan ng suporta ng Via Fidei, na bahagi ng Averentium, ang nangangasiwa sa mga kahilingan sa suporta at na itinatago ang mga ito sa sariling database ng Via Fidei, at na nagtatago ang Averentium ng rekord ng ginagawa nito sa isang account, gaya ng pagsuspinde rito, at kung bakit. Muli kang hinihingan ng pagsang-ayon dahil mas matagal nang itinatago ngayon ang iyong mga pag-log in at mas marami na ang pinaggagamitan ng mga ito kaysa dati.",
  vi: "Via Fidei nay lưu lịch sử đăng ký và đăng nhập của bạn: thời điểm của mỗi lần, lần đó diễn ra trên trang web hay trong ứng dụng, ứng dụng nào và phiên bản nào, và một mô tả ngắn về thiết bị. Mỗi lượt đăng nhập được giữ trong lịch sử này 400 ngày, kể cả sau khi bạn đăng xuất. Lịch sử này được dùng để hỗ trợ bạn về tài khoản, để biết trang web và các ứng dụng có được sử dụng hay không, và để không đưa đường dẫn đến các ứng dụng vào email gửi cho những thành viên đã dùng một ứng dụng. Chính sách quyền riêng tư nay cũng nêu rằng các yêu cầu hỗ trợ do đội ngũ hỗ trợ Via Fidei, một bộ phận của Averentium, xử lý và được lưu trong cơ sở dữ liệu riêng của Via Fidei, và rằng Averentium lưu hồ sơ về những gì mình làm với một tài khoản, chẳng hạn tạm ngưng tài khoản, và lý do. Bạn được yêu cầu đồng ý lại vì các lượt đăng nhập của bạn nay được lưu lâu hơn và được dùng cho nhiều mục đích hơn trước.",
  ko: "이제 Via Fidei는 귀하의 가입 및 로그인 이력을 보관합니다. 이 이력에는 각각의 시각, 웹사이트에서 했는지 앱에서 했는지 여부, 어떤 앱의 어떤 버전인지, 그리고 짧은 기기 설명이 담깁니다. 각 로그인은 로그아웃한 후에도 400일 동안 이력에 남습니다. 이 이력은 귀하의 계정과 관련하여 도움을 드리고, 웹사이트와 앱이 이용되고 있는지 파악하며, 이미 앱을 이용하는 회원에게 보내는 이메일에서 앱 링크를 빼는 데 이용됩니다. 개인정보 처리방침에는 이제 지원 요청을 Averentium의 일부인 Via Fidei 지원팀이 처리하고 Via Fidei의 자체 데이터베이스에 보관한다는 내용과, Averentium이 계정 정지 등 계정에 취한 조치와 그 사유를 기록한다는 내용도 있습니다. 귀하의 로그인 기록이 이제 더 오래 보관되고 전보다 더 많은 목적으로 이용되므로 다시 동의를 요청드립니다.",
  zh: "Via Fidei 现在会保存您的注册和登录历史：每次的时间、是在网站上还是在应用中进行、是哪个应用及其版本，以及设备的简短描述。每次登录在该历史中保存 400 天，即使您已退出登录。该历史用于在账户方面为您提供帮助，了解网站和应用是否有人使用，以及在发给已使用应用的会员的电子邮件中省去应用的链接。隐私政策现在还说明，支持请求由 Via Fidei 支持团队处理（该团队是 Averentium 的一部分），并保存在 Via Fidei 自己的数据库中；Averentium 还会记录对账户采取的措施（例如暂停账户）及其原因。之所以再次请您同意，是因为您的登录记录现在保存得更久，用途也比以前更多。",
};

/**
 * Every version published before this one, newest first, with whether it was material. When
 * the version moves, the one it replaces goes first here. With the stored rows, which carry
 * the same flag, this says how far back an acceptance still counts (versionsStillAccepted in
 * acceptance.ts); a version is material if either says so. 2026-12-01 never went out: the
 * first published text is 2026-12-04.
 */
export const AGREEMENT_EARLIER_VERSIONS: readonly { version: string; material: boolean }[] = [
  { version: "2026-12-12", material: true },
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
