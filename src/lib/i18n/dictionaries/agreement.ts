import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * The words around the Via Fidei Agreement (the acceptance screen, the sign-up boxes,
 * the /agreement and /privacy pages, the footer link), in all 12 languages, merged over
 * each language's dictionary in ./index.
 *
 * The Agreement itself has its own text in every language
 * (docs/legal/via-fidei-agreement.<locale>.md); these are only the screen's words, and
 * every language says that the English text governs. A person should review both.
 */

const en: Dict = {
  "give.agreement.before": "By giving, you agree to the ",
  "give.agreement.link": "Via Fidei Agreement (opens in a new tab)",
  "give.agreement.after":
    ", including Part 3 (Giving) and the arbitration agreement in section 21.",
  "agreement.title": "Via Fidei Agreement",
  "agreement.metaDescription":
    "The Via Fidei Agreement: the Terms of Use, the Privacy Policy and the terms for giving.",
  "agreement.lead":
    "Please read and accept the Via Fidei Agreement to continue. It includes the Terms of Use, the Privacy Policy and the terms for giving.",
  "agreement.leadApp":
    "Please read and accept the Via Fidei Agreement to continue. It includes the Terms of Use and the Privacy Policy.",
  "agreement.interstitialLead":
    "Via Fidei now has one agreement for its website and apps. Please read and accept it to keep using your account.",
  "agreement.keyPoints": "The points that matter most",
  "agreement.point.arbitration":
    "Disputes are settled by individual arbitration, not in court, and class actions are waived. You can opt out within 30 days by emailing support@averentium.com (section 21).",
  "agreement.point.notOfficial":
    "Via Fidei is not an official Church publication. Confirm Mass times and parish details with your parish.",
  "agreement.point.gifts":
    "Gifts go to Averentium LLC, are not tax-deductible, and are final except for errors or fraud.",
  "agreement.point.notSold": "Your information is not sold and there is no advertising.",
  "agreement.point.illegalUse":
    "Illegal use, such as hacking, bots, scraping or fraud, ends your access without warning.",
  "agreement.read": "Read the Via Fidei Agreement",
  "agreement.readNewTab": "Read the Via Fidei Agreement (opens in a new tab)",
  "agreement.acceptNewTab": "Accept the Via Fidei Agreement (opens in a new tab)",
  "agreement.check.agreement":
    "I agree to the Via Fidei Agreement, including the arbitration agreement and class action waiver in section 21, and I acknowledge its Privacy Policy.",
  "agreement.check.faith":
    "I consent to Via Fidei keeping the favorites, journal entries, goals and milestones I save, which may show my faith, as the Privacy Policy describes. I can withdraw this by deleting them or my account.",
  "agreement.englishGoverns": "The English text of the Agreement governs.",
  "agreement.englishShown":
    "The Agreement is shown in English until a reviewed translation is ready.",
  "agreement.missing": "Check the boxes to continue.",
  "agreement.submit": "Agree and continue",
  "agreement.accepting": "Saving your acceptance…",
  "agreement.accepted": "Agreement accepted.",
  "agreement.logOut": "Log out",
  "agreement.deleteInstead": "Delete my account instead",
  "agreement.outdated":
    "The Agreement was updated while this page was open. Please read it again and accept it.",
  "agreement.failed": "Your acceptance could not be saved. Please try again.",
  "agreement.version": "Version {version}. Effective {date}.",
  "agreement.contents": "Contents",
  "agreement.privacyPart": "This is Part 2 of the Via Fidei Agreement.",
  "agreement.readWhole": "Read the whole Agreement",
  "agreement.backToContents": "Back to contents",
  "agreement.readEnglish": "Read the English text, which governs",
  "agreement.readTranslation": "Read the translation in your language",
  "footer.link.agreement": "Agreement",
  // Under Part 3 (Giving) in the apps' full text, folded closed (owner, 2026-12-04).
  "agreement.websiteOnlyNote": "Applies only to gifts made on the website",
};

const es: Dict = {
  "give.agreement.before": "Al dar, aceptas el ",
  "give.agreement.link": "Acuerdo de Via Fidei (se abre en una pestaña nueva)",
  "give.agreement.after":
    ", incluidas la Parte 3 (Donativos) y el acuerdo de arbitraje de la sección 21.",
  "agreement.title": "Acuerdo de Via Fidei",
  "agreement.metaDescription":
    "El Acuerdo de Via Fidei: las Condiciones de uso, la Política de privacidad y las condiciones de los donativos.",
  "agreement.lead":
    "Lee y acepta el Acuerdo de Via Fidei para continuar. Incluye las Condiciones de uso, la Política de privacidad y las condiciones de los donativos.",
  "agreement.leadApp":
    "Lee y acepta el Acuerdo de Via Fidei para continuar. Incluye las Condiciones de uso y la Política de privacidad.",
  "agreement.interstitialLead":
    "Via Fidei tiene ahora un único acuerdo para su sitio web y sus aplicaciones. Léelo y acéptalo para seguir usando tu cuenta.",
  "agreement.keyPoints": "Los puntos más importantes",
  "agreement.point.arbitration":
    "Las controversias se resuelven mediante arbitraje individual, no ante los tribunales, y se renuncia a las demandas colectivas. Puedes excluirte en un plazo de 30 días escribiendo a support@averentium.com (sección 21).",
  "agreement.point.notOfficial":
    "Via Fidei no es una publicación oficial de la Iglesia. Confirma los horarios de misa y los datos de la parroquia con tu parroquia.",
  "agreement.point.gifts":
    "Los donativos son para Averentium LLC, no son deducibles de impuestos y son definitivos salvo error o fraude.",
  "agreement.point.notSold": "Tu información no se vende y no hay publicidad.",
  "agreement.point.illegalUse":
    "El uso ilegal, como el hackeo, los bots, la extracción de datos o el fraude, pone fin a tu acceso sin aviso.",
  "agreement.read": "Leer el Acuerdo de Via Fidei",
  "agreement.readNewTab": "Leer el Acuerdo de Via Fidei (se abre en una pestaña nueva)",
  "agreement.acceptNewTab": "Aceptar el Acuerdo de Via Fidei (se abre en una pestaña nueva)",
  "agreement.check.agreement":
    "Acepto el Acuerdo de Via Fidei, incluidos el acuerdo de arbitraje y la renuncia a demandas colectivas de la sección 21, y reconozco su Política de privacidad.",
  "agreement.check.faith":
    "Doy mi consentimiento para que Via Fidei guarde los favoritos, las entradas del diario, las metas y los hitos que guardo, que pueden mostrar mi fe, como describe la Política de privacidad. Puedo retirarlo eliminándolos o eliminando mi cuenta.",
  "agreement.englishGoverns": "Prevalece el texto en inglés del Acuerdo.",
  "agreement.englishShown":
    "El Acuerdo se muestra en inglés hasta que haya una traducción revisada.",
  "agreement.missing": "Marca las casillas para continuar.",
  "agreement.submit": "Aceptar y continuar",
  "agreement.accepting": "Guardando tu aceptación…",
  "agreement.accepted": "Acuerdo aceptado.",
  "agreement.logOut": "Cerrar sesión",
  "agreement.deleteInstead": "Prefiero eliminar mi cuenta",
  "agreement.outdated":
    "El Acuerdo se actualizó mientras esta página estaba abierta. Léelo de nuevo y acéptalo.",
  "agreement.failed": "No se pudo guardar tu aceptación. Inténtalo de nuevo.",
  "agreement.version": "Versión {version}. En vigor desde el {date}.",
  "agreement.contents": "Contenido",
  "agreement.privacyPart": "Esta es la Parte 2 del Acuerdo de Via Fidei.",
  "agreement.readWhole": "Leer el Acuerdo completo",
  "agreement.backToContents": "Volver al contenido",
  "agreement.readEnglish": "Leer el texto en inglés, que prevalece",
  "agreement.readTranslation": "Leer la traducción en tu idioma",
  "footer.link.agreement": "Acuerdo",
  "agreement.websiteOnlyNote": "Se aplica solo a los donativos hechos en el sitio web",
};

