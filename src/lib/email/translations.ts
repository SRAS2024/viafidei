import { fill } from "@/lib/i18n/fill";
import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { typesetAll } from "@/lib/i18n/typography";

export type EmailLocale = Locale;

type EmailDictionary = {
  /** The centered notice that closes every email; {year} is filled in when it is sent. */
  shared_copyright: string;
  welcome_subject: string;
  welcome_heading: string;
  welcome_intro: string;
  // English must read exactly "Welcome, {name}. Account creation successful."
  // Every other language carries its own translation: each member's email
  // goes out wholly in the language saved on their account.
  welcome_required: string;
  welcome_cta: string;
  welcome_fineprint: string;
  reset_subject: string;
  reset_heading: string;
  reset_intro: string;
  reset_body: string;
  // English CTA must read "Reset password for {name}" (translated likewise).
  reset_cta: string;
  reset_fineprint: string;
  verify_subject: string;
  verify_heading: string;
  verify_intro: string;
  verify_body: string;
  verify_cta: string;
  verify_fineprint: string;
  /** Before the button, in both emails that carry a link: names the button. */
  verify_select: string;
  /** The line above the six-digit code under the button, saying where it is typed. */
  code_lead: string;
  /** Small print: how long the link and the code work ({expiresAt}). */
  code_expires: string;
};

const EN: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. All rights reserved.",
  welcome_subject: "Welcome!",
  welcome_heading: "Welcome to Via Fidei",
  welcome_intro: "We are glad to walk this path of faith with you.",
  welcome_required: "Welcome, {name}. Account creation successful.",
  welcome_cta: "Open Via Fidei",
  welcome_fineprint:
    "If you did not create this account, you can ignore this email and the address will remain unused.",
  reset_subject: "Password Reset",
  reset_heading: "Reset your Via Fidei password",
  reset_intro: "We received a request to reset your password.",
  reset_body:
    "Use the secure link below to choose a new password. This single-use link is valid for 15 minutes.",
  reset_cta: "Reset password for {name}",
  reset_fineprint:
    "If you did not request a reset, you can ignore this email. Your account is unchanged.",
  verify_subject: "Email Verification",
  verify_heading: "Verify your Via Fidei email",
  verify_intro:
    "Hello {name}, please confirm your email address to finish setting up your account.",
  verify_body: "Use the secure link below to verify your email.",
  verify_cta: "Verify email",
  verify_fineprint:
    "This link and code expire on {expiresAt}. If you did not create an account, you can ignore this email.",
  verify_select: "To verify your email address, select “Verify email” below.",
  code_lead: "Or enter this code in Via Fidei:",
  code_expires: "This link and code expire on {expiresAt}.",
};

const ES: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Todos los derechos reservados.",
  welcome_subject: "¡Te damos la bienvenida!",
  welcome_heading: "Te damos la bienvenida a Via Fidei",
  welcome_intro: "Nos alegra acompañarte en este camino de la fe.",
  welcome_required: "Te damos la bienvenida, {name}. Cuenta creada correctamente.",
  welcome_cta: "Abrir Via Fidei",
  welcome_fineprint:
    "Si no creaste esta cuenta, puedes ignorar este correo y la dirección permanecerá sin uso.",
  reset_subject: "Restablecimiento de contraseña",
  reset_heading: "Restablecer tu contraseña de Via Fidei",
  reset_intro: "Recibimos una solicitud para restablecer tu contraseña.",
  reset_body:
    "Usa el enlace seguro a continuación para elegir una nueva contraseña. Este enlace de un solo uso es válido durante 15 minutos.",
  reset_cta: "Restablecer la contraseña de {name}",
  reset_fineprint:
    "Si no solicitaste un restablecimiento, puedes ignorar este correo: tu cuenta permanece sin cambios.",
  verify_subject: "Verificación de correo electrónico",
  verify_heading: "Verifica tu correo",
  verify_intro: "Hola {name}, confirma tu dirección de correo para terminar de crear tu cuenta.",
  verify_body: "Usa el enlace seguro a continuación para verificar tu correo.",
  verify_cta: "Verificar correo",
  verify_fineprint:
    "Este enlace y este código expiran el {expiresAt}. Si no creaste una cuenta, puedes ignorar este correo.",
  verify_select: "Para verificar tu dirección de correo, selecciona «Verificar correo» abajo.",
  code_lead: "O escribe este código en Via Fidei:",
  code_expires: "Este enlace y este código expiran el {expiresAt}.",
};

