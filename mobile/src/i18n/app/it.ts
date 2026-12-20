import type { AppDict, BaseDict } from "./en";
import { s1it } from "./parts/s1/it";
import { s2it } from "./parts/s2/it";
import { s3it } from "./parts/s3/it";
import { v12ait } from "./parts/v12a/it";
import { v12bit } from "./parts/v12b/it";
import { v12cit } from "./parts/v12c/it";
import { v12dit } from "./parts/v12d/it";
import { v12eit } from "./parts/v12e/it";
import { v13ait } from "./parts/v13a/it";
import { v13bit } from "./parts/v13b/it";
import { v13cit } from "./parts/v13c/it";
import { v13dit } from "./parts/v13d/it";
import { v131ait } from "./parts/v131a/it";
import { v131bit } from "./parts/v131b/it";
import { v14it } from "./parts/v14/it";
import { v14ait } from "./parts/v14a/it";
import { v14bit } from "./parts/v14b/it";
import { v14cit } from "./parts/v14c/it";
import { v14dit } from "./parts/v14d/it";
import { v14eit } from "./parts/v14e/it";
import { v14fit } from "./parts/v14f/it";
import { v14git } from "./parts/v14g/it";
import { v14pathsit } from "./parts/v14paths/it";
import { v14hit } from "./parts/v14h/it";
import { v14netit } from "./parts/v14net/it";
import { v14keepit } from "./parts/v14keep/it";
import { v14formsit } from "./parts/v14forms/it";
import { v14voiceit } from "./parts/v14voice/it";
import { v14wit } from "./parts/v14w/it";
import { v15sit } from "./parts/v15s/it";
import { v15saveit } from "./parts/v15save/it";
import { v15pait } from "./parts/v15pa/it";
import { v15datait } from "./parts/v15data/it";
import { v15inboxit } from "./parts/v15inbox/it";
import { v15parishit } from "./parts/v15parish/it";
import { v15fixsacit } from "./parts/v15fixsac/it";
import { v15fixpait } from "./parts/v15fixpa/it";
import { v15polishpait } from "./parts/v15polishpa/it";
import { v15polishdatait } from "./parts/v15polishdata/it";
import { v15r4polishit } from "./parts/v15r4polish/it";
import { v15r4offlineit } from "./parts/v15r4offline/it";
import { v15r5bellit } from "./parts/v15r5bell/it";
import { v15r7offlineit } from "./parts/v15r7offline/it";
import { v15r7engineit } from "./parts/v15r7engine/it";
import { v15r7polishit } from "./parts/v15r7polish/it";
import { v15r8quietit } from "./parts/v15r8quiet/it";