const fr: Dict = {
  "give.agreement.before": "En donnant, vous acceptez l’",
  "give.agreement.link": "Accord Via Fidei (s’ouvre dans un nouvel onglet)",
  "give.agreement.after":
    ", y compris la Partie 3 (Dons) et la convention d’arbitrage de la section 21.",
  "agreement.title": "Accord Via Fidei",
  "agreement.metaDescription":
    "L’Accord Via Fidei : les Conditions d’utilisation, la Politique de confidentialité et les conditions des dons.",
  "agreement.lead":
    "Veuillez lire et accepter l’Accord Via Fidei pour continuer. Il comprend les Conditions d’utilisation, la Politique de confidentialité et les conditions des dons.",
  "agreement.leadApp":
    "Veuillez lire et accepter l’Accord Via Fidei pour continuer. Il comprend les Conditions d’utilisation et la Politique de confidentialité.",
  "agreement.interstitialLead":
    "Via Fidei a désormais un seul accord pour son site et ses applications. Veuillez le lire et l’accepter pour continuer à utiliser votre compte.",
  "agreement.keyPoints": "Les points les plus importants",
  "agreement.point.arbitration":
    "Les litiges sont réglés par un arbitrage individuel, et non devant les tribunaux, et les actions collectives sont exclues. Vous pouvez y renoncer dans les 30 jours en écrivant à support@averentium.com (section 21).",
  "agreement.point.notOfficial":
    "Via Fidei n’est pas une publication officielle de l’Église. Vérifiez les horaires des messes et les informations de la paroisse auprès de votre paroisse.",
  "agreement.point.gifts":
    "Les dons vont à Averentium LLC, ne sont pas déductibles des impôts et sont définitifs, sauf erreur ou fraude.",
  "agreement.point.notSold": "Vos informations ne sont pas vendues et il n’y a pas de publicité.",
  "agreement.point.illegalUse":
    "Un usage illégal, comme le piratage, les robots, l’extraction de données ou la fraude, met fin à votre accès sans préavis.",
  "agreement.read": "Lire l’Accord Via Fidei",
  "agreement.readNewTab": "Lire l’Accord Via Fidei (s’ouvre dans un nouvel onglet)",
  "agreement.acceptNewTab": "Accepter l’Accord Via Fidei (s’ouvre dans un nouvel onglet)",
  "agreement.check.agreement":
    "J’accepte l’Accord Via Fidei, y compris la convention d’arbitrage et la renonciation aux actions collectives de la section 21, et je prends acte de sa Politique de confidentialité.",
  "agreement.check.faith":
    "Je consens à ce que Via Fidei conserve les favoris, les entrées de journal, les objectifs et les étapes que j’enregistre, qui peuvent révéler ma foi, comme le décrit la Politique de confidentialité. Je peux retirer ce consentement en les supprimant ou en supprimant mon compte.",
  "agreement.englishGoverns": "Le texte anglais de l’Accord fait foi.",
  "agreement.englishShown":
    "L’Accord est présenté en anglais jusqu’à ce qu’une traduction révisée soit prête.",
  "agreement.missing": "Cochez les cases pour continuer.",
  "agreement.submit": "Accepter et continuer",
  "agreement.accepting": "Enregistrement de votre acceptation…",
  "agreement.accepted": "Accord accepté.",
  "agreement.logOut": "Se déconnecter",
  "agreement.deleteInstead": "Supprimer plutôt mon compte",
  "agreement.outdated":
    "L’Accord a été mis à jour pendant que cette page était ouverte. Veuillez le relire et l’accepter.",
  "agreement.failed": "Votre acceptation n’a pas pu être enregistrée. Veuillez réessayer.",
  "agreement.version": "Version {version}. En vigueur le {date}.",
  "agreement.contents": "Sommaire",
  "agreement.privacyPart": "Ceci est la Partie 2 de l’Accord Via Fidei.",
  "agreement.readWhole": "Lire l’Accord en entier",
  "agreement.backToContents": "Retour au sommaire",
  "agreement.readEnglish": "Lire le texte anglais, qui fait foi",
  "agreement.readTranslation": "Lire la traduction dans votre langue",
  "footer.link.agreement": "Accord",
  "agreement.websiteOnlyNote": "S’applique uniquement aux dons faits sur le site web",
};