const FR: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Tous droits réservés.",
  welcome_subject: "Bienvenue !",
  welcome_heading: "Bienvenue sur Via Fidei",
  welcome_intro: "Nous sommes heureux de cheminer avec vous dans la foi.",
  welcome_required: "Bienvenue, {name}. Compte créé avec succès.",
  welcome_cta: "Ouvrir Via Fidei",
  welcome_fineprint:
    "Si vous n'avez pas créé ce compte, vous pouvez ignorer cet e-mail et l'adresse ne sera pas utilisée.",
  reset_subject: "Réinitialisation du mot de passe",
  reset_heading: "Réinitialisez votre mot de passe Via Fidei",
  reset_intro: "Nous avons reçu une demande de réinitialisation de votre mot de passe.",
  reset_body:
    "Utilisez le lien sécurisé ci-dessous pour choisir un nouveau mot de passe. Ce lien à usage unique est valable 15 minutes.",
  reset_cta: "Réinitialiser le mot de passe pour {name}",
  reset_fineprint:
    "Si vous n’avez pas demandé de réinitialisation, vous pouvez ignorer cet e-mail : votre compte reste inchangé.",
  verify_subject: "Vérification de l’adresse e-mail",
  verify_heading: "Vérifiez votre e-mail",
  verify_intro:
    "Bonjour {name}, veuillez confirmer votre adresse e-mail pour finaliser votre compte.",
  verify_body: "Utilisez le lien sécurisé ci-dessous pour vérifier votre e-mail.",
  verify_cta: "Vérifier l’e-mail",
  verify_fineprint:
    "Ce lien et ce code expirent le {expiresAt}. Si vous n'avez pas créé de compte, vous pouvez ignorer cet e-mail.",
  verify_select:
    "Pour vérifier votre adresse e-mail, sélectionnez « Vérifier l’e-mail » ci-dessous.",
  code_lead: "Ou saisissez ce code dans Via Fidei :",
  code_expires: "Ce lien et ce code expirent le {expiresAt}.",
};

const IT: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Tutti i diritti riservati.",
  welcome_subject: "Ti diamo il benvenuto!",
  welcome_heading: "Ti diamo il benvenuto in Via Fidei",
  welcome_intro: "Siamo lieti di camminare con te in questa via della fede.",
  welcome_required: "Ti diamo il benvenuto, {name}. Account creato correttamente.",
  welcome_cta: "Apri Via Fidei",
  welcome_fineprint:
    "Se non hai creato questo account, puoi ignorare questa email e l'indirizzo non verrà usato.",
  reset_subject: "Reimpostazione della password",
  reset_heading: "Reimposta la password di Via Fidei",
  reset_intro: "Abbiamo ricevuto una richiesta di reimpostazione della tua password.",
  reset_body:
    "Usa il link sicuro qui sotto per scegliere una nuova password. Questo link monouso è valido per 15 minuti.",
  reset_cta: "Reimposta la password di {name}",
  reset_fineprint:
    "Se non hai richiesto la reimpostazione, puoi ignorare questa email: il tuo account resta invariato.",
  verify_subject: "Verifica dell'email",
  verify_heading: "Verifica la tua email",
  verify_intro: "Ciao {name}, conferma il tuo indirizzo email per completare l'account.",
  verify_body: "Usa il link sicuro qui sotto per verificare la tua email.",
  verify_cta: "Verifica email",
  verify_fineprint:
    "Questo link e questo codice scadono il {expiresAt}. Se non hai creato un account, puoi ignorare questa email.",
  verify_select: "Per verificare il tuo indirizzo email, seleziona «Verifica email» qui sotto.",
  code_lead: "Oppure inserisci questo codice in Via Fidei:",
  code_expires: "Questo link e questo codice scadono il {expiresAt}.",
};

