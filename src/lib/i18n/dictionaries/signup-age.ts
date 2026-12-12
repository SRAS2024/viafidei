import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The age question at sign-up (owner, 2026-12-04; Via Fidei Agreement section 4): the month
 * and year of birth, the refusal under 13, and the parent's or guardian's box for 13 to 17,
 * in all twelve site languages. Kept in one file and merged over each locale in ./index.ts,
 * so other lanes' edits to the locale files never conflict with these. The apps take the
 * same words through their site-dictionary sync (`site:auth.birthDate.*`, `site:auth.age.*`).
 *
 * The question is neutral: nothing says what age is needed until an answer is refused.
 * `{min}` is 13 and `{adult}` 18 (src/lib/auth/age-gate.ts). The parent's box names the
 * Terms & Conditions as the one agreement control below it does (./terms).
 */
export const SIGNUP_AGE_STRINGS: Record<Locale, Dict> = {
  en: {
    "auth.birthDate.legend": "Month and year of birth",
    "auth.birthDate.hint": "Used only to confirm your age. It is not saved.",
    "auth.birthDate.month": "Month",
    "auth.birthDate.chooseMonth": "Choose a month",
    "auth.birthDate.year": "Year",
    "auth.birthDate.invalid": "Choose the month, and type the year you were born in four digits.",
    "auth.age.tooYoung":
      "Via Fidei accounts are for people {min} and older. You can still use Via Fidei without an account.",
    "auth.age.parentNeeded":
      "Because you are under {adult}, a parent or guardian must agree too. Check the box below.",
    "auth.age.parentConsent":
      "My parent or guardian has reviewed the Terms & Conditions and agrees to them with me.",
    "auth.age.parentMissing": "Check the box to confirm that your parent or guardian agrees.",
  },
  es: {
    "auth.birthDate.legend": "Mes y año de nacimiento",
    "auth.birthDate.hint": "Solo se usa para confirmar tu edad. No se guarda.",
    "auth.birthDate.month": "Mes",
    "auth.birthDate.chooseMonth": "Elige un mes",
    "auth.birthDate.year": "Año",
    "auth.birthDate.invalid": "Elige el mes y escribe el año en que naciste con cuatro cifras.",
    "auth.age.tooYoung":
      "Las cuentas de Via Fidei son para personas de {min} años o más. Puedes seguir usando Via Fidei sin una cuenta.",
    "auth.age.parentNeeded":
      "Como tienes menos de {adult} años, uno de tus padres o tu tutor también debe estar de acuerdo. Marca la casilla de abajo.",
    "auth.age.parentConsent":
      "Uno de mis padres o mi tutor ha revisado los Términos y condiciones y los acepta conmigo.",
    "auth.age.parentMissing":
      "Marca la casilla para confirmar que uno de tus padres o tu tutor está de acuerdo.",
  },
  fr: {
    "auth.birthDate.legend": "Mois et année de naissance",
    "auth.birthDate.hint":
      "Ces informations servent uniquement à confirmer votre âge et ne sont pas enregistrées.",
    "auth.birthDate.month": "Mois",
    "auth.birthDate.chooseMonth": "Choisissez un mois",
    "auth.birthDate.year": "Année",
    "auth.birthDate.invalid":
      "Choisissez le mois et saisissez votre année de naissance en quatre chiffres.",
    "auth.age.tooYoung":
      "Les comptes Via Fidei sont réservés aux personnes de {min} ans et plus. Vous pouvez tout de même utiliser Via Fidei sans compte.",
    "auth.age.parentNeeded":
      "Comme vous avez moins de {adult} ans, un parent ou un tuteur doit aussi donner son accord. Cochez la case ci-dessous.",
    "auth.age.parentConsent":
      "Mon parent ou mon tuteur a examiné les Conditions générales et les accepte avec moi.",
    "auth.age.parentMissing":
      "Cochez la case pour confirmer que votre parent ou votre tuteur est d’accord.",
  },
  it: {
    "auth.birthDate.legend": "Mese e anno di nascita",
    "auth.birthDate.hint": "Servono solo a confermare la tua età e non vengono salvati.",
    "auth.birthDate.month": "Mese",
    "auth.birthDate.chooseMonth": "Scegli un mese",
    "auth.birthDate.year": "Anno",
    "auth.birthDate.invalid": "Scegli il mese e scrivi l’anno di nascita con quattro cifre.",
    "auth.age.tooYoung":
      "Gli account Via Fidei sono per persone dai {min} anni in su. Puoi comunque usare Via Fidei senza un account.",
    "auth.age.parentNeeded":
      "Poiché hai meno di {adult} anni, anche un genitore o un tutore deve essere d’accordo. Seleziona la casella qui sotto.",
    "auth.age.parentConsent":
      "Un mio genitore o il mio tutore ha esaminato i Termini e condizioni e li accetta insieme a me.",
    "auth.age.parentMissing":
      "Seleziona la casella per confermare che un tuo genitore o il tuo tutore è d’accordo.",
  },
  de: {
    "auth.birthDate.legend": "Geburtsmonat und -jahr",
    "auth.birthDate.hint": "Wird nur zur Bestätigung Ihres Alters verwendet und nicht gespeichert.",
    "auth.birthDate.month": "Monat",
    "auth.birthDate.chooseMonth": "Monat auswählen",
    "auth.birthDate.year": "Jahr",
    "auth.birthDate.invalid":
      "Wählen Sie den Monat und geben Sie Ihr Geburtsjahr mit vier Ziffern ein.",
    "auth.age.tooYoung":
      "Via-Fidei-Konten sind für Personen ab {min} Jahren. Sie können Via Fidei auch ohne Konto nutzen.",
    "auth.age.parentNeeded":
      "Da Sie jünger als {adult} Jahre sind, muss auch ein Elternteil oder Erziehungsberechtigter zustimmen. Setzen Sie unten das Häkchen.",
    "auth.age.parentConsent":
      "Ein Elternteil oder mein Erziehungsberechtigter hat die Allgemeinen Geschäftsbedingungen geprüft und stimmt ihnen gemeinsam mit mir zu.",
    "auth.age.parentMissing":
      "Setzen Sie das Häkchen, um zu bestätigen, dass ein Elternteil oder Ihr Erziehungsberechtigter zustimmt.",
  },
  pt: {
    "auth.birthDate.legend": "Mês e ano de nascimento",
    "auth.birthDate.hint": "Usados apenas para confirmar sua idade. Não são salvos.",
    "auth.birthDate.month": "Mês",
    "auth.birthDate.chooseMonth": "Escolha um mês",
    "auth.birthDate.year": "Ano",
    "auth.birthDate.invalid":
      "Escolha o mês e digite o ano em que você nasceu, com quatro dígitos.",
    "auth.age.tooYoung":
      "As contas do Via Fidei são para pessoas com {min} anos ou mais. Você ainda pode usar o Via Fidei sem uma conta.",
    "auth.age.parentNeeded":
      "Como você tem menos de {adult} anos, um dos seus pais ou o seu responsável também precisa concordar. Marque a caixa abaixo.",
    "auth.age.parentConsent":
      "Um dos meus pais ou o meu responsável leu os Termos e Condições e os aceita comigo.",
    "auth.age.parentMissing":
      "Marque a caixa para confirmar que um dos seus pais ou o seu responsável concorda.",
  },
  pl: {
    "auth.birthDate.legend": "Miesiąc i rok urodzenia",
    "auth.birthDate.hint": "Służą wyłącznie do potwierdzenia Twojego wieku i nie są zapisywane.",
    "auth.birthDate.month": "Miesiąc",
    "auth.birthDate.chooseMonth": "Wybierz miesiąc",
    "auth.birthDate.year": "Rok",
    "auth.birthDate.invalid": "Wybierz miesiąc i wpisz rok urodzenia czterema cyframi.",
    "auth.age.tooYoung":
      "Konta Via Fidei są przeznaczone dla osób, które ukończyły {min} lat. Nadal możesz korzystać z Via Fidei bez konta.",
    "auth.age.parentNeeded":
      "Ponieważ masz mniej niż {adult} lat, zgodę musi wyrazić także rodzic lub opiekun. Zaznacz pole poniżej.",
    "auth.age.parentConsent":
      "Mój rodzic lub opiekun zapoznał się z Regulaminem i akceptuje go razem ze mną.",
    "auth.age.parentMissing":
      "Zaznacz pole, aby potwierdzić, że Twój rodzic lub opiekun wyraża zgodę.",
  },
  la: {
    "auth.birthDate.legend": "Mensis et annus nativitatis",
    "auth.birthDate.hint": "Tantum ad aetatem tuam confirmandam adhibentur, nec servantur.",
    "auth.birthDate.month": "Mensis",
    "auth.birthDate.chooseMonth": "Elige mensem",
    "auth.birthDate.year": "Annus",
    "auth.birthDate.invalid": "Elige mensem et annum nativitatis quattuor cifris scribe.",
    "auth.age.tooYoung":
      "Rationes Via Fidei iis sunt qui {min} annos aut plures nati sunt. Via Fidei tamen sine ratione uti potes.",
    "auth.age.parentNeeded":
      "Quia minor es {adult} annis, parens quoque vel tutor assentiri debet. Nota quadratum infra.",
    "auth.age.parentConsent":
      "Parens vel tutor meus Leges et condiciones perlegit et eis mecum assentitur.",
    "auth.age.parentMissing": "Nota quadratum ut confirmes parentem vel tutorem tuum assentiri.",
  },
  tl: {
    "auth.birthDate.legend": "Buwan at taon ng kapanganakan",
    "auth.birthDate.hint":
      "Ginagamit lamang ito upang kumpirmahin ang iyong edad, at hindi ito itinatago.",
    "auth.birthDate.month": "Buwan",
    "auth.birthDate.chooseMonth": "Pumili ng buwan",
    "auth.birthDate.year": "Taon",
    "auth.birthDate.invalid":
      "Piliin ang buwan at i-type ang taon ng iyong kapanganakan sa apat na numero.",
    "auth.age.tooYoung":
      "Ang mga account ng Via Fidei ay para lamang sa mga {min} taong gulang pataas. Maaari mo pa ring gamitin ang Via Fidei nang walang account.",
    "auth.age.parentNeeded":
      "Dahil wala ka pang {adult} taong gulang, kailangan ding sumang-ayon ng isang magulang o tagapag-alaga. Lagyan ng tsek ang kahon sa ibaba.",
    "auth.age.parentConsent":
      "Sinuri ng aking magulang o tagapag-alaga ang Mga Tuntunin at Kundisyon at sumasang-ayon siya sa mga ito kasama ko.",
    "auth.age.parentMissing":
      "Lagyan ng tsek ang kahon upang kumpirmahin na sumasang-ayon ang iyong magulang o tagapag-alaga.",
  },
  vi: {
    "auth.birthDate.legend": "Tháng và năm sinh",
    "auth.birthDate.hint": "Chỉ dùng để xác nhận tuổi của bạn và không được lưu lại.",
    "auth.birthDate.month": "Tháng",
    "auth.birthDate.chooseMonth": "Chọn tháng",
    "auth.birthDate.year": "Năm",
    "auth.birthDate.invalid": "Hãy chọn tháng và nhập năm sinh gồm bốn chữ số.",
    "auth.age.tooYoung":
      "Tài khoản Via Fidei dành cho người từ {min} tuổi trở lên. Bạn vẫn có thể dùng Via Fidei mà không cần tài khoản.",
    "auth.age.parentNeeded":
      "Vì bạn chưa đủ {adult} tuổi, cha mẹ hoặc người giám hộ cũng phải đồng ý. Hãy đánh dấu ô bên dưới.",
    "auth.age.parentConsent":
      "Cha mẹ hoặc người giám hộ của tôi đã xem xét Điều khoản và Điều kiện và cùng tôi đồng ý với các điều khoản này.",
    "auth.age.parentMissing":
      "Hãy đánh dấu ô để xác nhận rằng cha mẹ hoặc người giám hộ của bạn đồng ý.",
  },
  ko: {
    "auth.birthDate.legend": "출생 연월",
    "auth.birthDate.hint": "나이를 확인하는 데에만 사용되며 저장되지 않습니다.",
    "auth.birthDate.month": "월",
    "auth.birthDate.chooseMonth": "월 선택",
    "auth.birthDate.year": "연도",
    "auth.birthDate.invalid": "월을 선택하고 태어난 연도를 네 자리 숫자로 입력하세요.",
    "auth.age.tooYoung":
      "Via Fidei 계정은 {min}세 이상만 만들 수 있습니다. 계정 없이도 Via Fidei를 계속 이용할 수 있습니다.",
    "auth.age.parentNeeded":
      "{adult}세 미만이므로 부모 또는 보호자의 동의도 필요합니다. 아래 확인란을 선택하세요.",
    "auth.age.parentConsent": "부모 또는 보호자가 약관을 검토했으며 저와 함께 이에 동의합니다.",
    "auth.age.parentMissing": "부모 또는 보호자가 동의했음을 확인하려면 확인란을 선택하세요.",
  },
  zh: {
    "auth.birthDate.legend": "出生年月",
    "auth.birthDate.hint": "仅用于确认您的年龄，不会保存。",
    "auth.birthDate.month": "月份",
    "auth.birthDate.chooseMonth": "选择月份",
    "auth.birthDate.year": "年份",
    "auth.birthDate.invalid": "请选择月份，并用四位数字输入出生年份。",
    "auth.age.tooYoung":
      "Via Fidei 账户仅供 {min} 岁及以上人士使用。您仍可以在没有账户的情况下使用 Via Fidei。",
    "auth.age.parentNeeded": "由于您未满 {adult} 岁，还需要父母或监护人同意。请勾选下方的复选框。",
    "auth.age.parentConsent": "我的父母或监护人已审阅条款和条件，并与我一起同意。",
    "auth.age.parentMissing": "请勾选复选框，确认您的父母或监护人同意。",
  },
};