const it: Dict = {
  "give.agreement.before": "Donando, accetti l’",
  "give.agreement.link": "Accordo Via Fidei (si apre in una nuova scheda)",
  "give.agreement.after":
    ", compresi la Parte 3 (Offerte) e l’accordo di arbitrato della sezione 21.",
  "agreement.title": "Accordo Via Fidei",
  "agreement.metaDescription":
    "L’Accordo Via Fidei: i Termini d’uso, l’Informativa sulla privacy e le condizioni per le offerte.",
  "agreement.lead":
    "Leggi e accetta l’Accordo Via Fidei per continuare. Comprende i Termini d’uso, l’Informativa sulla privacy e le condizioni per le offerte.",
  "agreement.leadApp":
    "Leggi e accetta l’Accordo Via Fidei per continuare. Comprende i Termini d’uso e l’Informativa sulla privacy.",
  "agreement.interstitialLead":
    "Via Fidei ha ora un unico accordo per il sito e le app. Leggilo e accettalo per continuare a usare il tuo account.",
  "agreement.keyPoints": "I punti più importanti",
  "agreement.point.arbitration":
    "Le controversie si risolvono con un arbitrato individuale, non in tribunale, e si rinuncia alle azioni collettive. Puoi rinunciarvi entro 30 giorni scrivendo a support@averentium.com (sezione 21).",
  "agreement.point.notOfficial":
    "Via Fidei non è una pubblicazione ufficiale della Chiesa. Verifica gli orari delle Messe e i dati della parrocchia con la tua parrocchia.",
  "agreement.point.gifts":
    "Le offerte vanno ad Averentium LLC, non sono fiscalmente deducibili e sono definitive salvo errori o frodi.",
  "agreement.point.notSold": "Le tue informazioni non vengono vendute e non c’è pubblicità.",
  "agreement.point.illegalUse":
    "Un uso illecito, come hacking, bot, estrazione di dati o frode, pone fine al tuo accesso senza preavviso.",
  "agreement.read": "Leggi l’Accordo Via Fidei",
  "agreement.readNewTab": "Leggi l’Accordo Via Fidei (si apre in una nuova scheda)",
  "agreement.acceptNewTab": "Accetta l’Accordo Via Fidei (si apre in una nuova scheda)",
  "agreement.check.agreement":
    "Accetto l’Accordo Via Fidei, compresi l’accordo di arbitrato e la rinuncia alle azioni collettive della sezione 21, e prendo atto della sua Informativa sulla privacy.",
  "agreement.check.faith":
    "Acconsento che Via Fidei conservi i preferiti, le pagine del diario, gli obiettivi e le tappe che salvo, che possono rivelare la mia fede, come descrive l’Informativa sulla privacy. Posso revocare il consenso eliminandoli o eliminando il mio account.",
  "agreement.englishGoverns": "Fa fede il testo inglese dell’Accordo.",
  "agreement.englishShown":
    "L’Accordo è mostrato in inglese finché non sarà pronta una traduzione rivista.",
  "agreement.missing": "Seleziona le caselle per continuare.",
  "agreement.submit": "Accetta e continua",
  "agreement.accepting": "Salvataggio dell’accettazione…",
  "agreement.accepted": "Accordo accettato.",
  "agreement.logOut": "Esci",
  "agreement.deleteInstead": "Preferisco eliminare il mio account",
  "agreement.outdated":
    "L’Accordo è stato aggiornato mentre questa pagina era aperta. Leggilo di nuovo e accettalo.",
  "agreement.failed": "Non è stato possibile salvare l’accettazione. Riprova.",
  "agreement.version": "Versione {version}. In vigore dal {date}.",
  "agreement.contents": "Indice",
  "agreement.privacyPart": "Questa è la Parte 2 dell’Accordo Via Fidei.",
  "agreement.readWhole": "Leggi l’intero Accordo",
  "agreement.backToContents": "Torna all’indice",
  "agreement.readEnglish": "Leggi il testo inglese, che fa fede",
  "agreement.readTranslation": "Leggi la traduzione nella tua lingua",
  "footer.link.agreement": "Accordo",
  "agreement.websiteOnlyNote": "Si applica solo alle offerte fatte sul sito web",
};

const de: Dict = {
  "give.agreement.before": "Mit Ihrer Spende stimmen Sie der ",
  "give.agreement.link": "Via-Fidei-Vereinbarung (öffnet sich in einem neuen Tab)",
  "give.agreement.after":
    " zu, einschließlich Teil 3 (Spenden) und der Schiedsvereinbarung in Abschnitt 21.",
  "agreement.title": "Via-Fidei-Vereinbarung",
  "agreement.metaDescription":
    "Die Via-Fidei-Vereinbarung: Nutzungsbedingungen, Datenschutzerklärung und Bedingungen für Spenden.",
  "agreement.lead":
    "Bitte lesen und akzeptieren Sie die Via-Fidei-Vereinbarung, um fortzufahren. Sie umfasst die Nutzungsbedingungen, die Datenschutzerklärung und die Bedingungen für Spenden.",
  "agreement.leadApp":
    "Bitte lesen und akzeptieren Sie die Via-Fidei-Vereinbarung, um fortzufahren. Sie umfasst die Nutzungsbedingungen und die Datenschutzerklärung.",
  "agreement.interstitialLead":
    "Via Fidei hat jetzt eine einzige Vereinbarung für Website und Apps. Bitte lesen und akzeptieren Sie sie, um Ihr Konto weiter zu nutzen.",
  "agreement.keyPoints": "Die wichtigsten Punkte",
  "agreement.point.arbitration":
    "Streitigkeiten werden durch Einzelschiedsverfahren beigelegt, nicht vor Gericht, und auf Sammelklagen wird verzichtet. Sie können innerhalb von 30 Tagen per E-Mail an support@averentium.com widersprechen (Abschnitt 21).",
  "agreement.point.notOfficial":
    "Via Fidei ist keine offizielle Veröffentlichung der Kirche. Bestätigen Sie Messzeiten und Angaben zur Pfarrei bei Ihrer Pfarrei.",
  "agreement.point.gifts":
    "Spenden gehen an Averentium LLC, sind nicht steuerlich absetzbar und endgültig, außer bei Fehlern oder Betrug.",
  "agreement.point.notSold": "Ihre Daten werden nicht verkauft, und es gibt keine Werbung.",
  "agreement.point.illegalUse":
    "Rechtswidrige Nutzung wie Hacking, Bots, Scraping oder Betrug beendet Ihren Zugang ohne Vorwarnung.",
  "agreement.read": "Via-Fidei-Vereinbarung lesen",
  "agreement.readNewTab": "Via-Fidei-Vereinbarung lesen (öffnet sich in einem neuen Tab)",
  "agreement.acceptNewTab": "Via-Fidei-Vereinbarung annehmen (öffnet sich in einem neuen Tab)",
  "agreement.check.agreement":
    "Ich stimme der Via-Fidei-Vereinbarung zu, einschließlich der Schiedsvereinbarung und des Verzichts auf Sammelklagen in Abschnitt 21, und nehme ihre Datenschutzerklärung zur Kenntnis.",
  "agreement.check.faith":
    "Ich willige ein, dass Via Fidei die Favoriten, Tagebucheinträge, Ziele und Meilensteine aufbewahrt, die ich speichere und die meinen Glauben erkennen lassen können, wie es die Datenschutzerklärung beschreibt. Ich kann dies widerrufen, indem ich sie oder mein Konto lösche.",
  "agreement.englishGoverns": "Maßgeblich ist der englische Text der Vereinbarung.",
  "agreement.englishShown":
    "Die Vereinbarung wird auf Englisch angezeigt, bis eine geprüfte Übersetzung vorliegt.",
  "agreement.missing": "Setzen Sie die Häkchen, um fortzufahren.",
  "agreement.submit": "Zustimmen und fortfahren",
  "agreement.accepting": "Ihre Zustimmung wird gespeichert …",
  "agreement.accepted": "Vereinbarung akzeptiert.",
  "agreement.logOut": "Abmelden",
  "agreement.deleteInstead": "Stattdessen mein Konto löschen",
  "agreement.outdated":
    "Die Vereinbarung wurde aktualisiert, während diese Seite geöffnet war. Bitte lesen Sie sie erneut und stimmen Sie zu.",
  "agreement.failed":
    "Ihre Zustimmung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
  "agreement.version": "Version {version}. Gültig ab {date}.",
  "agreement.contents": "Inhalt",
  "agreement.privacyPart": "Dies ist Teil 2 der Via-Fidei-Vereinbarung.",
  "agreement.readWhole": "Die ganze Vereinbarung lesen",
  "agreement.backToContents": "Zurück zum Inhalt",
  "agreement.readEnglish": "Den maßgeblichen englischen Text lesen",
  "agreement.readTranslation": "Die Übersetzung in Ihrer Sprache lesen",
  "footer.link.agreement": "Vereinbarung",
  "agreement.websiteOnlyNote": "Gilt nur für Spenden über die Website",
};