const DE: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Alle Rechte vorbehalten.",
  welcome_subject: "Willkommen!",
  welcome_heading: "Willkommen bei Via Fidei",
  welcome_intro: "Wir freuen uns, diesen Weg des Glaubens mit Ihnen zu gehen.",
  welcome_required: "Willkommen, {name}. Konto erfolgreich erstellt.",
  welcome_cta: "Via Fidei öffnen",
  welcome_fineprint:
    "Falls Sie dieses Konto nicht erstellt haben, können Sie diese E-Mail ignorieren. Die Adresse bleibt ungenutzt.",
  reset_subject: "Passwort zurücksetzen",
  reset_heading: "Setzen Sie Ihr Via-Fidei-Passwort zurück",
  reset_intro: "Wir haben eine Anfrage zum Zurücksetzen Ihres Passworts erhalten.",
  reset_body:
    "Verwenden Sie den sicheren Link unten, um ein neues Passwort zu wählen. Dieser einmal verwendbare Link ist 15 Minuten gültig.",
  reset_cta: "Passwort für {name} zurücksetzen",
  reset_fineprint:
    "Wenn Sie kein Zurücksetzen angefordert haben, können Sie diese E-Mail ignorieren: Ihr Konto bleibt unverändert.",
  verify_subject: "E-Mail-Bestätigung",
  verify_heading: "E-Mail bestätigen",
  verify_intro:
    "Hallo {name}, bitte bestätigen Sie Ihre E-Mail-Adresse, um Ihr Konto fertigzustellen.",
  verify_body: "Verwenden Sie den sicheren Link unten, um Ihre E-Mail-Adresse zu bestätigen.",
  verify_cta: "E-Mail bestätigen",
  verify_fineprint:
    "Dieser Link und dieser Code laufen am {expiresAt} ab. Falls Sie kein Konto erstellt haben, können Sie diese E-Mail ignorieren.",
  verify_select: "Um Ihre E-Mail-Adresse zu bestätigen, wählen Sie unten „E-Mail bestätigen“.",
  code_lead: "Oder geben Sie diesen Code in Via Fidei ein:",
  code_expires: "Dieser Link und dieser Code laufen am {expiresAt} ab.",
};

const PT: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Todos os direitos reservados.",
  welcome_subject: "Boas-vindas!",
  welcome_heading: "Boas-vindas ao Via Fidei",
  welcome_intro: "Estamos felizes por caminhar com você nesta via da fé.",
  welcome_required: "Boas-vindas, {name}. Conta criada com sucesso.",
  welcome_cta: "Abrir Via Fidei",
  welcome_fineprint:
    "Se você não criou esta conta, pode ignorar este e-mail, e o endereço permanecerá sem uso.",
  reset_subject: "Redefinição de senha",
  reset_heading: "Redefina sua senha do Via Fidei",
  reset_intro: "Recebemos um pedido para redefinir sua senha.",
  reset_body:
    "Use o link seguro abaixo para escolher uma nova senha. Este link de uso único é válido por 15 minutos.",
  reset_cta: "Redefinir a senha de {name}",
  reset_fineprint:
    "Se você não solicitou a redefinição, pode ignorar este e-mail: sua conta permanece inalterada.",
  verify_subject: "Verificação de e-mail",
  verify_heading: "Verifique seu e-mail",
  verify_intro: "Olá {name}, confirme seu endereço de e-mail para concluir sua conta.",
  verify_body: "Use o link seguro abaixo para verificar seu e-mail.",
  verify_cta: "Verificar e-mail",
  verify_fineprint:
    "Este link e este código expiram em {expiresAt}. Se você não criou uma conta, pode ignorar este e-mail.",
  verify_select: "Para verificar seu endereço de e-mail, selecione “Verificar e-mail” abaixo.",
  code_lead: "Ou digite este código no Via Fidei:",
  code_expires: "Este link e este código expiram em {expiresAt}.",
};

