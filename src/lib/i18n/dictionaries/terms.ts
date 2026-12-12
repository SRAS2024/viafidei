import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words of the Terms & Conditions and Privacy Policy pages, the one control that
 * agrees to them ("I Agree with Terms & Conditions") and the notice of an update (owner,
 * 2026-12-11), in all 12 languages. Kept in one file and merged over each language's
 * dictionary in ./index.
 *
 * A sentence with a link in it is one string, the link's own words in square brackets, so
 * each language puts the link where its grammar does: linkParts (../link-text) takes it
 * apart. The names are the ones the apps use: "Terms & Conditions" and "Privacy Policy".
 * Both pages are the Via Fidei Agreement's own text (docs/legal/via-fidei-agreement.*.md);
 * these are only the words around it.
 *
 * "terms.changed.2026-12-06" is what changed in that version, whose stored summary is
 * English in every language (src/lib/legal/changes.ts); later versions carry their own.
 */
export const TERMS_DICTIONARIES: Record<Locale, Dict> = {
  en: {
    "terms.title": "Terms & Conditions",
    "terms.metaDescription":
      "Via Fidei Terms & Conditions: the terms of use for the website and the apps, and the terms for giving.",
    "terms.includesPrivacy":
      "Agreeing to the Terms & Conditions is also agreeing to the [Privacy Policy].",
    "terms.privacyTitle": "Privacy Policy",
    "terms.privacyMetaDescription":
      "Via Fidei Privacy Policy: what information Via Fidei keeps, why, for how long, who receives it, and your rights.",
    "terms.privacyPart":
      "Agreeing to the [Terms & Conditions] is also agreeing to this Privacy Policy.",
    "terms.check": "I Agree with [Terms & Conditions]",
    "terms.missing": "Check this box to continue.",
    "terms.firstLead": "To keep using your account, please agree to the Terms & Conditions.",
    "terms.updatedTitle": "The Terms & Conditions were updated",
    "terms.changesHeading": "What changed",
    "terms.changed.2026-12-06":
      "Sections 16 and 38 use the exact labels on the way to delete an account (in the apps: Profile, then Account management, then Delete account).",
    "terms.accepted": "You agreed to the Terms & Conditions.",
    "terms.notice.read": "Read the Terms & Conditions",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Terms",
  },
  es: {
    "terms.title": "Términos y condiciones",
    "terms.metaDescription":
      "Términos y condiciones de Via Fidei: las condiciones de uso del sitio web y de las aplicaciones, y las condiciones de los donativos.",
    "terms.includesPrivacy":
      "Al aceptar los Términos y condiciones, aceptas también la [Política de privacidad].",
    "terms.privacyTitle": "Política de privacidad",
    "terms.privacyMetaDescription":
      "Política de privacidad de Via Fidei: qué información conserva Via Fidei, por qué, durante cuánto tiempo, quién la recibe y cuáles son tus derechos.",
    "terms.privacyPart":
      "Al aceptar los [Términos y condiciones], aceptas también esta Política de privacidad.",
    "terms.check": "Acepto los [Términos y condiciones]",
    "terms.missing": "Marca esta casilla para continuar.",
    "terms.firstLead": "Para seguir usando tu cuenta, acepta los Términos y condiciones.",
    "terms.updatedTitle": "Los Términos y condiciones se actualizaron",
    "terms.changesHeading": "Qué cambió",
    "terms.changed.2026-12-06":
      "Las secciones 16 y 38 usan los nombres exactos del camino para eliminar una cuenta (en las aplicaciones: Perfil, luego Gestión de la cuenta, luego Eliminar la cuenta).",
    "terms.accepted": "Aceptaste los Términos y condiciones.",
    "terms.notice.read": "Leer los Términos y condiciones",
    "terms.notice.ok": "Entendido",
    "footer.link.terms": "Términos",
  },
  fr: {
    "terms.title": "Conditions générales",
    "terms.metaDescription":
      "Conditions générales de Via Fidei : les conditions d’utilisation du site et des applications, et les conditions des dons.",
    "terms.includesPrivacy":
      "En acceptant les Conditions générales, vous acceptez aussi la [Politique de confidentialité].",
    "terms.privacyTitle": "Politique de confidentialité",
    "terms.privacyMetaDescription":
      "Politique de confidentialité de Via Fidei : quelles informations Via Fidei conserve, pourquoi, pendant combien de temps, qui les reçoit, et quels sont vos droits.",
    "terms.privacyPart":
      "En acceptant les [Conditions générales], vous acceptez aussi la présente Politique de confidentialité.",
    "terms.check": "J’accepte les [Conditions générales]",
    "terms.missing": "Cochez cette case pour continuer.",
    "terms.firstLead":
      "Pour continuer à utiliser votre compte, veuillez accepter les Conditions générales.",
    "terms.updatedTitle": "Les Conditions générales ont été mises à jour",
    "terms.changesHeading": "Ce qui a changé",
    "terms.changed.2026-12-06":
      "Les sections 16 et 38 emploient les noms exacts du chemin pour supprimer un compte (dans les applications : Profil, puis Gestion du compte, puis Supprimer le compte).",
    "terms.accepted": "Vous avez accepté les Conditions générales.",
    "terms.notice.read": "Lire les Conditions générales",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Conditions",
  },
  it: {
    "terms.title": "Termini e condizioni",
    "terms.metaDescription":
      "Termini e condizioni di Via Fidei: i termini d’uso del sito e delle app e le condizioni per le offerte.",
    "terms.includesPrivacy":
      "Accettando i Termini e condizioni accetti anche l’[Informativa sulla privacy].",
    "terms.privacyTitle": "Informativa sulla privacy",
    "terms.privacyMetaDescription":
      "Informativa sulla privacy di Via Fidei: quali informazioni conserva Via Fidei, perché, per quanto tempo, chi le riceve e quali sono i tuoi diritti.",
    "terms.privacyPart":
      "Accettando i [Termini e condizioni] accetti anche questa Informativa sulla privacy.",
    "terms.check": "Accetto i [Termini e condizioni]",
    "terms.missing": "Seleziona questa casella per continuare.",
    "terms.firstLead": "Per continuare a usare il tuo account, accetta i Termini e condizioni.",
    "terms.updatedTitle": "I Termini e condizioni sono stati aggiornati",
    "terms.changesHeading": "Cosa è cambiato",
    "terms.changed.2026-12-06":
      "Le sezioni 16 e 38 usano i nomi esatti del percorso per eliminare un account (nelle app: Profilo, poi Gestione dell’account, poi Elimina l’account).",
    "terms.accepted": "Hai accettato i Termini e condizioni.",
    "terms.notice.read": "Leggi i Termini e condizioni",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Termini",
  },
  de: {
    "terms.title": "Allgemeine Geschäftsbedingungen",
    "terms.metaDescription":
      "Allgemeine Geschäftsbedingungen von Via Fidei: die Nutzungsbedingungen für Website und Apps und die Bedingungen für Spenden.",
    "terms.includesPrivacy":
      "Mit der Zustimmung zu den Allgemeinen Geschäftsbedingungen stimmen Sie auch der [Datenschutzerklärung] zu.",
    "terms.privacyTitle": "Datenschutzerklärung",
    "terms.privacyMetaDescription":
      "Datenschutzerklärung von Via Fidei: welche Daten Via Fidei speichert, warum, wie lange, wer sie erhält und welche Rechte Sie haben.",
    "terms.privacyPart":
      "Mit der Zustimmung zu den [Allgemeinen Geschäftsbedingungen] stimmen Sie auch dieser Datenschutzerklärung zu.",
    "terms.check": "Ich stimme den [Allgemeinen Geschäftsbedingungen] zu",
    "terms.missing": "Setzen Sie dieses Häkchen, um fortzufahren.",
    "terms.firstLead":
      "Um Ihr Konto weiter zu nutzen, stimmen Sie bitte den Allgemeinen Geschäftsbedingungen zu.",
    "terms.updatedTitle": "Die Allgemeinen Geschäftsbedingungen wurden aktualisiert",
    "terms.changesHeading": "Was sich geändert hat",
    "terms.changed.2026-12-06":
      "Die Abschnitte 16 und 38 verwenden die genauen Bezeichnungen auf dem Weg zum Löschen eines Kontos (in den Apps: Profil, dann Kontoverwaltung, dann Konto löschen).",
    "terms.accepted": "Sie haben den Allgemeinen Geschäftsbedingungen zugestimmt.",
    "terms.notice.read": "Allgemeine Geschäftsbedingungen lesen",
    "terms.notice.ok": "OK",
    "footer.link.terms": "AGB",
  },
  pt: {
    "terms.title": "Termos e Condições",
    "terms.metaDescription":
      "Termos e Condições do Via Fidei: os termos de uso do site e dos aplicativos e os termos das doações.",
    "terms.includesPrivacy":
      "Ao concordar com os Termos e Condições, você também concorda com a [Política de Privacidade].",
    "terms.privacyTitle": "Política de Privacidade",
    "terms.privacyMetaDescription":
      "Política de Privacidade do Via Fidei: quais informações o Via Fidei guarda, por quê, por quanto tempo, quem as recebe e quais são os seus direitos.",
    "terms.privacyPart":
      "Ao concordar com os [Termos e Condições], você também concorda com esta Política de Privacidade.",
    "terms.check": "Concordo com os [Termos e Condições]",
    "terms.missing": "Marque esta caixa para continuar.",
    "terms.firstLead": "Para continuar usando sua conta, concorde com os Termos e Condições.",
    "terms.updatedTitle": "Os Termos e Condições foram atualizados",
    "terms.changesHeading": "O que mudou",
    "terms.changed.2026-12-06":
      "As seções 16 e 38 usam os nomes exatos do caminho para excluir uma conta (nos aplicativos: Perfil, depois Gerenciamento da conta, depois Excluir a conta).",
    "terms.accepted": "Você concordou com os Termos e Condições.",
    "terms.notice.read": "Ler os Termos e Condições",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Termos",
  },
  pl: {
    "terms.title": "Regulamin",
    "terms.metaDescription":
      "Regulamin Via Fidei: warunki korzystania ze strony i aplikacji oraz zasady darowizn.",
    "terms.includesPrivacy": "Akceptując Regulamin, akceptujesz także [Politykę prywatności].",
    "terms.privacyTitle": "Polityka prywatności",
    "terms.privacyMetaDescription":
      "Polityka prywatności Via Fidei: jakie dane przechowuje Via Fidei, dlaczego, jak długo, kto je otrzymuje i jakie masz prawa.",
    "terms.privacyPart": "Akceptując [Regulamin], akceptujesz także tę Politykę prywatności.",
    "terms.check": "Akceptuję [Regulamin]",
    "terms.missing": "Zaznacz to pole, aby kontynuować.",
    "terms.firstLead": "Aby dalej korzystać z konta, zaakceptuj Regulamin.",
    "terms.updatedTitle": "Regulamin został zaktualizowany",
    "terms.changesHeading": "Co się zmieniło",
    "terms.changed.2026-12-06":
      "Punkty 16 i 38 podają dokładne nazwy na drodze do usunięcia konta (w aplikacjach: Profil, następnie Zarządzanie kontem, następnie Usuń konto).",
    "terms.accepted": "Regulamin został zaakceptowany.",
    "terms.notice.read": "Przeczytaj Regulamin",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Regulamin",
  },
  la: {
    "terms.title": "Leges et condiciones",
    "terms.metaDescription":
      "Leges et condiciones Via Fidei: condiciones usus situs et applicationum, et condiciones donorum.",
    "terms.includesPrivacy":
      "Legibus et condicionibus assentiendo, [rationi secreti tuendi] quoque assentiris.",
    "terms.privacyTitle": "Ratio secreti tuendi",
    "terms.privacyMetaDescription":
      "Ratio secreti tuendi Via Fidei: quas notitias Via Fidei servet, cur, quamdiu, quis eas accipiat et quae sint iura tua.",
    "terms.privacyPart":
      "[Legibus et condicionibus] assentiendo, huic quoque rationi secreti tuendi assentiris.",
    "terms.check": "[Legibus et condicionibus] assentior",
    "terms.missing": "Nota hoc quadratum ut pergas.",
    "terms.firstLead": "Ut ratione tua uti pergas, Legibus et condicionibus assentire.",
    "terms.updatedTitle": "Leges et condiciones renovatae sunt",
    "terms.changesHeading": "Quid mutatum sit",
    "terms.changed.2026-12-06":
      "Sectiones 16 et 38 ipsis nominibus utuntur in via ad rationem delendam (in applicationibus: Pagina tua, deinde Rationis administratio, deinde Rationem dele).",
    "terms.accepted": "Assensus tuus servatus est.",
    "terms.notice.read": "Perlege Leges et condiciones",
    "terms.notice.ok": "Intellexi",
    "footer.link.terms": "Leges",
  },
  tl: {
    "terms.title": "Mga Tuntunin at Kundisyon",
    "terms.metaDescription":
      "Mga Tuntunin at Kundisyon ng Via Fidei: ang mga tuntunin ng paggamit ng website at mga app, at ang mga tuntunin sa pagbibigay ng handog.",
    "terms.includesPrivacy":
      "Ang pagsang-ayon sa Mga Tuntunin at Kundisyon ay pagsang-ayon din sa [Patakaran sa Privacy].",
    "terms.privacyTitle": "Patakaran sa Privacy",
    "terms.privacyMetaDescription":
      "Patakaran sa Privacy ng Via Fidei: anong impormasyon ang itinatago ng Via Fidei, bakit, gaano katagal, sino ang tumatanggap nito, at ano ang iyong mga karapatan.",
    "terms.privacyPart":
      "Ang pagsang-ayon sa [Mga Tuntunin at Kundisyon] ay pagsang-ayon din sa Patakarang ito sa Privacy.",
    "terms.check": "Sumasang-ayon ako sa [Mga Tuntunin at Kundisyon]",
    "terms.missing": "Lagyan ng tsek ang kahong ito upang magpatuloy.",
    "terms.firstLead":
      "Upang patuloy na magamit ang iyong account, sumang-ayon sa Mga Tuntunin at Kundisyon.",
    "terms.updatedTitle": "Na-update ang Mga Tuntunin at Kundisyon",
    "terms.changesHeading": "Ano ang nagbago",
    "terms.changed.2026-12-06":
      "Ginagamit ng mga seksiyon 16 at 38 ang eksaktong mga pangalan sa pagbura ng account (sa mga app: Profile, pagkatapos ay Pamamahala ng account, pagkatapos ay Burahin ang account).",
    "terms.accepted": "Sumang-ayon ka sa Mga Tuntunin at Kundisyon.",
    "terms.notice.read": "Basahin ang Mga Tuntunin at Kundisyon",
    "terms.notice.ok": "OK",
    "footer.link.terms": "Mga Tuntunin",
  },
  vi: {
    "terms.title": "Điều khoản và Điều kiện",
    "terms.metaDescription":
      "Điều khoản và Điều kiện của Via Fidei: điều khoản sử dụng trang web và các ứng dụng, cùng các điều khoản về việc dâng tặng.",
    "terms.includesPrivacy":
      "Khi đồng ý với Điều khoản và Điều kiện, bạn cũng đồng ý với [Chính sách quyền riêng tư].",
    "terms.privacyTitle": "Chính sách quyền riêng tư",
    "terms.privacyMetaDescription":
      "Chính sách quyền riêng tư của Via Fidei: Via Fidei lưu giữ thông tin nào, vì sao, trong bao lâu, ai nhận thông tin đó và bạn có những quyền gì.",
    "terms.privacyPart":
      "Khi đồng ý với [Điều khoản và Điều kiện], bạn cũng đồng ý với Chính sách quyền riêng tư này.",
    "terms.check": "Tôi đồng ý với [Điều khoản và Điều kiện]",
    "terms.missing": "Hãy đánh dấu ô này để tiếp tục.",
    "terms.firstLead":
      "Để tiếp tục dùng tài khoản của bạn, vui lòng đồng ý với Điều khoản và Điều kiện.",
    "terms.updatedTitle": "Điều khoản và Điều kiện đã được cập nhật",
    "terms.changesHeading": "Những gì đã thay đổi",
    "terms.changed.2026-12-06":
      "Mục 16 và mục 38 dùng đúng tên các bước để xóa tài khoản (trong ứng dụng: Hồ sơ, rồi Quản lý tài khoản, rồi Xóa tài khoản).",
    "terms.accepted": "Bạn đã đồng ý với Điều khoản và Điều kiện.",
    "terms.notice.read": "Đọc Điều khoản và Điều kiện",
    "terms.notice.ok": "Đã hiểu",
    "footer.link.terms": "Điều khoản",
  },
  ko: {
    "terms.title": "약관",
    "terms.metaDescription": "Via Fidei 약관: 웹사이트와 앱의 이용 조건과 후원 조건.",
    "terms.includesPrivacy": "약관에 동의하면 [개인정보 처리방침]에도 동의하게 됩니다.",
    "terms.privacyTitle": "개인정보 처리방침",
    "terms.privacyMetaDescription":
      "Via Fidei 개인정보 처리방침: Via Fidei가 어떤 정보를 왜, 얼마 동안 보관하는지, 누가 받는지, 회원님에게 어떤 권리가 있는지 설명합니다.",
    "terms.privacyPart": "[약관]에 동의하면 이 개인정보 처리방침에도 동의하게 됩니다.",
    "terms.check": "[약관]에 동의합니다",
    "terms.missing": "계속하려면 이 확인란을 선택하세요.",
    "terms.firstLead": "계정을 계속 사용하려면 약관에 동의해 주세요.",
    "terms.updatedTitle": "약관이 변경되었습니다",
    "terms.changesHeading": "변경된 내용",
    "terms.changed.2026-12-06":
      "제16조와 제38조에 계정을 삭제하는 경로의 정확한 이름을 적었습니다(앱에서는 프로필, 계정 관리, 계정 삭제 순).",
    "terms.accepted": "약관에 동의했습니다.",
    "terms.notice.read": "약관 읽기",
    "terms.notice.ok": "확인",
    "footer.link.terms": "약관",
  },
  zh: {
    "terms.title": "条款和条件",
    "terms.metaDescription": "Via Fidei 条款和条件：网站和应用的使用条款，以及奉献条款。",
    "terms.includesPrivacy": "同意条款和条件，即表示您也同意[隐私政策]。",
    "terms.privacyTitle": "隐私政策",
    "terms.privacyMetaDescription":
      "Via Fidei 隐私政策：Via Fidei 保存哪些信息、为何保存、保存多久、由谁接收，以及您的权利。",
    "terms.privacyPart": "同意[条款和条件]，即表示您也同意本隐私政策。",
    "terms.check": "我同意[条款和条件]",
    "terms.missing": "请勾选此复选框以继续。",
    "terms.firstLead": "请同意条款和条件，以继续使用您的账户。",
    "terms.updatedTitle": "条款和条件已更新",
    "terms.changesHeading": "变更内容",
    "terms.changed.2026-12-06":
      "第 16 条和第 38 条使用了删除账户步骤的确切名称（在应用中依次为“个人资料”、“账户管理”、“删除账户”）。",
    "terms.accepted": "您已同意条款和条件。",
    "terms.notice.read": "阅读条款和条件",
    "terms.notice.ok": "知道了",
    "footer.link.terms": "条款",
  },
};