const pt: Dict = {
  "give.agreement.before": "Ao doar, você concorda com o ",
  "give.agreement.link": "Acordo Via Fidei (abre em uma nova aba)",
  "give.agreement.after":
    ", incluindo a Parte 3 (Doações) e a convenção de arbitragem da seção 21.",
  "agreement.title": "Acordo Via Fidei",
  "agreement.metaDescription":
    "O Acordo Via Fidei: os Termos de Uso, a Política de Privacidade e os termos das doações.",
  "agreement.lead":
    "Leia e aceite o Acordo Via Fidei para continuar. Ele inclui os Termos de Uso, a Política de Privacidade e os termos das doações.",
  "agreement.leadApp":
    "Leia e aceite o Acordo Via Fidei para continuar. Ele inclui os Termos de Uso e a Política de Privacidade.",
  "agreement.interstitialLead":
    "O Via Fidei agora tem um único acordo para o site e os aplicativos. Leia e aceite-o para continuar usando sua conta.",
  "agreement.keyPoints": "Os pontos mais importantes",
  "agreement.point.arbitration":
    "As disputas são resolvidas por arbitragem individual, não nos tribunais, e há renúncia a ações coletivas. Você pode recusar em até 30 dias escrevendo para support@averentium.com (seção 21).",
  "agreement.point.notOfficial":
    "O Via Fidei não é uma publicação oficial da Igreja. Confirme os horários das missas e os dados da paróquia com a sua paróquia.",
  "agreement.point.gifts":
    "As doações vão para a Averentium LLC, não são dedutíveis de impostos e são definitivas, salvo erro ou fraude.",
  "agreement.point.notSold": "Suas informações não são vendidas e não há publicidade.",
  "agreement.point.illegalUse":
    "O uso ilegal, como invasão, bots, raspagem de dados ou fraude, encerra seu acesso sem aviso.",
  "agreement.read": "Ler o Acordo Via Fidei",
  "agreement.readNewTab": "Ler o Acordo Via Fidei (abre em uma nova aba)",
  "agreement.acceptNewTab": "Aceitar o Acordo Via Fidei (abre em uma nova aba)",
  "agreement.check.agreement":
    "Concordo com o Acordo Via Fidei, incluindo a convenção de arbitragem e a renúncia a ações coletivas da seção 21, e reconheço sua Política de Privacidade.",
  "agreement.check.faith":
    "Consinto que o Via Fidei guarde os favoritos, as entradas do diário, as metas e os marcos que eu salvar, que podem mostrar a minha fé, como descreve a Política de Privacidade. Posso retirar esse consentimento excluindo-os ou excluindo minha conta.",
  "agreement.englishGoverns": "Prevalece o texto em inglês do Acordo.",
  "agreement.englishShown": "O Acordo é exibido em inglês até que haja uma tradução revisada.",
  "agreement.missing": "Marque as caixas para continuar.",
  "agreement.submit": "Concordar e continuar",
  "agreement.accepting": "Salvando sua aceitação…",
  "agreement.accepted": "Acordo aceito.",
  "agreement.logOut": "Sair",
  "agreement.deleteInstead": "Prefiro excluir minha conta",
  "agreement.outdated":
    "O Acordo foi atualizado enquanto esta página estava aberta. Leia-o novamente e aceite-o.",
  "agreement.failed": "Não foi possível salvar sua aceitação. Tente novamente.",
  "agreement.version": "Versão {version}. Em vigor a partir de {date}.",
  "agreement.contents": "Sumário",
  "agreement.privacyPart": "Esta é a Parte 2 do Acordo Via Fidei.",
  "agreement.readWhole": "Ler o Acordo completo",
  "agreement.backToContents": "Voltar ao sumário",
  "agreement.readEnglish": "Ler o texto em inglês, que prevalece",
  "agreement.readTranslation": "Ler a tradução no seu idioma",
  "footer.link.agreement": "Acordo",
  "agreement.websiteOnlyNote": "Aplica-se apenas às doações feitas no site",
};