const PL: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Wszelkie prawa zastrzeżone.",
  welcome_subject: "Witaj!",
  welcome_heading: "Witaj w Via Fidei",
  welcome_intro: "Cieszymy się, że możemy iść z Tobą tą drogą wiary.",
  welcome_required: "Witaj, {name}. Konto zostało pomyślnie utworzone.",
  welcome_cta: "Otwórz Via Fidei",
  welcome_fineprint:
    "Jeśli to konto nie zostało założone przez Ciebie, możesz zignorować tę wiadomość. Adres pozostanie nieużywany.",
  reset_subject: "Resetowanie hasła",
  reset_heading: "Zresetuj hasło Via Fidei",
  reset_intro: "Otrzymaliśmy prośbę o zresetowanie Twojego hasła.",
  reset_body:
    "Skorzystaj z bezpiecznego linku poniżej, aby wybrać nowe hasło. Ten jednorazowy link jest ważny przez 15 minut.",
  reset_cta: "Zresetuj hasło: {name}",
  reset_fineprint:
    "Jeśli prośba o zresetowanie hasła nie pochodziła od Ciebie, możesz zignorować tę wiadomość. Twoje konto pozostaje bez zmian.",
  verify_subject: "Weryfikacja adresu e-mail",
  verify_heading: "Zweryfikuj e-mail",
  verify_intro: "Cześć {name}, potwierdź swój adres e-mail, aby zakończyć konfigurację konta.",
  verify_body: "Skorzystaj z bezpiecznego linku poniżej, aby zweryfikować e-mail.",
  verify_cta: "Zweryfikuj e-mail",
  verify_fineprint:
    "Ten link i ten kod wygasają {expiresAt}. Jeśli konto nie zostało założone przez Ciebie, możesz zignorować tę wiadomość.",
  verify_select: "Aby zweryfikować swój adres e-mail, wybierz poniżej „Zweryfikuj e-mail”.",
  code_lead: "Albo wpisz ten kod w Via Fidei:",
  code_expires: "Ten link i ten kod wygasają {expiresAt}.",
};

const LA: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Omnia iura reservata.",
  welcome_subject: "Salve!",
  welcome_heading: "Salve in Via Fidei",
  welcome_intro: "Gaudemus tecum hac via fidei ambulare.",
  welcome_required: "Salve, {name}. Ratio feliciter condita est.",
  welcome_cta: "Aperi Via Fidei",
  welcome_fineprint:
    "Si tu hanc rationem non condidisti, hanc epistulam neglegere potes; inscriptio inusitata manebit.",
  reset_subject: "Tesserae renovatio",
  reset_heading: "Tesseram tuam Via Fidei renova",
  reset_intro: "Petitionem accepimus ut tessera tua renovetur.",
  reset_body:
    "Utere tuto nexu infra ut novam tesseram eligas. Hic nexus, semel tantum adhibendus, per 15 minuta valet.",
  reset_cta: "Tesseram pro {name} renova",
  reset_fineprint:
    "Si tesserae renovationem non petisti, hanc epistulam neglegere potes: ratio tua non mutata est.",
  verify_subject: "Inscriptionis electronicae confirmatio",
  verify_heading: "Inscriptionem confirma",
  verify_intro: "Salve {name}, inscriptionem tuam confirma ut rationem perficias.",
  verify_body: "Utere tuto nexu infra ad inscriptionem confirmandam.",
  verify_cta: "Inscriptionem confirma",
  verify_fineprint:
    "Hic nexus et hic codex die {expiresAt} exspirant. Si rationem non condidisti, hanc epistulam neglegere potes.",
  verify_select: "Ut inscriptionem tuam confirmes, infra elige «Inscriptionem confirma».",
  code_lead: "Aut hunc codicem in Via Fidei inscribe:",
  code_expires: "Hic nexus et hic codex die {expiresAt} exspirant.",
};

