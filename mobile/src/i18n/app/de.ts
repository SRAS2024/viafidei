import type { AppDict, BaseDict } from "./en";
import { s1de } from "./parts/s1/de";
import { s2de } from "./parts/s2/de";
import { s3de } from "./parts/s3/de";
import { v12ade } from "./parts/v12a/de";
import { v12bde } from "./parts/v12b/de";
import { v12cde } from "./parts/v12c/de";
import { v12dde } from "./parts/v12d/de";
import { v12ede } from "./parts/v12e/de";
import { v13ade } from "./parts/v13a/de";
import { v13bde } from "./parts/v13b/de";
import { v13cde } from "./parts/v13c/de";
import { v13dde } from "./parts/v13d/de";
import { v131ade } from "./parts/v131a/de";
import { v131bde } from "./parts/v131b/de";
import { v14de } from "./parts/v14/de";
import { v14ade } from "./parts/v14a/de";
import { v14bde } from "./parts/v14b/de";
import { v14cde } from "./parts/v14c/de";
import { v14dde } from "./parts/v14d/de";
import { v14ede } from "./parts/v14e/de";
import { v14fde } from "./parts/v14f/de";
import { v14gde } from "./parts/v14g/de";
import { v14pathsde } from "./parts/v14paths/de";
import { v14hde } from "./parts/v14h/de";
import { v14netde } from "./parts/v14net/de";
import { v14keepde } from "./parts/v14keep/de";
import { v14formsde } from "./parts/v14forms/de";
import { v14voicede } from "./parts/v14voice/de";
import { v14wde } from "./parts/v14w/de";
import { v15sde } from "./parts/v15s/de";
import { v15savede } from "./parts/v15save/de";
import { v15pade } from "./parts/v15pa/de";
import { v15datade } from "./parts/v15data/de";
import { v15inboxde } from "./parts/v15inbox/de";
import { v15parishde } from "./parts/v15parish/de";
import { v15fixsacde } from "./parts/v15fixsac/de";
import { v15fixpade } from "./parts/v15fixpa/de";
import { v15polishpade } from "./parts/v15polishpa/de";
import { v15polishdatade } from "./parts/v15polishdata/de";
import { v15r4polishde } from "./parts/v15r4polish/de";
import { v15r4offlinede } from "./parts/v15r4offline/de";
import { v15r5bellde } from "./parts/v15r5bell/de";
import { v15r7offlinede } from "./parts/v15r7offline/de";
import { v15r7enginede } from "./parts/v15r7engine/de";
import { v15r7polishde } from "./parts/v15r7polish/de";
import { v15r8quietde } from "./parts/v15r8quiet/de";