const pl: Dict = {
  "give.agreement.before": "Przekazując darowiznę, akceptujesz ",
  "give.agreement.link": "Umowę Via Fidei (otwiera się w nowej karcie)",
  "give.agreement.after": ", w tym Część 3 (Darowizny) i zapis na sąd polubowny z punktu 21.",
  "agreement.title": "Umowa Via Fidei",
  "agreement.metaDescription":
    "Umowa Via Fidei: Warunki korzystania, Polityka prywatności i zasady darowizn.",
  "agreement.lead":
    "Aby kontynuować, przeczytaj i zaakceptuj Umowę Via Fidei. Obejmuje ona Warunki korzystania, Politykę prywatności i zasady darowizn.",
  "agreement.leadApp":
    "Aby kontynuować, przeczytaj i zaakceptuj Umowę Via Fidei. Obejmuje ona Warunki korzystania i Politykę prywatności.",
  "agreement.interstitialLead":
    "Via Fidei ma teraz jedną umowę dla strony i aplikacji. Przeczytaj ją i zaakceptuj, aby dalej korzystać z konta.",
  "agreement.keyPoints": "Najważniejsze punkty",
  "agreement.point.arbitration":
    "Spory rozstrzyga się w indywidualnym arbitrażu, a nie w sądzie, z wyłączeniem pozwów zbiorowych. Możesz z tego zrezygnować w ciągu 30 dni, pisząc na support@averentium.com (punkt 21).",
  "agreement.point.notOfficial":
    "Via Fidei nie jest oficjalną publikacją Kościoła. Godziny Mszy i dane parafii potwierdź w swojej parafii.",
  "agreement.point.gifts":
    "Darowizny trafiają do Averentium LLC, nie podlegają odliczeniu od podatku i są ostateczne, chyba że doszło do błędu lub oszustwa.",
  "agreement.point.notSold": "Twoje dane nie są sprzedawane i nie ma reklam.",
  "agreement.point.illegalUse":
    "Niezgodne z prawem użycie, takie jak włamania, boty, pobieranie danych lub oszustwo, kończy Twój dostęp bez ostrzeżenia.",
  "agreement.read": "Przeczytaj Umowę Via Fidei",
  "agreement.readNewTab": "Przeczytaj Umowę Via Fidei (otwiera się w nowej karcie)",
  "agreement.acceptNewTab": "Zaakceptuj Umowę Via Fidei (otwiera się w nowej karcie)",
  "agreement.check.agreement":
    "Akceptuję Umowę Via Fidei, w tym zapis na sąd polubowny i zrzeczenie się pozwów zbiorowych z punktu 21, oraz przyjmuję do wiadomości jej Politykę prywatności.",
  "agreement.check.faith":
    "Wyrażam zgodę, aby Via Fidei przechowywała zapisane przeze mnie ulubione, wpisy w dzienniku, cele i kamienie milowe, które mogą świadczyć o mojej wierze, zgodnie z Polityką prywatności. Mogę ją wycofać, usuwając je lub moje konto.",
  "agreement.englishGoverns": "Wiążący jest angielski tekst Umowy.",
  "agreement.englishShown":
    "Umowa jest wyświetlana po angielsku, dopóki nie powstanie sprawdzone tłumaczenie.",
  "agreement.missing": "Zaznacz pola, aby kontynuować.",
  "agreement.submit": "Akceptuję i kontynuuję",
  "agreement.accepting": "Zapisywanie akceptacji…",
  "agreement.accepted": "Umowa zaakceptowana.",
  "agreement.logOut": "Wyloguj się",
  "agreement.deleteInstead": "Zamiast tego usuń moje konto",
  "agreement.outdated":
    "Umowa została zaktualizowana, gdy ta strona była otwarta. Przeczytaj ją ponownie i zaakceptuj.",
  "agreement.failed": "Nie udało się zapisać akceptacji. Spróbuj ponownie.",
  "agreement.version": "Wersja {version}. Obowiązuje od {date}.",
  "agreement.contents": "Spis treści",
  "agreement.privacyPart": "To jest Część 2 Umowy Via Fidei.",
  "agreement.readWhole": "Przeczytaj całą Umowę",
  "agreement.backToContents": "Wróć do spisu treści",
  "agreement.readEnglish": "Przeczytaj wiążący tekst angielski",
  "agreement.readTranslation": "Przeczytaj tłumaczenie w swoim języku",
  "footer.link.agreement": "Umowa",
  "agreement.websiteOnlyNote": "Dotyczy tylko darowizn przekazanych na stronie internetowej",
};

const la: Dict = {
  "give.agreement.before": "Dando, assentiris ",
  "give.agreement.link": "Pacto Via Fidei (in nova tabula aperitur)",
  "give.agreement.after": ", una cum Parte 3 (Dona) et pacto arbitrii in sectione 21.",
  "agreement.title": "Pactum Via Fidei",
  "agreement.metaDescription":
    "Pactum Via Fidei: condiciones usus, ratio secreti servandi et condiciones donorum.",
  "agreement.lead":
    "Lege, quaesumus, et accipe Pactum Via Fidei ut pergas. Continet condiciones usus, rationem secreti servandi et condiciones donorum.",
  "agreement.leadApp":
    "Lege, quaesumus, et accipe Pactum Via Fidei ut pergas. Continet condiciones usus et rationem secreti servandi.",
  "agreement.interstitialLead":
    "Via Fidei nunc unum pactum habet pro situ et applicationibus. Lege et accipe, ut ratione tua uti pergas.",
  "agreement.keyPoints": "Quae maxime refert",
  "agreement.point.arbitration":
    "Controversiae arbitrio singulari, non in iudicio, dirimuntur, et actionibus collectivis renuntiatur. Intra triginta dies recusare potes scribendo ad support@averentium.com (sectio 21).",
  "agreement.point.notOfficial":
    "Via Fidei non est editio officialis Ecclesiae. Horas Missarum et notitias paroeciae apud paroeciam tuam confirma.",
  "agreement.point.gifts":
    "Dona Averentium LLC dantur, a tributis deduci non possunt et rata sunt, nisi errore aut fraude.",
  "agreement.point.notSold": "Notitiae tuae non venduntur, neque ulla praeconia ostenduntur.",
  "agreement.point.illegalUse":
    "Usus illicitus, ut irruptio, machinae automatae, extractio datorum aut fraus, aditum tuum sine monitione finit.",
  "agreement.read": "Lege Pactum Via Fidei",
  "agreement.readNewTab": "Lege Pactum Via Fidei (in nova tabula aperitur)",
  "agreement.acceptNewTab": "Accipe Pactum Via Fidei (in nova tabula aperitur)",
  "agreement.check.agreement":
    "Pacto Via Fidei assentior, una cum pacto arbitrii et renuntiatione actionum collectivarum in sectione 21, et rationem eius secreti servandi agnosco.",
  "agreement.check.faith":
    "Consentio ut Via Fidei servet quae ut praedilecta, in diario, ut proposita et ut gradus servo, quae fidem meam ostendere possunt, sicut ratio secreti servandi describit. Consensum revocare possum ea vel rationem meam delendo.",
  "agreement.englishGoverns": "Textus Anglicus Pacti valet.",
  "agreement.englishShown": "Pactum Anglice ostenditur, donec versio recognita parata sit.",
  "agreement.missing": "Nota quadrata ut pergas.",
  "agreement.submit": "Assentior et pergo",
  "agreement.accepting": "Assensus tuus servatur…",
  "agreement.accepted": "Pactum acceptum.",
  "agreement.logOut": "Exi",
  "agreement.deleteInstead": "Potius rationem meam dele",
  "agreement.outdated": "Pactum renovatum est dum haec pagina aperta erat. Iterum lege et accipe.",
  "agreement.failed": "Assensus tuus servari non potuit. Iterum conare.",
  "agreement.version": "Versio {version}. Valet ab {date}.",
  "agreement.contents": "Index",
  "agreement.privacyPart": "Haec est Pars 2 Pacti Via Fidei.",
  "agreement.readWhole": "Lege totum Pactum",
  "agreement.backToContents": "Ad indicem redi",
  "agreement.readEnglish": "Lege textum Anglicum, qui valet",
  "agreement.readTranslation": "Lege versionem in lingua tua",
  "footer.link.agreement": "Pactum",
  "agreement.websiteOnlyNote": "Ad sola dona in situ interretiali data pertinet",
};