const TL: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Nakalaan ang lahat ng karapatan.",
  welcome_subject: "Maligayang pagdating!",
  welcome_heading: "Maligayang pagdating sa Via Fidei",
  welcome_intro: "Masaya kaming makasama ka sa landas ng pananampalataya.",
  welcome_required: "Maligayang pagdating, {name}. Matagumpay na nagawa ang account.",
  welcome_cta: "Buksan ang Via Fidei",
  welcome_fineprint:
    "Kung hindi mo ginawa ang account na ito, maaari mong balewalain ang email na ito.",
  reset_subject: "Pag-reset ng Password",
  reset_heading: "I-reset ang iyong password sa Via Fidei",
  reset_intro: "Nakatanggap kami ng kahilingan na i-reset ang iyong password.",
  reset_body:
    "Gamitin ang ligtas na link sa ibaba upang pumili ng bagong password. Isang beses lang magagamit ang link na ito, at may bisa ito sa loob ng 15 minuto.",
  reset_cta: "I-reset ang password para kay {name}",
  reset_fineprint:
    "Kung hindi ka humiling ng reset, maaari mong balewalain ang email na ito. Hindi nagbago ang iyong account.",
  verify_subject: "Pag-verify ng Email",
  verify_heading: "I-verify ang iyong email",
  verify_intro: "Kumusta {name}, kumpirmahin ang iyong email para makumpleto ang iyong account.",
  verify_body: "Gamitin ang ligtas na link sa ibaba upang i-verify ang iyong email.",
  verify_cta: "I-verify ang email",
  verify_fineprint:
    "Mag-e-expire ang link at code na ito sa {expiresAt}. Kung hindi ka gumawa ng account, maaari mong balewalain ang email na ito.",
  verify_select: "Para i-verify ang iyong email address, piliin ang “I-verify ang email” sa ibaba.",
  code_lead: "O ilagay ang code na ito sa Via Fidei:",
  code_expires: "Mag-e-expire ang link at code na ito sa {expiresAt}.",
};

const VI: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. Bảo lưu mọi quyền.",
  welcome_subject: "Chào mừng bạn!",
  welcome_heading: "Chào mừng đến với Via Fidei",
  welcome_intro: "Chúng tôi vui mừng được đồng hành cùng bạn trên hành trình đức tin.",
  welcome_required: "Chào mừng {name}. Tạo tài khoản thành công.",
  welcome_cta: "Mở Via Fidei",
  welcome_fineprint:
    "Nếu bạn không tạo tài khoản này, bạn có thể bỏ qua email này và địa chỉ sẽ không được sử dụng.",
  reset_subject: "Đặt lại mật khẩu",
  reset_heading: "Đặt lại mật khẩu Via Fidei",
  reset_intro: "Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu của bạn.",
  reset_body:
    "Dùng liên kết an toàn bên dưới để chọn mật khẩu mới. Liên kết dùng một lần này có hiệu lực trong 15 phút.",
  reset_cta: "Đặt lại mật khẩu cho {name}",
  reset_fineprint:
    "Nếu bạn không yêu cầu đặt lại mật khẩu, bạn có thể bỏ qua email này. Tài khoản của bạn vẫn giữ nguyên.",
  verify_subject: "Xác minh email",
  verify_heading: "Xác minh email",
  verify_intro: "Chào {name}, vui lòng xác nhận địa chỉ email để hoàn tất tài khoản.",
  verify_body: "Dùng liên kết an toàn bên dưới để xác minh email.",
  verify_cta: "Xác minh email",
  verify_fineprint:
    "Liên kết và mã này hết hạn lúc {expiresAt}. Nếu bạn không tạo tài khoản, bạn có thể bỏ qua email này.",
  verify_select: "Để xác minh địa chỉ email của bạn, hãy chọn “Xác minh email” bên dưới.",
  code_lead: "Hoặc nhập mã này trong Via Fidei:",
  code_expires: "Liên kết và mã này hết hạn lúc {expiresAt}.",
};

