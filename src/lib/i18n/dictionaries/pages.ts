import type { Locale } from "../locales";
import type { Dict } from "./types";

/**
 * Words of the public pages that were written into the pages themselves, in English for every
 * reader: the line above the main heading and the line under it on the list pages, what an
 * empty list says, the parish finder's answers and the error page. With them, what the site
 * says where the reader has been logged out or the Terms & Conditions were updated meanwhile,
 * where a page has just done something, where a list goes on, and where the Agreement's
 * earlier versions stand.
 *
 * The main headings themselves are the menu's words ("nav.popes", "nav.novenas" …), so a
 * page, its tab and the link to it have one name.
 *
 * "auth.error.agreementOutdated" and "auth.error.retry" name everything the sign-up form
 * cannot give back: both passwords, the month and year of birth, and the box.
 */
export const PAGE_STRINGS: Record<Locale, Dict> = {
  en: {
    "nav.submenu": "{name} submenu",
    "popes.eyebrow": "The Roman Pontiffs",
    "popes.subtitle": "The successors of Saint Peter.",
    "popes.since": "Since {year}",
    "saints.today.none": "No saint is listed for this day yet.",
    "doctors.eyebrow": "The Church's great teachers",
    "doctors.subtitle":
      "A Doctor of the Church is a saint recognized by the Church for an eminent contribution to theology or doctrine through their writing, teaching, and holiness.",
    "rites.eyebrow": "The Catholic Church",
    "rites.subtitle":
      "The liturgical traditions of the one Catholic Church: the Latin (Roman) Rite and the Eastern Catholic rites, each with its own history.",
    "rites.yours": "Your rite",
    "churchDocuments.eyebrow": "The Magisterium",
    "churchDocuments.subtitle":
      "Encyclicals, council documents, the Catechism, and Canon Law, each linked to its official source.",
    "ourLady.eyebrow": "The Blessed Virgin Mary",
    "ourLady.subtitle": "The different titles of Mary, the Mother of God.",
    "parishes.subtitle":
      "Catholic parishes, chapels, shrines, cathedrals, and basilicas. Use your location to find the nearest.",
    "parishes.directorySize.one": "{count} parish in the directory.",
    "parishes.directorySize.other": "{count} parishes in the directory.",
    "parishes.showDirectory": "Show the full directory",
    "parishes.near.within": "The parishes nearest you, within {distance}.",
    "parishes.near.widened":
      "No parishes within {distance} yet. Here are the nearest ones, within {wider}.",
    "parishes.near.anywhere":
      "No parishes within {distance} yet. Here are the nearest ones we have.",
    "parishes.near.none": "We don't have any parishes in the directory yet. Check back soon.",
    "parishes.near.shown": "Showing {shown} of {total} parishes.",
    "parishes.near.moreFailed": "The next parishes could not be loaded. Please try again.",
    "common.showMore": "Show more",
    "novenas.eyebrow": "Nine days of prayer",
    "novenas.subtitle":
      "A novena is a prayer made over nine days, most often in a row, to ask a particular grace or to prepare for a feast. It follows the nine days the Apostles spent in prayer with Mary between the Ascension and Pentecost.",
    "devotions.novenaQuestion": "Looking for a nine-day novena?",
    "devotions.novenaLink": "Browse novenas",
    "calendar.eyebrow": "The Church's Year",
    "calendar.subtitle": "The annual cycle of seasons and days observed in Christian tradition.",
    "history.title": "Church History",
    "history.description":
      "A timeline of the Catholic Church from Pentecost to today: councils, saints and martyrs, schisms and reform, the Magisterium, and Our Lady.",
    "list.empty": "Nothing has been published here yet.",
    "errorPage.title": "Something went wrong",
    "errorPage.body":
      "This page could not be shown because of a problem on our side. Please try again in a moment, or use the menu above to go to another page.",
    "errorPage.reference": "Reference: {code}",
    "profile.change.agreementNeeded":
      "The Terms & Conditions were updated, so nothing was changed. Agree to them in a new tab, then come back and try again.",
    "profile.change.keptInBrowser":
      "You have been logged out, so this choice is kept in this browser only.",
    "auth.error.agreementOutdated":
      "The Terms & Conditions were updated while this page was open, so your account was not created. Please enter your password in both password fields and your month and year of birth again, then agree to the updated Terms & Conditions.",
    "account.deletion.doneTitle": "Account deleted",
    "agreement.earlierHeading": "Earlier versions",
    "agreement.isEarlier": "This is an earlier version. Read [the current version].",
  },
  es: {
    "nav.submenu": "Submenú de {name}",
    "popes.eyebrow": "Los Romanos Pontífices",
    "popes.subtitle": "Los sucesores de san Pedro.",
    "popes.since": "Desde {year}",
    "saints.today.none": "Aún no figura ningún santo para este día.",
    "doctors.eyebrow": "Los grandes maestros de la Iglesia",
    "doctors.subtitle":
      "Un doctor de la Iglesia es un santo a quien la Iglesia reconoce una contribución eminente a la teología o a la doctrina por sus escritos, su enseñanza y su santidad.",
    "rites.eyebrow": "La Iglesia católica",
    "rites.subtitle":
      "Las tradiciones litúrgicas de la única Iglesia católica: el rito latino (romano) y los ritos católicos orientales, cada una con su propia historia.",
    "rites.yours": "Tu rito",
    "churchDocuments.eyebrow": "El Magisterio",
    "churchDocuments.subtitle":
      "Encíclicas, documentos conciliares, el Catecismo y el Derecho Canónico, cada uno con un enlace a su fuente oficial.",
    "ourLady.eyebrow": "La Santísima Virgen María",
    "ourLady.subtitle": "Las distintas advocaciones de María, la Madre de Dios.",
    "parishes.subtitle":
      "Parroquias, capillas, santuarios, catedrales y basílicas católicas. Usa tu ubicación para encontrar las más cercanas.",
    "parishes.directorySize.one": "{count} parroquia en el directorio.",
    "parishes.directorySize.other": "{count} parroquias en el directorio.",
    "parishes.showDirectory": "Mostrar el directorio completo",
    "parishes.near.within": "Las parroquias más cercanas a ti, a menos de {distance}.",
    "parishes.near.widened":
      "Aún no hay parroquias a menos de {distance}. Estas son las más cercanas, a menos de {wider}.",
    "parishes.near.anywhere":
      "Aún no hay parroquias a menos de {distance}. Estas son las más cercanas que tenemos.",
    "parishes.near.none":
      "Todavía no hay parroquias en el directorio. Vuelve a consultarlo pronto.",
    "parishes.near.shown": "Se muestran {shown} de {total} parroquias.",
    "parishes.near.moreFailed":
      "No se pudieron cargar las parroquias siguientes. Inténtalo de nuevo.",
    "common.showMore": "Mostrar más",
    "novenas.eyebrow": "Nueve días de oración",
    "novenas.subtitle":
      "Una novena es una oración que se hace durante nueve días, casi siempre seguidos, para pedir una gracia particular o prepararse para una fiesta. Sigue los nueve días que los Apóstoles pasaron en oración con María entre la Ascensión y Pentecostés.",
    "devotions.novenaQuestion": "¿Buscas una novena?",
    "devotions.novenaLink": "Ver las novenas",
    "calendar.eyebrow": "El año de la Iglesia",
    "calendar.subtitle": "El ciclo anual de tiempos y días que observa la tradición cristiana.",
    "history.title": "Historia de la Iglesia",
    "history.description":
      "Una línea del tiempo de la Iglesia católica desde Pentecostés hasta hoy: concilios, santos y mártires, cismas y reforma, el Magisterio y Nuestra Señora.",
    "list.empty": "Aquí todavía no se ha publicado nada.",
    "errorPage.title": "Algo salió mal",
    "errorPage.body":
      "No se pudo mostrar esta página por un problema de nuestra parte. Inténtalo de nuevo en un momento o usa el menú de arriba para ir a otra página.",
    "errorPage.reference": "Referencia: {code}",
    "profile.change.agreementNeeded":
      "Los Términos y condiciones se actualizaron, así que no se ha cambiado nada. Acéptalos en otra pestaña, vuelve aquí e inténtalo de nuevo.",
    "profile.change.keptInBrowser":
      "Se ha cerrado tu sesión, así que esta elección solo se guarda en este navegador.",
    "auth.error.agreementOutdated":
      "Los Términos y condiciones se actualizaron mientras esta página estaba abierta, así que no se creó tu cuenta. Vuelve a escribir tu contraseña en los dos campos de contraseña y tu mes y año de nacimiento, y luego acepta los Términos y condiciones actualizados.",
    "account.deletion.doneTitle": "Cuenta eliminada",
    "agreement.earlierHeading": "Versiones anteriores",
    "agreement.isEarlier": "Esta es una versión anterior. Lee [la versión vigente].",
  },
  fr: {
    "nav.submenu": "Sous-menu {name}",
    "popes.eyebrow": "Les pontifes romains",
    "popes.subtitle": "Les successeurs de saint Pierre.",
    "popes.since": "Depuis {year}",
    "saints.today.none": "Aucun saint n’est encore indiqué pour ce jour.",
    "doctors.eyebrow": "Les grands maîtres de l’Église",
    "doctors.subtitle":
      "Un docteur de l’Église est un saint dont l’Église reconnaît la contribution éminente à la théologie ou à la doctrine par ses écrits, son enseignement et sa sainteté.",
    "rites.eyebrow": "L’Église catholique",
    "rites.subtitle":
      "Les traditions liturgiques de l’unique Église catholique : le rite latin (romain) et les rites catholiques orientaux, chacune avec sa propre histoire.",
    "rites.yours": "Votre rite",
    "churchDocuments.eyebrow": "Le Magistère",
    "churchDocuments.subtitle":
      "Encycliques, documents conciliaires, Catéchisme et droit canonique, chacun avec un lien vers sa source officielle.",
    "ourLady.eyebrow": "La Bienheureuse Vierge Marie",
    "ourLady.subtitle": "Les différents titres de Marie, Mère de Dieu.",
    "parishes.subtitle":
      "Paroisses, chapelles, sanctuaires, cathédrales et basiliques catholiques. Utilisez votre position pour trouver les plus proches.",
    "parishes.directorySize.one": "{count} paroisse dans l’annuaire.",
    "parishes.directorySize.other": "{count} paroisses dans l’annuaire.",
    "parishes.showDirectory": "Afficher l’annuaire complet",
    "parishes.near.within": "Les paroisses les plus proches de vous, à moins de {distance}.",
    "parishes.near.widened":
      "Pas encore de paroisse à moins de {distance}. Voici les plus proches, à moins de {wider}.",
    "parishes.near.anywhere":
      "Pas encore de paroisse à moins de {distance}. Voici les plus proches que nous ayons.",
    "parishes.near.none": "L’annuaire ne contient pas encore de paroisse. Revenez bientôt.",
    "parishes.near.shown": "{shown} paroisses affichées sur {total}.",
    "parishes.near.moreFailed":
      "Impossible de charger les paroisses suivantes. Veuillez réessayer.",
    "common.showMore": "Afficher plus",
    "novenas.eyebrow": "Neuf jours de prière",
    "novenas.subtitle":
      "Une neuvaine est une prière faite pendant neuf jours, le plus souvent de suite, pour demander une grâce particulière ou se préparer à une fête. Elle suit les neuf jours que les Apôtres passèrent en prière avec Marie entre l’Ascension et la Pentecôte.",
    "devotions.novenaQuestion": "Vous cherchez une neuvaine ?",
    "devotions.novenaLink": "Voir les neuvaines",
    "calendar.eyebrow": "L’année de l’Église",
    "calendar.subtitle":
      "Le cycle annuel des temps et des jours observés dans la tradition chrétienne.",
    "history.title": "Histoire de l’Église",
    "history.description":
      "Une chronologie de l’Église catholique, de la Pentecôte à aujourd’hui : conciles, saints et martyrs, schismes et réforme, Magistère et Notre-Dame.",
    "list.empty": "Rien n’a encore été publié ici.",
    "errorPage.title": "Un problème est survenu",
    "errorPage.body":
      "Cette page n’a pas pu être affichée à cause d’un problème de notre côté. Veuillez réessayer dans un instant, ou utilisez le menu ci-dessus pour aller à une autre page.",
    "errorPage.reference": "Référence : {code}",
    "profile.change.agreementNeeded":
      "Les Conditions générales ont été mises à jour : rien n’a été changé. Acceptez-les dans un nouvel onglet, puis revenez ici et réessayez.",
    "profile.change.keptInBrowser":
      "Votre session a pris fin : ce choix n’est gardé que dans ce navigateur.",
    "auth.error.agreementOutdated":
      "Les Conditions générales ont été mises à jour pendant que cette page était ouverte, et votre compte n’a donc pas été créé. Saisissez de nouveau votre mot de passe dans les deux champs de mot de passe, ainsi que votre mois et votre année de naissance, puis acceptez les Conditions générales mises à jour.",
    "account.deletion.doneTitle": "Compte supprimé",
    "agreement.earlierHeading": "Versions antérieures",
    "agreement.isEarlier": "Ceci est une version antérieure. Lisez [la version en vigueur].",
  },
  it: {
    "nav.submenu": "Sottomenu {name}",
    "popes.eyebrow": "I Romani Pontefici",
    "popes.subtitle": "I successori di san Pietro.",
    "popes.since": "Dal {year}",
    "saints.today.none": "Per questo giorno non è ancora indicato alcun santo.",
    "doctors.eyebrow": "I grandi maestri della Chiesa",
    "doctors.subtitle":
      "Un dottore della Chiesa è un santo a cui la Chiesa riconosce un contributo eminente alla teologia o alla dottrina per gli scritti, l’insegnamento e la santità.",
    "rites.eyebrow": "La Chiesa cattolica",
    "rites.subtitle":
      "Le tradizioni liturgiche dell’unica Chiesa cattolica: il rito latino (romano) e i riti cattolici orientali, ciascuna con la propria storia.",
    "rites.yours": "Il tuo rito",
    "churchDocuments.eyebrow": "Il Magistero",
    "churchDocuments.subtitle":
      "Encicliche, documenti conciliari, Catechismo e diritto canonico, ciascuno con il collegamento alla fonte ufficiale.",
    "ourLady.eyebrow": "La Beata Vergine Maria",
    "ourLady.subtitle": "I diversi titoli di Maria, Madre di Dio.",
    "parishes.subtitle":
      "Parrocchie, cappelle, santuari, cattedrali e basiliche cattoliche. Usa la tua posizione per trovare le più vicine.",
    "parishes.directorySize.one": "{count} parrocchia nell’elenco.",
    "parishes.directorySize.other": "{count} parrocchie nell’elenco.",
    "parishes.showDirectory": "Mostra l’elenco completo",
    "parishes.near.within": "Le parrocchie più vicine a te, entro {distance}.",
    "parishes.near.widened":
      "Ancora nessuna parrocchia entro {distance}. Ecco le più vicine, entro {wider}.",
    "parishes.near.anywhere":
      "Ancora nessuna parrocchia entro {distance}. Ecco le più vicine che abbiamo.",
    "parishes.near.none": "Nell’elenco non c’è ancora nessuna parrocchia. Torna a trovarci presto.",
    "parishes.near.shown": "Sono mostrate {shown} parrocchie su {total}.",
    "parishes.near.moreFailed": "Impossibile caricare le parrocchie successive. Riprova.",
    "common.showMore": "Mostra altro",
    "novenas.eyebrow": "Nove giorni di preghiera",
    "novenas.subtitle":
      "Una novena è una preghiera fatta per nove giorni, di solito di seguito, per chiedere una grazia particolare o prepararsi a una festa. Segue i nove giorni che gli Apostoli trascorsero in preghiera con Maria tra l’Ascensione e la Pentecoste.",
    "devotions.novenaQuestion": "Cerchi una novena?",
    "devotions.novenaLink": "Vedi le novene",
    "calendar.eyebrow": "L’anno della Chiesa",
    "calendar.subtitle":
      "Il ciclo annuale dei tempi e dei giorni osservati nella tradizione cristiana.",
    "history.title": "Storia della Chiesa",
    "history.description":
      "Una cronologia della Chiesa cattolica dalla Pentecoste a oggi: concili, santi e martiri, scismi e riforma, il Magistero e la Madonna.",
    "list.empty": "Qui non è ancora stato pubblicato nulla.",
    "errorPage.title": "Si è verificato un problema",
    "errorPage.body":
      "Non è stato possibile mostrare questa pagina per un problema da parte nostra. Riprova tra un momento o usa il menu in alto per andare a un’altra pagina.",
    "errorPage.reference": "Riferimento: {code}",
    "profile.change.agreementNeeded":
      "I Termini e condizioni sono stati aggiornati, quindi non è cambiato nulla. Accettali in una nuova scheda, poi torna qui e riprova.",
    "profile.change.keptInBrowser":
      "La tua sessione è terminata, quindi questa scelta resta solo in questo browser.",
    "auth.error.agreementOutdated":
      "I Termini e condizioni sono stati aggiornati mentre questa pagina era aperta, quindi il tuo account non è stato creato. Scrivi di nuovo la password in entrambi i campi della password e il mese e l’anno di nascita, poi accetta i Termini e condizioni aggiornati.",
    "account.deletion.doneTitle": "Account eliminato",
    "agreement.earlierHeading": "Versioni precedenti",
    "agreement.isEarlier": "Questa è una versione precedente. Leggi [la versione in vigore].",
  },
  de: {
    "nav.submenu": "Untermenü {name}",
    "popes.eyebrow": "Die Bischöfe von Rom",
    "popes.subtitle": "Die Nachfolger des heiligen Petrus.",
    "popes.since": "Seit {year}",
    "saints.today.none": "Für diesen Tag ist noch kein Heiliger verzeichnet.",
    "doctors.eyebrow": "Die großen Lehrer der Kirche",
    "doctors.subtitle":
      "Kirchenlehrerinnen und Kirchenlehrer sind Heilige, denen die Kirche wegen ihrer Schriften, ihrer Lehre und ihrer Heiligkeit einen herausragenden Beitrag zur Theologie oder zur Glaubenslehre zuerkennt.",
    "rites.eyebrow": "Die katholische Kirche",
    "rites.subtitle":
      "Die liturgischen Traditionen der einen katholischen Kirche: der lateinische (römische) Ritus und die Riten der katholischen Ostkirchen, jede mit ihrer eigenen Geschichte.",
    "rites.yours": "Ihr Ritus",
    "churchDocuments.eyebrow": "Das Lehramt",
    "churchDocuments.subtitle":
      "Enzykliken, Konzilsdokumente, der Katechismus und das Kirchenrecht, jeweils mit einem Link zur offiziellen Quelle.",
    "ourLady.eyebrow": "Die selige Jungfrau Maria",
    "ourLady.subtitle": "Die verschiedenen Titel Marias, der Mutter Gottes.",
    "parishes.subtitle":
      "Katholische Pfarreien, Kapellen, Wallfahrtsorte, Kathedralen und Basiliken. Verwenden Sie Ihren Standort, um die nächstgelegenen zu finden.",
    "parishes.directorySize.one": "{count} Pfarrei im Verzeichnis.",
    "parishes.directorySize.other": "{count} Pfarreien im Verzeichnis.",
    "parishes.showDirectory": "Das ganze Verzeichnis anzeigen",
    "parishes.near.within": "Die nächstgelegenen Pfarreien im Umkreis von {distance}.",
    "parishes.near.widened":
      "Im Umkreis von {distance} gibt es noch keine Pfarreien. Hier sind die nächstgelegenen im Umkreis von {wider}.",
    "parishes.near.anywhere":
      "Im Umkreis von {distance} gibt es noch keine Pfarreien. Hier sind die nächstgelegenen, die wir haben.",
    "parishes.near.none":
      "Im Verzeichnis stehen noch keine Pfarreien. Schauen Sie bald wieder vorbei.",
    "parishes.near.shown": "{shown} von {total} Pfarreien werden angezeigt.",
    "parishes.near.moreFailed":
      "Die nächsten Pfarreien konnten nicht geladen werden. Bitte versuchen Sie es erneut.",
    "common.showMore": "Mehr anzeigen",
    "novenas.eyebrow": "Neun Tage des Gebets",
    "novenas.subtitle":
      "Eine Novene ist ein Gebet an neun, meist aufeinanderfolgenden Tagen, um eine besondere Gnade zu erbitten oder sich auf ein Fest vorzubereiten. Sie folgt den neun Tagen, die die Apostel zwischen Christi Himmelfahrt und Pfingsten mit Maria im Gebet verbrachten.",
    "devotions.novenaQuestion": "Suchen Sie eine Novene?",
    "devotions.novenaLink": "Novenen ansehen",
    "calendar.eyebrow": "Das Kirchenjahr",
    "calendar.subtitle":
      "Der jährliche Kreis der Zeiten und Tage, die in der christlichen Tradition begangen werden.",
    "history.title": "Kirchengeschichte",
    "history.description":
      "Eine Zeitleiste der katholischen Kirche von Pfingsten bis heute: Konzilien, Heilige und Märtyrer, Spaltungen und Reform, das Lehramt und Unsere Liebe Frau.",
    "list.empty": "Hier wurde noch nichts veröffentlicht.",
    "errorPage.title": "Etwas ist schiefgelaufen",
    "errorPage.body":
      "Diese Seite konnte wegen eines Problems bei uns nicht angezeigt werden. Bitte versuchen Sie es gleich noch einmal oder gehen Sie über das Menü oben zu einer anderen Seite.",
    "errorPage.reference": "Referenz: {code}",
    "profile.change.agreementNeeded":
      "Die Allgemeinen Geschäftsbedingungen wurden aktualisiert, deshalb wurde nichts geändert. Stimmen Sie ihnen in einem neuen Tab zu, kommen Sie hierher zurück und versuchen Sie es erneut.",
    "profile.change.keptInBrowser":
      "Sie wurden abgemeldet, deshalb gilt diese Auswahl nur in diesem Browser.",
    "auth.error.agreementOutdated":
      "Die Allgemeinen Geschäftsbedingungen wurden aktualisiert, während diese Seite geöffnet war, deshalb wurde Ihr Konto nicht erstellt. Geben Sie bitte Ihr Passwort in beide Passwortfelder sowie Ihren Geburtsmonat und Ihr Geburtsjahr noch einmal ein und stimmen Sie dann den aktualisierten Allgemeinen Geschäftsbedingungen zu.",
    "account.deletion.doneTitle": "Konto gelöscht",
    "agreement.earlierHeading": "Frühere Versionen",
    "agreement.isEarlier": "Dies ist eine frühere Version. Lesen Sie [die aktuelle Version].",
  },
  pt: {
    "nav.submenu": "Submenu de {name}",
    "popes.eyebrow": "Os Romanos Pontífices",
    "popes.subtitle": "Os sucessores de São Pedro.",
    "popes.since": "Desde {year}",
    "saints.today.none": "Ainda não há nenhum santo indicado para este dia.",
    "doctors.eyebrow": "Os grandes mestres da Igreja",
    "doctors.subtitle":
      "Um Doutor da Igreja é um santo a quem a Igreja reconhece uma contribuição eminente para a teologia ou a doutrina por seus escritos, seu ensinamento e sua santidade.",
    "rites.eyebrow": "A Igreja Católica",
    "rites.subtitle":
      "As tradições litúrgicas da única Igreja Católica: o rito latino (romano) e os ritos católicos orientais, cada uma com sua própria história.",
    "rites.yours": "Seu rito",
    "churchDocuments.eyebrow": "O Magistério",
    "churchDocuments.subtitle":
      "Encíclicas, documentos conciliares, o Catecismo e o Direito Canônico, cada um com um link para a fonte oficial.",
    "ourLady.eyebrow": "A Bem-Aventurada Virgem Maria",
    "ourLady.subtitle": "Os diferentes títulos de Maria, Mãe de Deus.",
    "parishes.subtitle":
      "Paróquias, capelas, santuários, catedrais e basílicas católicas. Use sua localização para encontrar as mais próximas.",
    "parishes.directorySize.one": "{count} paróquia no diretório.",
    "parishes.directorySize.other": "{count} paróquias no diretório.",
    "parishes.showDirectory": "Mostrar o diretório completo",
    "parishes.near.within": "As paróquias mais próximas de você, a até {distance}.",
    "parishes.near.widened":
      "Ainda não há paróquias a até {distance}. Estas são as mais próximas, a até {wider}.",
    "parishes.near.anywhere":
      "Ainda não há paróquias a até {distance}. Estas são as mais próximas que temos.",
    "parishes.near.none": "Ainda não há paróquias no diretório. Volte em breve.",
    "parishes.near.shown": "Mostrando {shown} de {total} paróquias.",
    "parishes.near.moreFailed": "Não foi possível carregar as próximas paróquias. Tente novamente.",
    "common.showMore": "Mostrar mais",
    "novenas.eyebrow": "Nove dias de oração",
    "novenas.subtitle":
      "Uma novena é uma oração feita durante nove dias, quase sempre seguidos, para pedir uma graça particular ou se preparar para uma festa. Ela segue os nove dias que os Apóstolos passaram em oração com Maria entre a Ascensão e Pentecostes.",
    "devotions.novenaQuestion": "Procurando uma novena?",
    "devotions.novenaLink": "Ver as novenas",
    "calendar.eyebrow": "O ano da Igreja",
    "calendar.subtitle": "O ciclo anual de tempos e dias observados na tradição cristã.",
    "history.title": "História da Igreja",
    "history.description":
      "Uma linha do tempo da Igreja Católica, de Pentecostes até hoje: concílios, santos e mártires, cismas e reforma, o Magistério e Nossa Senhora.",
    "list.empty": "Ainda não há nada publicado aqui.",
    "errorPage.title": "Algo deu errado",
    "errorPage.body":
      "Não foi possível mostrar esta página por causa de um problema da nossa parte. Tente novamente em um momento ou use o menu acima para ir a outra página.",
    "errorPage.reference": "Referência: {code}",
    "profile.change.agreementNeeded":
      "Os Termos e Condições foram atualizados, por isso nada foi alterado. Concorde com eles em uma nova aba, volte aqui e tente novamente.",
    "profile.change.keptInBrowser":
      "Sua sessão foi encerrada, por isso esta escolha fica só neste navegador.",
    "auth.error.agreementOutdated":
      "Os Termos e Condições foram atualizados enquanto esta página estava aberta, por isso sua conta não foi criada. Digite novamente sua senha nos dois campos de senha e seu mês e ano de nascimento, e depois concorde com os Termos e Condições atualizados.",
    "account.deletion.doneTitle": "Conta excluída",
    "agreement.earlierHeading": "Versões anteriores",
    "agreement.isEarlier": "Esta é uma versão anterior. Leia [a versão em vigor].",
  },
  pl: {
    "nav.submenu": "Podmenu: {name}",
    "popes.eyebrow": "Biskupi Rzymu",
    "popes.subtitle": "Następcy świętego Piotra.",
    "popes.since": "Od {year} r.",
    "saints.today.none": "Na ten dzień nie podano jeszcze żadnego świętego.",
    "doctors.eyebrow": "Wielcy nauczyciele Kościoła",
    "doctors.subtitle":
      "Doktor Kościoła to święty, którego wybitny wkład w teologię lub naukę wiary, wniesiony pismami, nauczaniem i świętością życia, uznał Kościół.",
    "rites.eyebrow": "Kościół katolicki",
    "rites.subtitle":
      "Tradycje liturgiczne jednego Kościoła katolickiego: obrządek łaciński (rzymski) i katolickie obrządki wschodnie, każda z własną historią.",
    "rites.yours": "Twój obrządek",
    "churchDocuments.eyebrow": "Magisterium Kościoła",
    "churchDocuments.subtitle":
      "Encykliki, dokumenty soborowe, Katechizm i prawo kanoniczne, wszystkie z linkiem do oficjalnego źródła.",
    "ourLady.eyebrow": "Najświętsza Maryja Panna",
    "ourLady.subtitle": "Różne tytuły Maryi, Matki Bożej.",
    "parishes.subtitle":
      "Katolickie parafie, kaplice, sanktuaria, katedry i bazyliki. Użyj swojej lokalizacji, aby znaleźć najbliższe.",
    "parishes.directorySize.one": "{count} parafia w katalogu.",
    "parishes.directorySize.few": "{count} parafie w katalogu.",
    "parishes.directorySize.many": "{count} parafii w katalogu.",
    "parishes.directorySize.other": "{count} parafii w katalogu.",
    "parishes.showDirectory": "Pokaż cały katalog",
    "parishes.near.within": "Najbliższe parafie w promieniu {distance}.",
    "parishes.near.widened":
      "W promieniu {distance} nie ma jeszcze parafii. Oto najbliższe w promieniu {wider}.",
    "parishes.near.anywhere":
      "W promieniu {distance} nie ma jeszcze parafii. Oto najbliższe, jakie mamy.",
    "parishes.near.none": "W katalogu nie ma jeszcze żadnych parafii. Zajrzyj tu wkrótce.",
    "parishes.near.shown": "Pokazano {shown} z {total} parafii.",
    "parishes.near.moreFailed": "Nie udało się wczytać kolejnych parafii. Spróbuj ponownie.",
    "common.showMore": "Pokaż więcej",
    "novenas.eyebrow": "Dziewięć dni modlitwy",
    "novenas.subtitle":
      "Nowenna to modlitwa odmawiana przez dziewięć dni, najczęściej kolejnych, aby prosić o szczególną łaskę lub przygotować się do święta. Nawiązuje do dziewięciu dni, które Apostołowie spędzili na modlitwie z Maryją między Wniebowstąpieniem a Zesłaniem Ducha Świętego.",
    "devotions.novenaQuestion": "Szukasz nowenny?",
    "devotions.novenaLink": "Zobacz nowenny",
    "calendar.eyebrow": "Rok Kościoła",
    "calendar.subtitle": "Roczny cykl okresów i dni zachowywanych w tradycji chrześcijańskiej.",
    "history.title": "Historia Kościoła",
    "history.description":
      "Oś czasu Kościoła katolickiego od Zesłania Ducha Świętego do dziś: sobory, święci i męczennicy, schizmy i reforma, Magisterium i Matka Boża.",
    "list.empty": "Nic tu jeszcze nie opublikowano.",
    "errorPage.title": "Coś poszło nie tak",
    "errorPage.body":
      "Nie udało się wyświetlić tej strony z powodu problemu po naszej stronie. Spróbuj ponownie za chwilę lub przejdź na inną stronę, korzystając z menu u góry.",
    "errorPage.reference": "Numer zgłoszenia: {code}",
    "profile.change.agreementNeeded":
      "Regulamin został zaktualizowany, więc nic się nie zmieniło. Zaakceptuj go w nowej karcie, wróć tutaj i spróbuj ponownie.",
    "profile.change.keptInBrowser":
      "Nastąpiło wylogowanie, więc ten wybór zostaje tylko w tej przeglądarce.",
    "auth.error.agreementOutdated":
      "Regulamin został zaktualizowany, gdy ta strona była otwarta, więc Twoje konto nie zostało utworzone. Podaj ponownie hasło w obu polach hasła oraz miesiąc i rok urodzenia, a następnie zaakceptuj zaktualizowany Regulamin.",
    "account.deletion.doneTitle": "Konto usunięte",
    "agreement.earlierHeading": "Wcześniejsze wersje",
    "agreement.isEarlier": "To jest wcześniejsza wersja. Przeczytaj [obowiązującą wersję].",
  },
  la: {
    "nav.submenu": "Index subiectus: {name}",
    "popes.eyebrow": "Episcopi Romani",
    "popes.subtitle": "Successores sancti Petri.",
    "popes.since": "Ab anno {year}",
    "saints.today.none": "Nullus sanctus huic diei adhuc ascriptus est.",
    "doctors.eyebrow": "Magni Ecclesiae magistri",
    "doctors.subtitle":
      "Doctor Ecclesiae est sanctus cuius eximiam in theologiam vel doctrinam operam, scriptis, magisterio et sanctitate praestitam, Ecclesia agnoscit.",
    "rites.eyebrow": "Ecclesia Catholica",
    "rites.subtitle":
      "Traditiones liturgicae unius Ecclesiae Catholicae: Ritus Latinus (Romanus) et ritus catholici orientales, quaeque cum historia sua.",
    "rites.yours": "Ritus tuus",
    "churchDocuments.eyebrow": "Magisterium Ecclesiae",
    "churchDocuments.subtitle":
      "Litterae encyclicae, documenta conciliorum, Catechismus et ius canonicum, singula cum nexu ad fontem authenticum.",
    "ourLady.eyebrow": "Mater Dei",
    "ourLady.subtitle": "Varii tituli Mariae, Matris Dei.",
    "parishes.subtitle":
      "Paroeciae, sacella, sanctuaria, ecclesiae cathedrales et basilicae catholicae. Loco tuo utere ut proximas invenias.",
    "parishes.directorySize.one": "{count} paroecia in indice.",
    "parishes.directorySize.other": "{count} paroeciae in indice.",
    "parishes.showDirectory": "Totum indicem ostende",
    "parishes.near.within": "Paroeciae tibi proximae, intra {distance}.",
    "parishes.near.widened":
      "Nullae adhuc paroeciae intra {distance}. Ecce proximae, intra {wider}.",
    "parishes.near.anywhere":
      "Nullae adhuc paroeciae intra {distance}. Ecce proximae quas habemus.",
    "parishes.near.none": "Nullae adhuc paroeciae in indice sunt. Mox redi.",
    "parishes.near.shown": "Ostenduntur paroeciae {shown} ex {total}.",
    "parishes.near.moreFailed": "Paroeciae sequentes onerari non potuerunt. Iterum conare.",
    "common.showMore": "Plura ostende",
    "novenas.eyebrow": "Novem dies orationis",
    "novenas.subtitle":
      "Novendiale est oratio per novem dies, plerumque continuos, facta, ut gratia peculiaris petatur vel festum praeparetur. Novem dies sequitur quos Apostoli inter Ascensionem et Pentecosten cum Maria orantes egerunt.",
    "devotions.novenaQuestion": "Novendiale quaeris?",
    "devotions.novenaLink": "Novendialia vide",
    "calendar.eyebrow": "Annus Ecclesiae",
    "calendar.subtitle":
      "Cursus annuus temporum et dierum qui in traditione christiana observantur.",
    "history.title": "Historia Ecclesiae",
    "history.description":
      "Series temporum Ecclesiae Catholicae a Pentecoste usque ad hodiernum diem: concilia, sancti et martyres, schismata et reformatio, Magisterium et Beata Virgo.",
    "list.empty": "Nihil hic adhuc editum est.",
    "errorPage.title": "Aliquid perperam evenit",
    "errorPage.body":
      "Haec pagina propter difficultatem ex parte nostra ostendi non potuit. Paulo post iterum conare, aut indice supra posito ad aliam paginam i.",
    "errorPage.reference": "Numerus: {code}",
    "profile.change.agreementNeeded":
      "Leges et condiciones renovatae sunt, quare nihil mutatum est. In nova tabula eis assentire, deinde huc redi et iterum conare.",
    "profile.change.keptInBrowser": "Exiisti, quare haec electio in hoc navigatro tantum manet.",
    "auth.error.agreementOutdated":
      "Leges et condiciones renovatae sunt dum haec pagina aperta erat, quare ratio tua creata non est. Tesseram tuam in utrumque campum tesserae et mensem annumque nativitatis iterum inscribe, deinde legibus et condicionibus renovatis assentire.",
    "account.deletion.doneTitle": "Ratio deleta",
    "agreement.earlierHeading": "Versiones priores",
    "agreement.isEarlier": "Haec est versio prior. Lege [versionem quae nunc valet].",
  },
  tl: {
    "nav.submenu": "Submenu ng {name}",
    "popes.eyebrow": "Ang mga Obispo ng Roma",
    "popes.subtitle": "Ang mga kahalili ni San Pedro.",
    "popes.since": "Mula noong {year}",
    "saints.today.none": "Wala pang santong nakatala para sa araw na ito.",
    "doctors.eyebrow": "Ang mga dakilang guro ng Simbahan",
    "doctors.subtitle":
      "Ang Doktor ng Simbahan ay isang santong kinikilala ng Simbahan dahil sa natatanging ambag sa teolohiya o doktrina sa pamamagitan ng kanyang mga isinulat, pagtuturo, at kabanalan.",
    "rites.eyebrow": "Ang Simbahang Katolika",
    "rites.subtitle":
      "Ang mga tradisyong liturhikal ng iisang Simbahang Katolika: ang Ritong Latin (Romano) at ang mga ritong Katoliko ng Silangan, bawat isa ay may sariling kasaysayan.",
    "rites.yours": "Ang iyong rito",
    "churchDocuments.eyebrow": "Ang Magisteryo",
    "churchDocuments.subtitle":
      "Mga ensiklika, dokumento ng mga konsilyo, Katesismo, at Batas Kanoniko, bawat isa ay may link sa opisyal na pinagmulan.",
    "ourLady.eyebrow": "Ang Mahal na Birheng Maria",
    "ourLady.subtitle": "Ang iba’t ibang titulo ni Maria, ang Ina ng Diyos.",
    "parishes.subtitle":
      "Mga Katolikong parokya, kapilya, dambana, katedral, at basilika. Gamitin ang iyong lokasyon para mahanap ang pinakamalapit.",
    "parishes.directorySize.one": "May {count} parokya sa direktoryo.",
    "parishes.directorySize.other": "May {count} parokya sa direktoryo.",
    "parishes.showDirectory": "Ipakita ang buong direktoryo",
    "parishes.near.within": "Ang mga parokyang pinakamalapit sa iyo, sa loob ng {distance}.",
    "parishes.near.widened":
      "Wala pang parokya sa loob ng {distance}. Narito ang mga pinakamalapit, sa loob ng {wider}.",
    "parishes.near.anywhere":
      "Wala pang parokya sa loob ng {distance}. Narito ang mga pinakamalapit na mayroon kami.",
    "parishes.near.none": "Wala pang parokya sa direktoryo. Bumalik ka sa lalong madaling panahon.",
    "parishes.near.shown": "Ipinapakita ang {shown} sa {total} parokya.",
    "parishes.near.moreFailed": "Hindi ma-load ang mga susunod na parokya. Pakisubukang muli.",
    "common.showMore": "Magpakita pa",
    "novenas.eyebrow": "Siyam na araw ng panalangin",
    "novenas.subtitle":
      "Ang nobena ay panalanging ginagawa sa loob ng siyam na araw, kadalasa’y magkakasunod, upang humingi ng isang natatanging biyaya o maghanda sa isang kapistahan. Sinusundan nito ang siyam na araw na ginugol ng mga Apostol sa pananalangin kasama ni Maria sa pagitan ng Pag-akyat sa Langit at ng Pentekostes.",
    "devotions.novenaQuestion": "Naghahanap ka ba ng nobena?",
    "devotions.novenaLink": "Tingnan ang mga nobena",
    "calendar.eyebrow": "Ang Taon ng Simbahan",
    "calendar.subtitle":
      "Ang taunang siklo ng mga panahon at araw na ipinagdiriwang sa tradisyong Kristiyano.",
    "history.title": "Kasaysayan ng Simbahan",
    "history.description":
      "Isang timeline ng Simbahang Katolika mula Pentekostes hanggang ngayon: mga konsilyo, santo at martir, pagkakahati at reporma, ang Magisteryo, at ang Mahal na Birhen.",
    "list.empty": "Wala pang nailathala rito.",
    "errorPage.title": "May nangyaring mali",
    "errorPage.body":
      "Hindi naipakita ang pahinang ito dahil sa problema sa aming panig. Pakisubukang muli sa ilang sandali, o gamitin ang menu sa itaas para pumunta sa ibang pahina.",
    "errorPage.reference": "Sanggunian: {code}",
    "profile.change.agreementNeeded":
      "Na-update ang Mga Tuntunin at Kundisyon, kaya walang nabago. Sumang-ayon sa mga ito sa bagong tab, saka bumalik dito at subukang muli.",
    "profile.change.keptInBrowser":
      "Na-log out ka, kaya sa browser na ito lamang nakatago ang pinili mo.",
    "auth.error.agreementOutdated":
      "Na-update ang Mga Tuntunin at Kundisyon habang bukas ang pahinang ito, kaya hindi nagawa ang iyong account. Isulat muli ang iyong password sa dalawang field ng password at ang buwan at taon ng iyong kapanganakan, saka sumang-ayon sa na-update na Mga Tuntunin at Kundisyon.",
    "account.deletion.doneTitle": "Nabura na ang account",
    "agreement.earlierHeading": "Mga naunang bersiyon",
    "agreement.isEarlier": "Naunang bersiyon ito. Basahin [ang kasalukuyang bersiyon].",
  },
  vi: {
    "nav.submenu": "Menu con: {name}",
    "popes.eyebrow": "Các Giám mục Rôma",
    "popes.subtitle": "Các đấng kế vị Thánh Phêrô.",
    "popes.since": "Từ năm {year}",
    "saints.today.none": "Chưa có vị thánh nào được ghi cho ngày này.",
    "doctors.eyebrow": "Những bậc thầy lớn của Giáo hội",
    "doctors.subtitle":
      "Tiến sĩ Hội Thánh là vị thánh được Giáo hội công nhận vì đóng góp xuất sắc cho thần học hoặc giáo lý qua các tác phẩm, lời giảng dạy và đời sống thánh thiện.",
    "rites.eyebrow": "Giáo hội Công Giáo",
    "rites.subtitle":
      "Các truyền thống phụng vụ của một Giáo hội Công Giáo duy nhất: nghi lễ Latinh (Rôma) và các nghi lễ Công Giáo Đông phương, mỗi truyền thống có lịch sử riêng.",
    "rites.yours": "Nghi lễ của bạn",
    "churchDocuments.eyebrow": "Huấn quyền",
    "churchDocuments.subtitle":
      "Các thông điệp, văn kiện công đồng, Sách Giáo lý và Giáo luật, mỗi văn kiện đều có liên kết đến nguồn chính thức.",
    "ourLady.eyebrow": "Đức Trinh Nữ Maria",
    "ourLady.subtitle": "Các tước hiệu khác nhau của Đức Maria, Mẹ Thiên Chúa.",
    "parishes.subtitle":
      "Các giáo xứ, nhà nguyện, đền thánh, nhà thờ chính tòa và vương cung thánh đường Công Giáo. Dùng vị trí của bạn để tìm nơi gần nhất.",
    "parishes.directorySize.other": "Danh bạ có {count} giáo xứ.",
    "parishes.showDirectory": "Hiện toàn bộ danh bạ",
    "parishes.near.within": "Các giáo xứ gần bạn nhất, trong phạm vi {distance}.",
    "parishes.near.widened":
      "Chưa có giáo xứ nào trong phạm vi {distance}. Đây là những giáo xứ gần nhất, trong phạm vi {wider}.",
    "parishes.near.anywhere":
      "Chưa có giáo xứ nào trong phạm vi {distance}. Đây là những giáo xứ gần nhất mà chúng tôi có.",
    "parishes.near.none": "Danh bạ chưa có giáo xứ nào. Hãy quay lại sau.",
    "parishes.near.shown": "Đang hiện {shown} trong số {total} giáo xứ.",
    "parishes.near.moreFailed": "Không tải được các giáo xứ tiếp theo. Vui lòng thử lại.",
    "common.showMore": "Hiện thêm",
    "novenas.eyebrow": "Chín ngày cầu nguyện",
    "novenas.subtitle":
      "Tuần cửu nhật là lời cầu nguyện trong chín ngày, thường là liên tiếp, để xin một ơn riêng hoặc chuẩn bị cho một ngày lễ. Việc này noi theo chín ngày các Tông đồ cầu nguyện cùng Đức Maria giữa lễ Chúa Thăng Thiên và lễ Chúa Thánh Thần Hiện Xuống.",
    "devotions.novenaQuestion": "Bạn đang tìm một tuần cửu nhật?",
    "devotions.novenaLink": "Xem các tuần cửu nhật",
    "calendar.eyebrow": "Năm của Giáo hội",
    "calendar.subtitle":
      "Chu kỳ hằng năm của các mùa và các ngày được giữ trong truyền thống Kitô giáo.",
    "history.title": "Lịch sử Giáo hội",
    "history.description":
      "Dòng thời gian của Giáo hội Công Giáo từ lễ Chúa Thánh Thần Hiện Xuống đến nay: các công đồng, các thánh và các vị tử đạo, những cuộc ly giáo và canh tân, Huấn quyền và Đức Mẹ.",
    "list.empty": "Chưa có nội dung nào được đăng ở đây.",
    "errorPage.title": "Đã xảy ra lỗi",
    "errorPage.body":
      "Không thể hiển thị trang này do sự cố từ phía chúng tôi. Vui lòng thử lại sau giây lát, hoặc dùng menu phía trên để đến trang khác.",
    "errorPage.reference": "Mã tham chiếu: {code}",
    "profile.change.agreementNeeded":
      "Điều khoản và Điều kiện đã được cập nhật nên chưa có gì được thay đổi. Hãy đồng ý trong một thẻ mới, rồi quay lại đây và thử lại.",
    "profile.change.keptInBrowser":
      "Bạn đã bị đăng xuất nên lựa chọn này chỉ được giữ trong trình duyệt này.",
    "auth.error.agreementOutdated":
      "Điều khoản và Điều kiện đã được cập nhật trong khi trang này đang mở nên tài khoản của bạn chưa được tạo. Hãy nhập lại mật khẩu vào cả hai ô mật khẩu cùng tháng và năm sinh của bạn, rồi đồng ý với Điều khoản và Điều kiện đã cập nhật.",
    "account.deletion.doneTitle": "Đã xóa tài khoản",
    "agreement.earlierHeading": "Các phiên bản trước",
    "agreement.isEarlier": "Đây là một phiên bản trước. Hãy đọc [phiên bản hiện hành].",
  },
  ko: {
    "nav.submenu": "{name} 하위 메뉴",
    "popes.eyebrow": "로마의 주교",
    "popes.subtitle": "성 베드로의 후계자들입니다.",
    "popes.since": "{year}년부터",
    "saints.today.none": "이 날에 등록된 성인이 아직 없습니다.",
    "doctors.eyebrow": "교회의 위대한 스승들",
    "doctors.subtitle":
      "교회 학자는 저술과 가르침과 거룩한 삶으로 신학이나 교리에 뛰어나게 이바지하였다고 교회가 인정한 성인입니다.",
    "rites.eyebrow": "가톨릭교회",
    "rites.subtitle":
      "하나인 가톨릭교회의 전례 전통인 라틴(로마) 예법과 동방 가톨릭 예법들입니다. 저마다 고유한 역사를 지니고 있습니다.",
    "rites.yours": "나의 예법",
    "churchDocuments.eyebrow": "교도권",
    "churchDocuments.subtitle":
      "회칙, 공의회 문헌, 교리서, 교회법을 저마다 공식 출처 링크와 함께 모았습니다.",
    "ourLady.eyebrow": "복되신 동정 마리아",
    "ourLady.subtitle": "하느님의 어머니이신 마리아의 여러 칭호입니다.",
    "parishes.subtitle":
      "가톨릭 본당, 경당, 순례지, 주교좌성당, 대성전입니다. 내 위치를 사용해 가장 가까운 곳을 찾아보세요.",
    "parishes.directorySize.other": "목록에 본당 {count}곳이 있습니다.",
    "parishes.showDirectory": "전체 목록 보기",
    "parishes.near.within": "{distance} 안에서 가장 가까운 본당입니다.",
    "parishes.near.widened":
      "{distance} 안에는 아직 본당이 없습니다. {wider} 안에서 가장 가까운 본당은 다음과 같습니다.",
    "parishes.near.anywhere":
      "{distance} 안에는 아직 본당이 없습니다. 등록된 본당 가운데 가장 가까운 곳은 다음과 같습니다.",
    "parishes.near.none": "목록에 아직 본당이 없습니다. 나중에 다시 확인해 주세요.",
    "parishes.near.shown": "본당 {total}곳 가운데 {shown}곳을 표시합니다.",
    "parishes.near.moreFailed": "다음 본당을 불러오지 못했습니다. 다시 시도해 주세요.",
    "common.showMore": "더 보기",
    "novenas.eyebrow": "아홉 날의 기도",
    "novenas.subtitle":
      "9일 기도는 특별한 은총을 청하거나 축일을 준비하며 아홉 날 동안, 대개는 연이어 바치는 기도입니다. 주님 승천과 성령 강림 사이의 아홉 날을 사도들이 성모 마리아와 함께 기도하며 보낸 일을 따릅니다.",
    "devotions.novenaQuestion": "9일 기도를 찾으시나요?",
    "devotions.novenaLink": "9일 기도 보기",
    "calendar.eyebrow": "교회의 한 해",
    "calendar.subtitle": "그리스도교 전통에서 지키는 시기와 날들의 한 해 주기입니다.",
    "history.title": "교회사",
    "history.description":
      "성령 강림부터 오늘까지 가톨릭교회의 연대표: 공의회, 성인과 순교자, 분열과 개혁, 교도권, 성모 마리아.",
    "list.empty": "아직 게시된 내용이 없습니다.",
    "errorPage.title": "문제가 발생했습니다",
    "errorPage.body":
      "저희 쪽 문제로 이 페이지를 표시하지 못했습니다. 잠시 후 다시 시도하거나, 위의 메뉴에서 다른 페이지로 이동해 주세요.",
    "errorPage.reference": "참조 번호: {code}",
    "profile.change.agreementNeeded":
      "약관이 변경되어 아무것도 바뀌지 않았습니다. 새 탭에서 약관에 동의한 후 여기로 돌아와 다시 시도해 주세요.",
    "profile.change.keptInBrowser": "로그아웃되어 이 선택은 이 브라우저에만 저장됩니다.",
    "auth.error.agreementOutdated":
      "이 페이지가 열려 있는 동안 약관이 변경되어 계정이 만들어지지 않았습니다. 두 비밀번호 칸의 비밀번호와 출생 연월을 다시 입력한 후, 변경된 약관에 동의해 주세요.",
    "account.deletion.doneTitle": "계정 삭제됨",
    "agreement.earlierHeading": "이전 버전",
    "agreement.isEarlier": "이것은 이전 버전입니다. [현재 버전]을 읽어 주세요.",
  },
  zh: {
    "nav.submenu": "{name}子菜单",
    "popes.eyebrow": "罗马主教",
    "popes.subtitle": "圣伯多禄的继承人。",
    "popes.since": "自{year}年起",
    "saints.today.none": "这一天还没有收录圣人。",
    "doctors.eyebrow": "教会的伟大导师",
    "doctors.subtitle":
      "教会圣师是因其著作、教导和圣德，对神学或教义有卓越贡献而获教会认可的圣人。",
    "rites.eyebrow": "天主教会",
    "rites.subtitle": "同一天主教会的各种礼仪传统：拉丁（罗马）礼和东方天主教礼，各有自己的历史。",
    "rites.yours": "您的礼仪传统",
    "churchDocuments.eyebrow": "教会训导",
    "churchDocuments.subtitle":
      "通谕、大公会议文献、《天主教教理》和《天主教法典》，每一份都附有官方来源的链接。",
    "ourLady.eyebrow": "荣福童贞玛利亚",
    "ourLady.subtitle": "天主之母玛利亚的各种称号。",
    "parishes.subtitle":
      "天主教堂区、小堂、朝圣地、主教座堂和圣殿。使用您的位置，查找离您最近的地点。",
    "parishes.directorySize.other": "目录中有 {count} 个堂区。",
    "parishes.showDirectory": "显示完整目录",
    "parishes.near.within": "{distance}以内离您最近的堂区。",
    "parishes.near.widened": "{distance}以内还没有堂区。以下是{wider}以内离您最近的堂区。",
    "parishes.near.anywhere": "{distance}以内还没有堂区。以下是目录中离您最近的堂区。",
    "parishes.near.none": "目录中还没有堂区。请稍后再来查看。",
    "parishes.near.shown": "已显示 {total} 个堂区中的 {shown} 个。",
    "parishes.near.moreFailed": "无法加载后面的堂区，请重试。",
    "common.showMore": "显示更多",
    "novenas.eyebrow": "九天的祈祷",
    "novenas.subtitle":
      "九日敬礼是为期九天的祈祷，通常连续进行，为祈求某项特别的恩宠或准备一个庆日。它效法宗徒们在耶稣升天节与圣神降临节之间，与玛利亚一同祈祷的九天。",
    "devotions.novenaQuestion": "在寻找九日敬礼吗？",
    "devotions.novenaLink": "查看九日敬礼",
    "calendar.eyebrow": "教会年度",
    "calendar.subtitle": "基督徒传统中所遵守的节期与日子的年度循环。",
    "history.title": "教会历史",
    "history.description":
      "天主教会从圣神降临至今的大事年表：大公会议、圣人与殉道者、分裂与改革、教会训导以及圣母。",
    "list.empty": "此处尚未发布任何内容。",
    "errorPage.title": "出了点问题",
    "errorPage.body":
      "由于我们这边出现问题，无法显示此页面。请稍候片刻后重试，或使用上方的菜单前往其他页面。",
    "errorPage.reference": "参考编号：{code}",
    "profile.change.agreementNeeded":
      "条款和条件已更新，因此没有作出任何更改。请在新标签页中同意，然后返回此处重试。",
    "profile.change.keptInBrowser": "您已退出登录，因此该选择只保存在此浏览器中。",
    "auth.error.agreementOutdated":
      "此页面打开期间条款和条件已更新，因此您的账户尚未创建。请在两个密码栏中重新输入密码，并重新填写出生年月，然后同意更新后的条款和条件。",
    "account.deletion.doneTitle": "账户已删除",
    "agreement.earlierHeading": "以前的版本",
    "agreement.isEarlier": "这是以前的版本。请阅读[现行版本]。",
  },
};