const tl: Dict = {
  "give.agreement.before": "Sa pagbibigay, sumasang-ayon ka sa ",
  "give.agreement.link": "Kasunduan ng Via Fidei (bubukas sa bagong tab)",
  "give.agreement.after":
    ", kasama ang Bahagi 3 (Pagbibigay) at ang kasunduan sa arbitrasyon sa seksiyon 21.",
  "agreement.title": "Kasunduan ng Via Fidei",
  "agreement.metaDescription":
    "Ang Kasunduan ng Via Fidei: ang Mga Tuntunin ng Paggamit, ang Patakaran sa Privacy at ang mga tuntunin sa pagbibigay ng handog.",
  "agreement.lead":
    "Pakibasa at tanggapin ang Kasunduan ng Via Fidei upang magpatuloy. Kasama rito ang Mga Tuntunin ng Paggamit, ang Patakaran sa Privacy at ang mga tuntunin sa pagbibigay ng handog.",
  "agreement.leadApp":
    "Pakibasa at tanggapin ang Kasunduan ng Via Fidei upang magpatuloy. Kasama rito ang Mga Tuntunin ng Paggamit at ang Patakaran sa Privacy.",
  "agreement.interstitialLead":
    "May iisang kasunduan na ngayon ang Via Fidei para sa website at mga app nito. Pakibasa at tanggapin ito upang patuloy na magamit ang iyong account.",
  "agreement.keyPoints": "Ang pinakamahahalagang punto",
  "agreement.point.arbitration":
    "Inaayos ang mga alitan sa pamamagitan ng indibidwal na arbitrasyon, hindi sa korte, at isinusuko ang mga class action. Maaari kang umayaw sa loob ng 30 araw sa pag-email sa support@averentium.com (seksiyon 21).",
  "agreement.point.notOfficial":
    "Ang Via Fidei ay hindi opisyal na publikasyon ng Simbahan. Kumpirmahin sa iyong parokya ang oras ng Misa at mga detalye ng parokya.",
  "agreement.point.gifts":
    "Ang mga handog ay napupunta sa Averentium LLC, hindi maibabawas sa buwis, at pinal maliban kung may pagkakamali o pandaraya.",
  "agreement.point.notSold": "Hindi ibinebenta ang iyong impormasyon at walang patalastas.",
  "agreement.point.illegalUse":
    "Ang ilegal na paggamit, gaya ng hacking, bot, scraping o pandaraya, ay nagtatapos sa iyong access nang walang babala.",
  "agreement.read": "Basahin ang Kasunduan ng Via Fidei",
  "agreement.readNewTab": "Basahin ang Kasunduan ng Via Fidei (bubukas sa bagong tab)",
  "agreement.acceptNewTab": "Tanggapin ang Kasunduan ng Via Fidei (bubukas sa bagong tab)",
  "agreement.check.agreement":
    "Sumasang-ayon ako sa Kasunduan ng Via Fidei, kasama ang kasunduan sa arbitrasyon at ang pagsuko ng class action sa seksiyon 21, at kinikilala ko ang Patakaran nito sa Privacy.",
  "agreement.check.faith":
    "Pumapayag akong itago ng Via Fidei ang mga paborito, tala sa journal, layunin at milestone na sine-save ko, na maaaring magpakita ng aking pananampalataya, ayon sa Patakaran sa Privacy. Maaari ko itong bawiin sa pagbura sa mga iyon o sa aking account.",
  "agreement.englishGoverns": "Ang tekstong Ingles ng Kasunduan ang masusunod.",
  "agreement.englishShown":
    "Ipinapakita ang Kasunduan sa Ingles hanggang may handa nang nasuring salin.",
  "agreement.missing": "Lagyan ng tsek ang mga kahon upang magpatuloy.",
  "agreement.submit": "Sumang-ayon at magpatuloy",
  "agreement.accepting": "Sine-save ang iyong pagtanggap…",
  "agreement.accepted": "Tinanggap ang Kasunduan.",
  "agreement.logOut": "Mag-log out",
  "agreement.deleteInstead": "Burahin na lang ang aking account",
  "agreement.outdated":
    "Na-update ang Kasunduan habang bukas ang pahinang ito. Pakibasa itong muli at tanggapin.",
  "agreement.failed": "Hindi ma-save ang iyong pagtanggap. Pakisubukang muli.",
  "agreement.version": "Bersiyon {version}. May bisa mula {date}.",
  "agreement.contents": "Mga nilalaman",
  "agreement.privacyPart": "Ito ang Bahagi 2 ng Kasunduan ng Via Fidei.",
  "agreement.readWhole": "Basahin ang buong Kasunduan",
  "agreement.backToContents": "Bumalik sa mga nilalaman",
  "agreement.readEnglish": "Basahin ang tekstong Ingles, na siyang masusunod",
  "agreement.readTranslation": "Basahin ang salin sa iyong wika",
  "footer.link.agreement": "Kasunduan",
  "agreement.websiteOnlyNote": "Para lamang sa mga handog na ibinigay sa website",
};