const KO: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei. 모든 권리 보유.",
  welcome_subject: "환영합니다!",
  welcome_heading: "Via Fidei에 오신 것을 환영합니다",
  welcome_intro: "신앙의 길에서 함께하게 되어 기쁩니다.",
  welcome_required: "{name}님, 환영합니다. 계정이 성공적으로 생성되었습니다.",
  welcome_cta: "Via Fidei 열기",
  welcome_fineprint: "이 계정을 만들지 않으셨다면 이 이메일을 무시하셔도 됩니다.",
  reset_subject: "비밀번호 재설정",
  reset_heading: "Via Fidei 비밀번호 재설정",
  reset_intro: "비밀번호 재설정 요청을 받았습니다.",
  reset_body:
    "아래의 안전한 링크로 새 비밀번호를 설정하세요. 이 일회용 링크는 15분 동안 유효합니다.",
  reset_cta: "{name}님의 비밀번호 재설정",
  reset_fineprint:
    "비밀번호 재설정을 요청하지 않으셨다면 이 이메일을 무시하셔도 됩니다. 계정은 변경되지 않았습니다.",
  verify_subject: "이메일 인증",
  verify_heading: "이메일 인증",
  verify_intro: "{name}님, 계정을 마무리하려면 이메일 주소를 확인해 주세요.",
  verify_body: "아래의 안전한 링크로 이메일을 인증하세요.",
  verify_cta: "이메일 인증",
  verify_fineprint:
    "이 링크와 코드는 {expiresAt}에 만료됩니다. 계정을 만들지 않으셨다면 이 이메일을 무시하세요.",
  verify_select: "이메일 주소를 인증하려면 아래의 ‘이메일 인증’을 선택하세요.",
  code_lead: "또는 Via Fidei에서 이 코드를 입력하세요:",
  code_expires: "이 링크와 코드는 {expiresAt}에 만료됩니다.",
};

const ZH: EmailDictionary = {
  shared_copyright: "© {year} Via Fidei 版权所有。",
  welcome_subject: "欢迎！",
  welcome_heading: "欢迎来到 Via Fidei",
  welcome_intro: "我们很高兴与您一同踏上这条信仰之路。",
  welcome_required: "欢迎您，{name}。账户创建成功。",
  welcome_cta: "打开 Via Fidei",
  welcome_fineprint: "如果不是您创建的账户，可以忽略此邮件，该地址将保持未使用。",
  reset_subject: "密码重置",
  reset_heading: "重置您的 Via Fidei 密码",
  reset_intro: "我们收到了重置您密码的请求。",
  reset_body: "请使用下面的安全链接设置新密码。此一次性链接在 15 分钟内有效。",
  reset_cta: "为{name}重置密码",
  reset_fineprint: "如果您没有申请重置密码，可以忽略此邮件。您的账户保持不变。",
  verify_subject: "邮箱验证",
  verify_heading: "验证邮箱",
  verify_intro: "{name}，您好，请确认您的电子邮箱地址以完成账户设置。",
  verify_body: "使用下面的安全链接来验证您的邮箱。",
  verify_cta: "验证邮箱",
  verify_fineprint: "此链接和验证码于 {expiresAt} 过期。如果不是您创建的账户，可忽略此邮件。",
  verify_select: "要验证您的电子邮箱地址，请选择下方的“验证邮箱”。",
  code_lead: "或在 Via Fidei 中输入此验证码：",
  code_expires: "此链接和验证码于 {expiresAt} 过期。",
};

/** The words of every language, each set in its language's own punctuation. */
const DICT: Record<EmailLocale, EmailDictionary> = {
  en: typesetAll("en", EN),
  es: typesetAll("es", ES),
  fr: typesetAll("fr", FR),
  it: typesetAll("it", IT),
  de: typesetAll("de", DE),
  pt: typesetAll("pt", PT),
  pl: typesetAll("pl", PL),
  la: typesetAll("la", LA),
  tl: typesetAll("tl", TL),
  vi: typesetAll("vi", VI),
  ko: typesetAll("ko", KO),
  zh: typesetAll("zh", ZH),
};

export function resolveEmailLocale(input: string | null | undefined): EmailLocale {
  return isSupportedLocale(input) ? input : "en";
}

export function translateEmail(locale: EmailLocale): EmailDictionary {
  return DICT[locale] ?? DICT.en;
}

/** The copyright line for a message sent now, in the reader's language. */
export function copyrightNotice(locale: EmailLocale, now: Date = new Date()): string {
  return fill(translateEmail(locale).shared_copyright, { year: now.getUTCFullYear() }, locale);
}