const base: BaseDict = {
  "tabs.today": "Heute",
  "tabs.calendar": "Kalender",
  "nav.back": "Zurück",
  "nav.close": "Schließen",
  "appearance.light": "Hell",
  "appearance.dark": "Dunkel",
  "appearance.system": "Wie das Gerät",
  "language.followPhone": "Wie das Gerät",
  "loading.what": "{what} wird geladen",
  "offline.showingSaved": "Sie sind offline. Angezeigt wird, was auf diesem Gerät gespeichert ist.",
  "offline.nothingSaved": "Sie sind offline, und dies ist noch nicht auf diesem Gerät gespeichert.",
  "offline.title": "Nicht auf diesem Gerät gespeichert",
  "error.generic": "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.",
  "error.title": "Diese Seite konnte nicht geöffnet werden",
  "error.retry": "Erneut versuchen",
  "error.withdrawn": "Diese Seite ist nicht mehr veröffentlicht.",
  "notFound.title": "Seite nicht gefunden",
  "notFound.body": "Diese Seite ist nicht in Via Fidei. Vielleicht wurde sie verschoben.",
  "notFound.action": "Zu Heute",
  "liturgical.label": "Liturgische Farbe",
  "liturgical.white": "Weiß",
  "liturgical.green": "Grün",
  "liturgical.violet": "Violett",
  "liturgical.red": "Rot",
  "liturgical.rose": "Rosa",
  "liturgical.black": "Schwarz",
  "liturgical.gold": "Gold",
  "liturgical.unknown": "Nicht angegeben",
  "common.share": "Teilen",
  "item.machineTranslated": "Teile dieser Seite sind eine maschinelle Übersetzung.",
  "search.label": "Via Fidei durchsuchen",
  "common.opensBrowser": "Öffnet sich im Browser.",
  "blocks.mentionHint": "Öffnet dieses Gebet.",
  "item.onThisPage": "Auf dieser Seite",
  "item.jumpHint": "Springt zu diesem Teil der Seite.",
  "item.prayers": "Gebete",
  "item.related": "Verwandt",
  "item.fullText": "Den offiziellen Text lesen",
  "item.stepByStep": "Schritt-für-Schritt-Anleitung",
  "item.shareHint": "Teilt den etviafidei.com-Link dieser Seite.",
  "item.favoriteHint": "Behält diese Seite in den Favoriten auf diesem Gerät.",
  "item.favorited": "„{title}“ zu den Favoriten hinzugefügt.",
  "item.unfavorited": "„{title}“ aus den Favoriten entfernt.",
  "prayer.machine": "Maschinelle Übersetzung",
  "prayer.instruction": "Hinweis: {text}",
  "prayer.versicle": "Vers: {text}",
  "prayer.response": "Antwort: {text}",
  "novena.intention": "Anliegen",
  "novena.prayersOfDay": "Gebete des Tages",
  "novena.authorizedText": "Autorisierter Text von {day}",
  "novena.authorizedTextShort": "Autorisierter Text",
  "guide.steps": "{count} Schritte",
  "rosary.mysteries": "Die Geheimnisse",
  "rosary.mystery": "Geheimnis {n}: {name}",
  "rosary.fruit": "Frucht: {fruit}",
  "rosary.prayedOn": "{name}: gebetet am {days}.",
  "prayAlong.heading": "Mitbeten",
  "readings.choose": "Auswählen: {label}",
  "readings.noText":
    "Der geprüfte Text der Lesungen dieses Tages liegt in der hier verwendeten gemeinfreien Übersetzung noch nicht vor. Die Stellenangaben stehen unten.",
  "readings.douayCredit":
    "Bibeltext: die Douay-Rheims-Übersetzung (Challoner), gemeinfrei. Die Verszählung des Lektionars ist auf die der Douay-Rheims (Vulgata) übertragen.",
  "readings.sourceLink": "Lesungen des Tages: {source}",
  "today.prayerOfTheDay": "Gebet des Tages",
  "today.refresh": "Zum Aktualisieren ziehen",
  "search.exact": "Genaue Treffer",
  "search.more": "Weitere Ergebnisse",
  "list.showMore": "Mehr anzeigen",
  "list.shownOf": "{shown} von {total}",
  "list.moreFailed": "Die nächste Seite konnte nicht geladen werden. Bitte erneut versuchen.",
  "list.empty": "Hier ist noch nichts veröffentlicht.",
  "list.filterBy": "Filtern: {title}",
  "list.filter": "Filtern",
  "history.readDocument": "Dokument lesen: {title}",
  "calendar.church": "Kirche",
  "calendar.churchHint": "Wählt die Kirche, deren Kalender angezeigt wird.",
  "calendar.churchNote":
    "Heute und der Kalender folgen der Kirche, die Sie wählen. Ist der eigene Kalender einer Kirche noch nicht in Via Fidei, sagt die App das, statt die Tage einer anderen Kirche zu zeigen.",
  "calendar.notAvailable": "Der Kalender dieser Kirche ist in Via Fidei noch nicht verfügbar.",
  "calendar.chooseDate": "Datum wählen",
  "calendar.goToToday": "Zu heute",
  "calendar.alreadyToday": "Heute wird bereits angezeigt.",
  "calendar.previousMonth": "Vorheriger Monat",
  "calendar.nextMonth": "Nächster Monat",
  "parish.mine": "Meine Pfarrei",
  "parish.unpin": "Nicht mehr meine Pfarrei",
  "parish.near": "In meiner Nähe",
  "parish.locationDenied":
    "Via Fidei kann Ihren Standort nicht sehen und daher keine Pfarreien in der Nähe zeigen. Sie können unten weiterhin nach Name oder Ort suchen.",
  "parish.openSettings": "Einstellungen öffnen",
  "parish.nearFound": "{count} Pfarreien in Ihrer Nähe.",
  "parish.nearNone": "In Ihrer Nähe wurden keine Pfarreien gefunden.",
  "parish.widened": "In der Nähe war keine, daher wurde die Suche auf {km} km erweitert.",
  "parish.widenedAnywhere": "Keine im Umkreis von 800 km; dies sind die nächstgelegenen.",
  "parish.search": "Pfarrei finden",
  "parish.address": "Adresse",
  "parish.directions": "Route",
  "parish.directionsHint": "Öffnet Karten.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Erinnerungen",
  "profile.downloads": "Downloads für offline",
  "profile.support": "Hilfe",
  "profile.shareApp": "Via Fidei teilen",
  "profile.shareAppDetail": "Ein Link zum Herunterladen von Via Fidei",
  "profile.shareAppTitle": "Via Fidei herunterladen",
  "profile.prayerLanguageAuto": "Wie jedes Gebet es wählt",
  "profile.prayerLanguageNote":
    "Gebete öffnen sich in dieser Sprache, wo Via Fidei sie hat. Latein und Griechisch sind die überlieferten Texte der Kirche.",
  "profile.speed": "Geschwindigkeit",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Auf diesem Gerät gespeichert. Melden Sie sich an, dann begleiten Ihre Favoriten Sie auf Ihre anderen Geräte und auf die Website.",
  "favorites.empty":
    "Noch nichts. Wählen Sie bei einem Gebet, einem Heiligen oder einer Anleitung „Favorit“, um die Seite hier zu behalten.",
  "church.roman": "Römisch (lateinisch)",
  "church.byzantine": "Byzantinisch",
  "church.maronite": "Maronitisch",
  "church.chaldean": "Chaldäisch",
  "church.coptic": "Koptisch",
  "church.syro-malabar": "Syro-malabarisch",
  "church.syro-malankara": "Syro-malankarisch",
  "church.armenian": "Armenisch",
  "church.ethiopic": "Äthiopisch",
  "church.eritrean": "Eritreisch",
  "church.melkite": "Melkitisch",
  "church.ukrainian": "Ukrainisch griechisch-katholisch",
  "church.ruthenian": "Ruthenisch",
  "church.romanian": "Rumänisch griechisch-katholisch",
  "church.greek": "Griechisch",
  "church.italo-albanian": "Italo-albanisch",
  "church.hungarian": "Ungarisch griechisch-katholisch",
  "church.slovak": "Slowakisch griechisch-katholisch",
  "church.bulgarian": "Bulgarisch griechisch-katholisch",
  "church.croatian-serbian": "Griechisch-katholisch von Križevci (Kroatien und Serbien)",
  "church.macedonian": "Mazedonisch griechisch-katholisch",
  "church.albanian": "Albanisch griechisch-katholisch",
  "church.belarusian": "Belarussisch griechisch-katholisch",
  "church.russian": "Russisch griechisch-katholisch",
  "church.syriac": "Syrisch",
  "account.offline":
    "Sie sind offline. Verbinden Sie sich mit dem Internet und versuchen Sie es erneut.",
  "account.error.placeholderName": "Bitte geben Sie Ihren richtigen Vor- und Nachnamen ein.",
  "account.signedOut": "Sie sind abgemeldet. Ihre Favoriten bleiben auf diesem Gerät.",
  "account.deleted":
    "Ihr Konto wurde gelöscht. Ihre Favoriten, Ihre Pfarrei und Ihre Erinnerungen wurden auch von diesem Gerät entfernt.",
  "account.syncNote":
    "Mit einem Konto begleiten Sie Favoriten, Einstellungen und Meine Pfarrei auf anderen Telefonen und auf der Website.",
  "account.forgot.websiteNote":
    "Der Link in der E-Mail öffnet die Via-Fidei-Website, auf der Sie ein neues Passwort wählen.",
  "account.age.invalid": "Bitte wählen Sie Monat und Jahr Ihrer Geburt.",
  "account.agreementChanged":
    "Die Via-Fidei-Vereinbarung wurde gerade geändert. Bitte lesen Sie sie und stimmen Sie erneut zu.",
  "account.agreementNotNow": "Nicht jetzt (meldet vom Konto ab)",
  "account.agreementHeldSignedOut":
    "Sie sind abgemeldet. Stimmen Sie bei der Anmeldung der Via-Fidei-Vereinbarung zu, um Ihr Konto zu nutzen.",
  "account.agreementHeld":
    "Favoriten und Einstellungen Ihres Kontos ruhen, bis Sie der aktuellen Via-Fidei-Vereinbarung zustimmen.",
  "account.continue": "Weiter",
  "account.keepAccount": "Mein Konto behalten",
  "prayAlong.waitingNetwork":
    "Die Verbindung ist unterbrochen. Das Mitbeten geht weiter, sobald sie zurück ist.",
  "prayAlong.offlineNotDownloaded":
    "Sie sind offline, und der Ton dieses Gebets ist nicht geladen. Laden Sie ihn unter Profil, Downloads, um offline mitzubeten.",
  "profile.audioNoteLive": "Stimme und Geschwindigkeit gelten jedes Mal, wenn Sie mitbeten.",
  "reminders.denied":
    "Mitteilungen für Via Fidei sind aus. Schalten Sie sie in den Einstellungen ein, um Erinnerungen zu erhalten.",
  "reminders.readings.detail":
    "Täglich um {time} mit den Tageslesungen Ihrer Kirche. Solange es an ist, wird jeweils eine Woche geladen.",
  "reminders.readings.saved": "Lesungen für {count} Tage auf diesem Gerät gespeichert.",
  "reminders.readings.title": "Lesungen von heute",
  "reminders.readings.body": "Öffnen Sie die Lesungen des Tages.",
  "reminders.saved": "Erinnerung gespeichert.",
  "reminders.savedPrayer":
    "Erinnerung gespeichert. Das Gebet ist in Ihren Favoriten und wird für offline geladen.",
  "reminders.kind.general": "Ein Moment des Gebets",
  "reminders.kind.rosary": "Der Rosenkranz",
  "reminders.kind.chaplet": "Der Barmherzigkeitsrosenkranz",
  "reminders.kind.prayer": "Ein bestimmtes Gebet",
  "reminders.body.general": "Ein Moment zum Beten mit Via Fidei.",
  "reminders.body.rosary": "Zeit, den Rosenkranz zu beten.",
  "reminders.body.chaplet": "Zeit, den Barmherzigkeitsrosenkranz zu beten.",
  "reminders.body.prayer": "Zeit zu beten.",
  "reminders.body.hour": "Zeit, diese Hore des Stundengebets zu beten.",
  "reminders.choosePrayer": "Gebet wählen",
  "reminders.howOften": "Wie oft",
  "reminders.daily": "Täglich",
  "reminders.weekly": "Wöchentlich",
  "reminders.biweekly": "Alle zwei Wochen",
  "reminders.onDay": "Tag",
  "reminders.time": "Uhrzeit",
  "reminders.when.daily": "Täglich um {time}",
  "reminders.when.weekly": "Jeden {day} um {time}",
  "reminders.when.biweekly": "Alle zwei Wochen am {day} um {time}",
  "hours.office-of-readings": "Lesehore",
  "hours.morning": "Laudes",
  "hours.midmorning": "Terz",
  "hours.midday": "Sext",
  "hours.midafternoon": "Non",
  "hours.evening": "Vesper",
  "hours.night": "Komplet",
  "hours.fullText": "Der vollständige approbierte Text",
  "time.hour": "Stunde",
  "time.minutes": "Minuten",
  "downloads.lede": "Seiten und ihr Gebetston auf diesem Gerät, bereit im Flugmodus.",
  "downloads.empty":
    "Noch nichts geladen. Wählen Sie bei einem Gebet, einer Anleitung oder einer Novene „Für offline laden“.",
  "downloads.total": "{count} geladen, insgesamt {size}",
  "downloads.withAudio": "Mit Audio",
  "downloads.audioPending": "Audio wird noch vorbereitet",
  "downloads.update": "„{title}“ aktualisieren",
  "downloads.remove": "„{title}“ entfernen",
  "downloads.removed": "„{title}“ wurde von diesem Gerät entfernt.",
  "downloads.updated": "„{title}“ ist aktuell.",
  "downloads.failed":
    "„{title}“ konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
  "downloads.done": "„{title}“ ist für offline geladen.",
  "downloads.download": "Für offline laden",
  "downloads.downloadHint": "Behält diese Seite und ihr Audio auf diesem Gerät.",
  "downloads.saved": "Geladen",
  "downloads.savedHint": "Öffnet Ihre Downloads.",
  "downloads.airplane":
    "Geladene Seiten öffnen sich und beten im Flugmodus mit. Via Fidei sucht etwa einmal pro Woche nach Änderungen.",
  "prayAlong.otherVoiceOffline":
    "Sie sind offline, daher erklingt dieses Gebet in der Stimme, mit der es heruntergeladen wurde. Sobald Sie wieder online sind, wird es in der gewählten Stimme neu heruntergeladen.",
  "account.agreementUnreachable":
    "Die Via-Fidei-Vereinbarung konnte nicht geladen werden, daher wurde noch kein Konto erstellt. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
  "reminders.exact.note":
    "Erinnerungen können auf diesem Gerät einige Minuten zu spät kommen. Damit sie genau pünktlich kommen, erlauben Sie Via Fidei „Wecker und Erinnerungen“.",
  "reminders.exact.allow": "Genaue Zeiten erlauben",
  "reminders.exact.on": "Erinnerungen kommen jetzt genau pünktlich.",
  "account.age.notChosen": "Nicht gewählt",
  "sources.forLede":
    "Die Quellen, auf die sich diese Seite stützt, mit den gelesenen Seiten und der Lizenz jeder Quelle.",
  "sources.none": "Für diese Seite sind noch keine Quellen angegeben.",
  "reminders.readings.unavailable": "Die Tageslesungen sind für diese Kirche noch nicht verfügbar.",
  "favorites.synced":
    "Mit Ihrem Konto gespeichert: Ihre Favoriten begleiten Sie auf Ihre anderen Geräte und auf die Website.",
  "favorites.withdrawn": "Nicht mehr verfügbar.",
  "favorites.removeFromFavorites": "Aus Favoriten entfernen",
  "favorites.removeShort": "Entfernen",
  "favorites.removeNamed": "„{title}“ aus Favoriten entfernen",
  "favorites.removed": "„{title}“ wurde aus Ihren Favoriten entfernt.",
  "a11y.collapsed": "eingeklappt",
  "a11y.openHint": "Öffnet sich hier, auf dieser Seite.",
  "a11y.closeHint": "Klappt es wieder zu.",
  "account.checkThisBox": "Kreuzen Sie dieses Kästchen an, um fortzufahren.",
  "account.delete.onThisPhone":
    "Auf diesem Gerät entfernt Via Fidei auch Ihre Favoriten, Ihre Pfarrei, Ihre Erinnerungen sowie Gebetssprache, Stimme und Geschwindigkeit. Darstellung, Sprache und Downloads bleiben erhalten.",
  "account.error.networkHeld":
    "Aus diesem Netzwerk kamen zu viele falsche Passwörter, daher ist die Anmeldung aus diesem Netzwerk {duration} angehalten. Ihr Konto ist nicht gesperrt. Um sich jetzt anzumelden, setzen Sie Ihr Passwort zurück, oder versuchen Sie es über ein anderes Netzwerk erneut, etwa über mobile Daten.",
  "account.networkHeld.minutes.one": "für {count} Minute",
  "account.networkHeld.minutes.few": "für {count} Minuten",
  "account.networkHeld.minutes.many": "für {count} Minuten",
  "account.networkHeld.minutes.other": "für {count} Minuten",
  "account.networkHeld.minutes.unknown": "für einige Minuten",
  "parish.withdrawn.mine": "Ihre Pfarrei, {name}, ist nicht mehr im Verzeichnis.",
  "parish.withdrawn.page": "Diese Pfarrei ist nicht mehr im Verzeichnis.",
  "parish.withdrawn.reason.closed": "Sie wurde geschlossen.",
  "parish.withdrawn.reason.not_in_communion":
    "Sie steht nicht in voller Gemeinschaft mit der katholischen Kirche.",
  "parish.withdrawn.reason.not_catholic": "Es ist keine katholische Kirche.",
  "parish.withdrawn.reason.duplicate": "Sie war doppelt eingetragen.",
  "parish.withdrawn.choose": "Andere Pfarrei wählen",
  "parish.withdrawn.chooseHint": "Springt zu „Pfarrei finden“.",
  "parish.withdrawn.dismiss": "Ausblenden",
  "parish.withdrawn.dismissHint":
    "Blendet diesen Hinweis aus. „Meine Pfarrei“ bleibt leer, bis Sie eine Pfarrei wählen.",
  "parish.withdrawn.dismissed": "Hinweis ausgeblendet.",
  "parish.moved": "{old} steht jetzt als {new} im Verzeichnis.",
  "prayAlong.pauseShort": "Anhalten",
  "prayAlong.resumeShort": "Fortsetzen",
  "prayAlong.stopShort": "Beenden",
  "downloads.updateShort": "Aktualisieren",
  "downloads.removeShort": "Entfernen",
};

export const de: AppDict = {
  ...base,
  ...s1de,
  ...s2de,
  ...s3de,
  ...v12ade,
  ...v12bde,
  ...v12cde,
  ...v12dde,
  ...v12ede,
  ...v13ade,
  ...v13bde,
  ...v13cde,
  ...v13dde,
  ...v131ade,
  ...v131bde,
  ...v14de,
  ...v14ade,
  ...v14bde,
  ...v14cde,
  ...v14dde,
  ...v14ede,
  ...v14fde,
  ...v14gde,
  ...v14pathsde,
  ...v14hde,
  ...v14netde,
  ...v14keepde,
  ...v14formsde,
  ...v14voicede,
  ...v14wde,
  ...v15sde,
  ...v15savede,
  ...v15pade,
  ...v15datade,
  ...v15inboxde,
  ...v15parishde,
  ...v15fixsacde,
  ...v15fixpade,
  ...v15polishpade,
  ...v15polishdatade,
  ...v15r4polishde,
  ...v15r4offlinede,
  ...v15r5bellde,
  ...v15r7offlinede,
  ...v15r7enginede,
  ...v15r7polishde,
  ...v15r8quietde,
};