const vi: Dict = {
  "give.agreement.before": "Khi dâng tặng, bạn đồng ý với ",
  "give.agreement.link": "Thỏa thuận Via Fidei (mở trong thẻ mới)",
  "give.agreement.after": ", bao gồm Phần 3 (Dâng tặng) và thỏa thuận trọng tài ở mục 21.",
  "agreement.title": "Thỏa thuận Via Fidei",
  "agreement.metaDescription":
    "Thỏa thuận Via Fidei: Điều khoản sử dụng, Chính sách quyền riêng tư và các điều khoản về việc dâng tặng.",
  "agreement.lead":
    "Vui lòng đọc và chấp nhận Thỏa thuận Via Fidei để tiếp tục. Thỏa thuận gồm Điều khoản sử dụng, Chính sách quyền riêng tư và các điều khoản về việc dâng tặng.",
  "agreement.leadApp":
    "Vui lòng đọc và chấp nhận Thỏa thuận Via Fidei để tiếp tục. Thỏa thuận gồm Điều khoản sử dụng và Chính sách quyền riêng tư.",
  "agreement.interstitialLead":
    "Via Fidei nay có một thỏa thuận chung cho trang web và các ứng dụng. Vui lòng đọc và chấp nhận để tiếp tục dùng tài khoản của bạn.",
  "agreement.keyPoints": "Những điểm quan trọng nhất",
  "agreement.point.arbitration":
    "Tranh chấp được giải quyết bằng trọng tài cá nhân, không ra tòa, và từ bỏ quyền khởi kiện tập thể. Bạn có thể từ chối trong vòng 30 ngày bằng cách gửi email tới support@averentium.com (mục 21).",
  "agreement.point.notOfficial":
    "Via Fidei không phải là ấn phẩm chính thức của Giáo hội. Hãy xác nhận giờ lễ và thông tin giáo xứ với giáo xứ của bạn.",
  "agreement.point.gifts":
    "Tiền dâng tặng thuộc về Averentium LLC, không được khấu trừ thuế và không hoàn lại, trừ khi có nhầm lẫn hoặc gian lận.",
  "agreement.point.notSold": "Thông tin của bạn không bị bán và không có quảng cáo.",
  "agreement.point.illegalUse":
    "Sử dụng trái phép, như xâm nhập, dùng bot, thu thập dữ liệu tự động hoặc gian lận, sẽ chấm dứt quyền truy cập của bạn mà không báo trước.",
  "agreement.read": "Đọc Thỏa thuận Via Fidei",
  "agreement.readNewTab": "Đọc Thỏa thuận Via Fidei (mở trong thẻ mới)",
  "agreement.acceptNewTab": "Chấp nhận Thỏa thuận Via Fidei (mở trong thẻ mới)",
  "agreement.check.agreement":
    "Tôi đồng ý với Thỏa thuận Via Fidei, bao gồm thỏa thuận trọng tài và việc từ bỏ khởi kiện tập thể ở mục 21, và tôi xác nhận Chính sách quyền riêng tư của thỏa thuận.",
  "agreement.check.faith":
    "Tôi đồng ý để Via Fidei lưu giữ các mục yêu thích, bài nhật ký, mục tiêu và cột mốc tôi lưu, vốn có thể cho thấy đức tin của tôi, như Chính sách quyền riêng tư mô tả. Tôi có thể rút lại bằng cách xóa chúng hoặc xóa tài khoản.",
  "agreement.englishGoverns": "Văn bản tiếng Anh của Thỏa thuận có giá trị quyết định.",
  "agreement.englishShown":
    "Thỏa thuận được hiển thị bằng tiếng Anh cho đến khi có bản dịch đã được rà soát.",
  "agreement.missing": "Hãy đánh dấu các ô để tiếp tục.",
  "agreement.submit": "Đồng ý và tiếp tục",
  "agreement.accepting": "Đang lưu sự chấp nhận của bạn…",
  "agreement.accepted": "Đã chấp nhận Thỏa thuận.",
  "agreement.logOut": "Đăng xuất",
  "agreement.deleteInstead": "Thay vào đó, xóa tài khoản của tôi",
  "agreement.outdated":
    "Thỏa thuận đã được cập nhật trong khi trang này đang mở. Vui lòng đọc lại và chấp nhận.",
  "agreement.failed": "Không thể lưu sự chấp nhận của bạn. Vui lòng thử lại.",
  "agreement.version": "Phiên bản {version}. Có hiệu lực từ {date}.",
  "agreement.contents": "Mục lục",
  "agreement.privacyPart": "Đây là Phần 2 của Thỏa thuận Via Fidei.",
  "agreement.readWhole": "Đọc toàn bộ Thỏa thuận",
  "agreement.backToContents": "Trở về mục lục",
  "agreement.readEnglish": "Đọc văn bản tiếng Anh, là văn bản có giá trị quyết định",
  "agreement.readTranslation": "Đọc bản dịch bằng ngôn ngữ của bạn",
  "footer.link.agreement": "Thỏa thuận",
  "agreement.websiteOnlyNote": "Chỉ áp dụng cho các khoản dâng tặng thực hiện trên trang web",
};