const base: BaseDict = {
  "tabs.today": "Oggi",
  "tabs.calendar": "Calendario",
  "nav.back": "Indietro",
  "nav.close": "Chiudi",
  "appearance.light": "Chiaro",
  "appearance.dark": "Scuro",
  "appearance.system": "Come il dispositivo",
  "language.followPhone": "Come il dispositivo",
  "loading.what": "Caricamento: {what}",
  "offline.showingSaved": "Sei offline. Ecco ciò che è salvato su questo dispositivo.",
  "offline.nothingSaved": "Sei offline e questo non è ancora salvato su questo dispositivo.",
  "offline.title": "Non salvato su questo dispositivo",
  "error.generic": "Qualcosa è andato storto. Riprova.",
  "error.title": "Impossibile aprire questa pagina",
  "error.retry": "Riprova",
  "error.withdrawn": "Questa pagina non è più pubblicata.",
  "notFound.title": "Pagina non trovata",
  "notFound.body": "Questa pagina non è in Via Fidei. Potrebbe essere stata spostata.",
  "notFound.action": "Vai a Oggi",
  "liturgical.label": "Colore liturgico",
  "liturgical.white": "Bianco",
  "liturgical.green": "Verde",
  "liturgical.violet": "Viola",
  "liturgical.red": "Rosso",
  "liturgical.rose": "Rosaceo",
  "liturgical.black": "Nero",
  "liturgical.gold": "Oro",
  "liturgical.unknown": "Non indicato",
  "common.share": "Condividi",
  "item.machineTranslated": "Alcune parti di questa pagina sono una traduzione automatica.",
  "search.label": "Cerca in Via Fidei",
  "common.opensBrowser": "Si apre nel browser.",
  "blocks.mentionHint": "Apre questa preghiera.",
  "item.onThisPage": "In questa pagina",
  "item.jumpHint": "Va a questa parte della pagina.",
  "item.prayers": "Preghiere",
  "item.related": "Correlati",
  "item.fullText": "Leggi il testo ufficiale",
  "item.stepByStep": "Guida passo per passo",
  "item.shareHint": "Condivide il link etviafidei.com di questa pagina.",
  "item.favoriteHint": "Salva questa pagina nei Preferiti su questo dispositivo.",
  "item.favorited": "Aggiunto ai Preferiti: {title}.",
  "item.unfavorited": "Rimosso dai Preferiti: {title}.",
  "prayer.machine": "Traduzione automatica",
  "prayer.instruction": "Indicazione: {text}",
  "prayer.versicle": "Versetto: {text}",
  "prayer.response": "Risposta: {text}",
  "novena.intention": "Intenzione",
  "novena.prayersOfDay": "Preghiere del giorno",
  "novena.authorizedText": "Testo autorizzato del {day}",
  "novena.authorizedTextShort": "Testo autorizzato",
  "guide.steps": "{count} passi",
  "rosary.mysteries": "I misteri",
  "rosary.mystery": "Mistero {n}: {name}",
  "rosary.fruit": "Frutto: {fruit}",
  "rosary.prayedOn": "{name}: si pregano il {days}.",
  "prayAlong.heading": "Pregare insieme",
  "readings.choose": "Scegli: {label}",
  "readings.noText":
    "Il testo verificato delle letture di questo giorno non è ancora disponibile nella traduzione di pubblico dominio usata qui. Sotto sono indicate le citazioni.",
  "readings.douayCredit":
    "Testo biblico: la traduzione Douay-Rheims (Challoner), di pubblico dominio. La numerazione dei versetti del Lezionario è riportata a quella della Douay-Rheims (Vulgata).",
  "readings.sourceLink": "Letture del giorno: {source}",
  "today.prayerOfTheDay": "Preghiera del giorno",
  "today.refresh": "Trascina per aggiornare",
  "search.exact": "Corrispondenze esatte",
  "search.more": "Altri risultati",
  "list.showMore": "Mostra altro",
  "list.shownOf": "{shown} di {total}",
  "list.moreFailed": "Non è stato possibile caricare la pagina successiva. Riprova.",
  "list.empty": "Qui non è ancora pubblicato nulla.",
  "list.filterBy": "Filtra: {title}",
  "list.filter": "Filtra",
  "history.readDocument": "Leggi il documento: {title}",
  "calendar.church": "Chiesa",
  "calendar.churchHint": "Sceglie la Chiesa di cui si mostra il calendario.",
  "calendar.churchNote":
    "Oggi e il Calendario seguono la Chiesa che scegli. Se il calendario proprio di una Chiesa non è ancora in Via Fidei, l’app lo dice invece di mostrare i giorni di un’altra Chiesa.",
  "calendar.notAvailable": "Il calendario di questa Chiesa non è ancora disponibile in Via Fidei.",
  "calendar.chooseDate": "Scegli una data",
  "calendar.goToToday": "Vai a oggi",
  "calendar.alreadyToday": "Oggi è già mostrato.",
  "calendar.previousMonth": "Mese precedente",
  "calendar.nextMonth": "Mese successivo",
  "parish.mine": "Mia parrocchia",
  "parish.unpin": "Rimuovi come mia parrocchia",
  "parish.near": "Vicino a me",
  "parish.locationDenied":
    "Via Fidei non può vedere la tua posizione, quindi non può elencare le parrocchie vicine. Puoi comunque cercare per nome o luogo qui sotto.",
  "parish.openSettings": "Apri Impostazioni",
  "parish.nearFound": "{count} parrocchie vicino a te.",
  "parish.nearNone": "Nessuna parrocchia trovata vicino a te.",
  "parish.widened": "Nessuna era vicina, quindi la ricerca è stata estesa a {km} km.",
  "parish.widenedAnywhere": "Nessuna entro 800 km; queste sono le più vicine.",
  "parish.search": "Trova una parrocchia",
  "parish.address": "Indirizzo",
  "parish.directions": "Indicazioni",
  "parish.directionsHint": "Apre Mappe.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Promemoria",
  "profile.downloads": "Download offline",
  "profile.support": "Assistenza",
  "profile.shareApp": "Condividi Via Fidei",
  "profile.shareAppDetail": "Un link per scaricare Via Fidei",
  "profile.shareAppTitle": "Scarica Via Fidei",
  "profile.prayerLanguageAuto": "Come sceglie ogni preghiera",
  "profile.prayerLanguageNote":
    "Le preghiere si aprono in questa lingua quando Via Fidei la ha. Il latino e il greco sono i testi ricevuti della Chiesa.",
  "profile.speed": "Velocità",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Salvati su questo dispositivo. Accedi, e i tuoi preferiti ti seguiranno sugli altri dispositivi e sul sito.",
  "favorites.empty":
    "Ancora niente. Scegli «Preferito» su una preghiera, un santo o una guida per tenere qui la pagina.",
  "church.roman": "Romana (latina)",
  "church.byzantine": "Bizantina",
  "church.maronite": "Maronita",
  "church.chaldean": "Caldea",
  "church.coptic": "Copta",
  "church.syro-malabar": "Siro-malabarese",
  "church.syro-malankara": "Siro-malankarese",
  "church.armenian": "Armena",
  "church.ethiopic": "Etiope",
  "church.eritrean": "Eritrea",
  "church.melkite": "Greco-melchita",
  "church.ukrainian": "Greco-cattolica ucraina",
  "church.ruthenian": "Rutena",
  "church.romanian": "Greco-cattolica romena",
  "church.greek": "Greca",
  "church.italo-albanian": "Italo-albanese",
  "church.hungarian": "Greco-cattolica ungherese",
  "church.slovak": "Greco-cattolica slovacca",
  "church.bulgarian": "Greco-cattolica bulgara",
  "church.croatian-serbian": "Greco-cattolica di Križevci (Croazia e Serbia)",
  "church.macedonian": "Greco-cattolica macedone",
  "church.albanian": "Greco-cattolica albanese",
  "church.belarusian": "Greco-cattolica bielorussa",
  "church.russian": "Greco-cattolica russa",
  "church.syriac": "Siro-cattolica",
  "account.offline": "Sei offline. Connettiti a internet e riprova.",
  "account.error.placeholderName": "Scrivi il tuo vero nome e cognome.",
  "account.signedOut": "Sei uscito. I tuoi preferiti restano su questo dispositivo.",
  "account.deleted":
    "Il tuo account è stato eliminato. Anche i preferiti, la parrocchia e i promemoria sono stati tolti da questo dispositivo.",
  "account.syncNote":
    "Con un account, preferiti, impostazioni e La mia parrocchia ti seguono sugli altri telefoni e sul sito.",
  "account.forgot.websiteNote":
    "Il link nell'email apre il sito di Via Fidei, dove scegli una nuova password.",
  "account.age.invalid": "Scegli il mese e l’anno di nascita.",
  "account.agreementChanged":
    "L'Accordo Via Fidei è appena cambiato. Leggilo e accettalo di nuovo.",
  "account.agreementNotNow": "Non ora (esce dall'account)",
  "account.agreementHeldSignedOut":
    "Sei uscito. Accetta l'Accordo Via Fidei quando accedi per usare il tuo account.",
  "account.agreementHeld":
    "Preferiti e impostazioni dell'account sono in pausa finché non accetti l'Accordo Via Fidei attuale.",
  "account.continue": "Continua",
  "account.keepAccount": "Mantieni il mio account",
  "prayAlong.waitingNetwork": "La connessione si è interrotta. La preghiera riprende appena torna.",
  "prayAlong.offlineNotDownloaded":
    "Sei offline e l'audio di questa preghiera non è scaricato. Scaricalo in Profilo, Download, per pregare offline.",
  "profile.audioNoteLive": "Voce e velocità valgono ogni volta che preghi con l'audio.",
  "reminders.denied":
    "Le notifiche di Via Fidei sono disattivate. Attivale in Impostazioni per ricevere i promemoria.",
  "reminders.readings.detail":
    "Ogni giorno alle {time}, con le letture del giorno della tua Chiesa. Finché è attivo si scarica una settimana alla volta.",
  "reminders.readings.saved": "Letture salvate su questo dispositivo per {count} giorni.",
  "reminders.readings.title": "Letture di oggi",
  "reminders.readings.body": "Apri le letture del giorno.",
  "reminders.saved": "Promemoria salvato.",
  "reminders.savedPrayer":
    "Promemoria salvato. La preghiera è nei preferiti e viene scaricata per l'uso offline.",
  "reminders.kind.general": "Un momento di preghiera",
  "reminders.kind.rosary": "Il Rosario",
  "reminders.kind.chaplet": "La Coroncina della Divina Misericordia",
  "reminders.kind.prayer": "Una preghiera precisa",
  "reminders.body.general": "Un momento per pregare con Via Fidei.",
  "reminders.body.rosary": "È l'ora di pregare il Rosario.",
  "reminders.body.chaplet": "È l'ora di pregare la Coroncina della Divina Misericordia.",
  "reminders.body.prayer": "È l'ora di pregare.",
  "reminders.body.hour": "È l'ora di pregare quest'Ora della Liturgia delle Ore.",
  "reminders.choosePrayer": "Scegli la preghiera",
  "reminders.howOften": "Ogni quanto",
  "reminders.daily": "Ogni giorno",
  "reminders.weekly": "Ogni settimana",
  "reminders.biweekly": "Ogni due settimane",
  "reminders.onDay": "Giorno",
  "reminders.time": "Orario",
  "reminders.when.daily": "Ogni giorno alle {time}",
  "reminders.when.weekly": "Ogni {day} alle {time}",
  "reminders.when.biweekly": "Ogni due settimane, di {day}, alle {time}",
  "hours.office-of-readings": "Ufficio delle letture",
  "hours.morning": "Lodi mattutine",
  "hours.midmorning": "Terza",
  "hours.midday": "Sesta",
  "hours.midafternoon": "Nona",
  "hours.evening": "Vespri",
  "hours.night": "Compieta",
  "hours.fullText": "Il testo approvato completo",
  "time.hour": "Ora",
  "time.minutes": "Minuti",
  "downloads.lede":
    "Pagine e il loro audio di preghiera salvati su questo dispositivo, pronti in modalità aereo.",
  "downloads.empty":
    "Ancora nessun download. Scegli «Scarica per offline» su una preghiera, una guida o una novena.",
  "downloads.total": "{count} scaricati, {size} in tutto",
  "downloads.withAudio": "Con audio",
  "downloads.audioPending": "Audio ancora in preparazione",
  "downloads.update": "Aggiorna {title}",
  "downloads.remove": "Rimuovi {title}",
  "downloads.removed": "Rimosso da questo dispositivo: {title}.",
  "downloads.updated": "Aggiornato: {title}.",
  "downloads.failed": "Impossibile scaricare {title}. Controlla la connessione e riprova.",
  "downloads.done": "Scaricato per l’uso offline: {title}.",
  "downloads.download": "Scarica per offline",
  "downloads.downloadHint": "Salva questa pagina e il suo audio su questo dispositivo.",
  "downloads.saved": "Scaricato",
  "downloads.savedHint": "Apre i tuoi download.",
  "downloads.airplane":
    "Le pagine scaricate si aprono e pregano con te in modalità aereo. Via Fidei cerca modifiche circa una volta a settimana.",
  "prayAlong.otherVoiceOffline":
    "Sei offline, quindi questa preghiera viene letta con la voce con cui è stata scaricata. Verrà scaricata di nuovo con la voce scelta appena tornerai online.",
  "account.agreementUnreachable":
    "Non è stato possibile caricare l'Accordo di Via Fidei, quindi l'account non è stato ancora creato. Controlla la connessione e riprova.",
  "reminders.exact.note":
    "Su questo dispositivo i promemoria potrebbero arrivare con qualche minuto di ritardo. Per riceverli all’ora esatta, consenti «Sveglie e promemoria» per Via Fidei.",
  "reminders.exact.allow": "Consenti orari esatti",
  "reminders.exact.on": "I promemoria arriveranno all'ora esatta.",
  "account.age.notChosen": "Non scelto",
  "sources.forLede":
    "Le fonti su cui si basa questa pagina, con le pagine consultate e la licenza di ciascuna.",
  "sources.none": "Non sono ancora indicate fonti per questa pagina.",
  "reminders.readings.unavailable":
    "Le letture del giorno non sono ancora disponibili per questa Chiesa.",
  "favorites.synced":
    "Salvati nel tuo account: i tuoi preferiti ti seguono sugli altri dispositivi e sul sito.",
  "favorites.withdrawn": "Non è più disponibile.",
  "favorites.removeFromFavorites": "Rimuovi dai preferiti",
  "favorites.removeShort": "Rimuovi",
  "favorites.removeNamed": "Rimuovi {title} dai preferiti",
  "favorites.removed": "Rimosso dai preferiti: {title}.",
  "a11y.collapsed": "compresso",
  "a11y.openHint": "Si apre qui, in questa pagina.",
  "a11y.closeHint": "Lo richiude.",
  "account.checkThisBox": "Seleziona questa casella per continuare.",
  "account.delete.onThisPhone":
    "Su questo dispositivo, Via Fidei toglie anche i tuoi preferiti, la tua parrocchia, i tuoi promemoria e la lingua di preghiera, la voce e la velocità. L’aspetto, la lingua e i download restano.",
  "account.error.networkHeld":
    "Da questa rete sono arrivate troppe password errate, quindi l’accesso da questa rete è sospeso {duration}. Il tuo account non è bloccato. Per accedere subito, reimposta la password, oppure riprova da un’altra rete, come i dati mobili.",
  "account.networkHeld.minutes.one": "per {count} minuto",
  "account.networkHeld.minutes.few": "per {count} minuti",
  "account.networkHeld.minutes.many": "per {count} minuti",
  "account.networkHeld.minutes.other": "per {count} minuti",
  "account.networkHeld.minutes.unknown": "per qualche minuto",
  "parish.withdrawn.mine": "La tua parrocchia, {name}, non è più nell’elenco.",
  "parish.withdrawn.page": "Questa parrocchia non è più nell’elenco.",
  "parish.withdrawn.reason.closed": "Ha chiuso.",
  "parish.withdrawn.reason.not_in_communion": "Non è in piena comunione con la Chiesa cattolica.",
  "parish.withdrawn.reason.not_catholic": "Non è una chiesa cattolica.",
  "parish.withdrawn.reason.duplicate": "Compariva due volte.",
  "parish.withdrawn.choose": "Scegli un’altra parrocchia",
  "parish.withdrawn.chooseHint": "Va a «Trova una parrocchia».",
  "parish.withdrawn.dismiss": "Ignora",
  "parish.withdrawn.dismissHint":
    "Nasconde questo avviso. «Mia parrocchia» resta vuota finché non scegli una parrocchia.",
  "parish.withdrawn.dismissed": "Avviso nascosto.",
  "parish.moved": "{old} ora compare come {new}.",
  "prayAlong.pauseShort": "Pausa",
  "prayAlong.resumeShort": "Riprendi",
  "prayAlong.stopShort": "Interrompi",
  "downloads.updateShort": "Aggiorna",
  "downloads.removeShort": "Rimuovi",
};

export const it: AppDict = {
  ...base,
  ...s1it,
  ...s2it,
  ...s3it,
  ...v12ait,
  ...v12bit,
  ...v12cit,
  ...v12dit,
  ...v12eit,
  ...v13ait,
  ...v13bit,
  ...v13cit,
  ...v13dit,
  ...v131ait,
  ...v131bit,
  ...v14it,
  ...v14ait,
  ...v14bit,
  ...v14cit,
  ...v14dit,
  ...v14eit,
  ...v14fit,
  ...v14git,
  ...v14pathsit,
  ...v14hit,
  ...v14netit,
  ...v14keepit,
  ...v14formsit,
  ...v14voiceit,
  ...v14wit,
  ...v15sit,
  ...v15saveit,
  ...v15pait,
  ...v15datait,
  ...v15inboxit,
  ...v15parishit,
  ...v15fixsacit,
  ...v15fixpait,
  ...v15polishpait,
  ...v15polishdatait,
  ...v15r4polishit,
  ...v15r4offlineit,
  ...v15r5bellit,
  ...v15r7offlineit,
  ...v15r7engineit,
  ...v15r7polishit,
  ...v15r8quietit,
};