const ko: Dict = {
  "give.agreement.before": "후원하면 ",
  "give.agreement.link": "Via Fidei 약관(새 탭에서 열림)",
  "give.agreement.after":
    "에 동의하게 되며, 여기에는 제3부(후원)와 제21조의 중재 합의가 포함됩니다.",
  "agreement.title": "Via Fidei 약관",
  "agreement.metaDescription": "Via Fidei 약관: 이용약관, 개인정보 처리방침, 후원 조건.",
  "agreement.lead":
    "계속하려면 Via Fidei 약관을 읽고 동의해 주세요. 이용약관, 개인정보 처리방침, 후원 조건이 포함되어 있습니다.",
  "agreement.leadApp":
    "계속하려면 Via Fidei 약관을 읽고 동의해 주세요. 이용약관과 개인정보 처리방침이 포함되어 있습니다.",
  "agreement.interstitialLead":
    "Via Fidei는 이제 웹사이트와 앱에 하나의 약관을 둡니다. 계정을 계속 사용하려면 읽고 동의해 주세요.",
  "agreement.keyPoints": "가장 중요한 내용",
  "agreement.point.arbitration":
    "분쟁은 법원이 아닌 개별 중재로 해결하며 집단소송은 포기합니다. 30일 안에 support@averentium.com으로 이메일을 보내 이를 거부할 수 있습니다(제21조).",
  "agreement.point.notOfficial":
    "Via Fidei는 교회의 공식 간행물이 아닙니다. 미사 시간과 본당 정보는 본당에 확인하세요.",
  "agreement.point.gifts":
    "후원금은 Averentium LLC에 전달되며 세금 공제 대상이 아니고, 오류나 사기가 아닌 한 환불되지 않습니다.",
  "agreement.point.notSold": "회원님의 정보는 판매되지 않으며 광고도 없습니다.",
  "agreement.point.illegalUse":
    "해킹, 봇, 스크래핑, 사기 같은 불법 이용은 경고 없이 이용을 중단시킵니다.",
  "agreement.read": "Via Fidei 약관 읽기",
  "agreement.readNewTab": "Via Fidei 약관 읽기(새 탭에서 열림)",
  "agreement.acceptNewTab": "Via Fidei 약관 동의하기(새 탭에서 열림)",
  "agreement.check.agreement":
    "제21조의 중재 합의와 집단소송 포기를 포함한 Via Fidei 약관에 동의하며, 그 개인정보 처리방침을 확인했습니다.",
  "agreement.check.faith":
    "개인정보 처리방침에 따라, 제 신앙이 드러날 수 있는 즐겨찾기, 일기, 목표, 이정표를 Via Fidei가 보관하는 데 동의합니다. 이 항목들이나 계정을 삭제하여 동의를 철회할 수 있습니다.",
  "agreement.englishGoverns": "약관은 영어 원문이 우선합니다.",
  "agreement.englishShown": "검토된 번역이 준비될 때까지 약관은 영어로 표시됩니다.",
  "agreement.missing": "계속하려면 확인란을 선택하세요.",
  "agreement.submit": "동의하고 계속",
  "agreement.accepting": "동의를 저장하는 중…",
  "agreement.accepted": "약관에 동의했습니다.",
  "agreement.logOut": "로그아웃",
  "agreement.deleteInstead": "대신 계정 삭제",
  "agreement.outdated":
    "이 페이지가 열려 있는 동안 약관이 변경되었습니다. 다시 읽고 동의해 주세요.",
  "agreement.failed": "동의를 저장하지 못했습니다. 다시 시도해 주세요.",
  "agreement.version": "버전 {version}. 시행일 {date}.",
  "agreement.contents": "목차",
  "agreement.privacyPart": "Via Fidei 약관의 제2부입니다.",
  "agreement.readWhole": "약관 전체 읽기",
  "agreement.backToContents": "목차로 돌아가기",
  "agreement.readEnglish": "우선 적용되는 영어 원문 읽기",
  "agreement.readTranslation": "내 언어로 된 번역문 읽기",
  "footer.link.agreement": "약관",
  "agreement.websiteOnlyNote": "웹사이트에서 한 후원에만 적용됩니다",
};

const zh: Dict = {
  "give.agreement.before": "进行奉献即表示您同意",
  "give.agreement.link": "Via Fidei 协议（在新标签页中打开）",
  "give.agreement.after": "，包括第 3 部分（奉献）和第 21 条中的仲裁协议。",
  "agreement.title": "Via Fidei 协议",
  "agreement.metaDescription": "Via Fidei 协议：使用条款、隐私政策和奉献条款。",
  "agreement.lead": "请阅读并接受 Via Fidei 协议以继续。协议包括使用条款、隐私政策和奉献条款。",
  "agreement.leadApp": "请阅读并接受 Via Fidei 协议以继续。协议包括使用条款和隐私政策。",
  "agreement.interstitialLead":
    "Via Fidei 现在为网站和应用使用同一份协议。请阅读并接受，以继续使用您的账户。",
  "agreement.keyPoints": "最重要的几点",
  "agreement.point.arbitration":
    "争议通过个人仲裁解决，而不是诉诸法院，并放弃集体诉讼。您可以在 30 天内发送电子邮件至 support@averentium.com 选择退出（第 21 条）。",
  "agreement.point.notOfficial":
    "Via Fidei 不是教会的官方出版物。请向您的堂区确认弥撒时间和堂区信息。",
  "agreement.point.gifts": "奉献归 Averentium LLC 所有，不可抵税，除出现错误或欺诈外不予退还。",
  "agreement.point.notSold": "您的信息不会被出售，也没有广告。",
  "agreement.point.illegalUse":
    "黑客攻击、机器人、数据抓取或欺诈等非法使用将被立即终止访问，恕不另行通知。",
  "agreement.read": "阅读 Via Fidei 协议",
  "agreement.readNewTab": "阅读 Via Fidei 协议（在新标签页中打开）",
  "agreement.acceptNewTab": "接受 Via Fidei 协议（在新标签页中打开）",
  "agreement.check.agreement":
    "我同意 Via Fidei 协议，包括第 21 条中的仲裁协议和集体诉讼弃权，并确认已知悉其隐私政策。",
  "agreement.check.faith":
    "我同意 Via Fidei 按照隐私政策的说明，保存我所保存的收藏、日记、目标和里程碑，这些内容可能显示我的信仰。我可以通过删除这些内容或我的账户来撤回同意。",
  "agreement.englishGoverns": "本协议以英文文本为准。",
  "agreement.englishShown": "在经审校的译本完成之前，本协议以英文显示。",
  "agreement.missing": "请勾选复选框以继续。",
  "agreement.submit": "同意并继续",
  "agreement.accepting": "正在保存您的同意…",
  "agreement.accepted": "已接受协议。",
  "agreement.logOut": "退出登录",
  "agreement.deleteInstead": "改为删除我的账户",
  "agreement.outdated": "此页面打开期间协议已更新。请重新阅读并接受。",
  "agreement.failed": "无法保存您的同意，请重试。",
  "agreement.version": "版本 {version}。自 {date} 起生效。",
  "agreement.contents": "目录",
  "agreement.privacyPart": "这是 Via Fidei 协议的第 2 部分。",
  "agreement.readWhole": "阅读完整协议",
  "agreement.backToContents": "返回目录",
  "agreement.readEnglish": "阅读具有约束力的英文文本",
  "agreement.readTranslation": "阅读您所用语言的译本",
  "footer.link.agreement": "协议",
  "agreement.websiteOnlyNote": "仅适用于在网站上进行的奉献",
};

export const AGREEMENT_DICTIONARIES: Record<Locale, Dict> = {
  en,
  es,
  fr,
  it,
  de,
  pt,
  pl,
  la,
  tl,
  vi,
  ko,
  zh,
};
