import type { AppDict, BaseDict } from "./en";
import { s1pl } from "./parts/s1/pl";
import { s2pl } from "./parts/s2/pl";
import { s3pl } from "./parts/s3/pl";
import { v12apl } from "./parts/v12a/pl";
import { v12bpl } from "./parts/v12b/pl";
import { v12cpl } from "./parts/v12c/pl";
import { v12dpl } from "./parts/v12d/pl";
import { v12epl } from "./parts/v12e/pl";
import { v13apl } from "./parts/v13a/pl";
import { v13bpl } from "./parts/v13b/pl";
import { v13cpl } from "./parts/v13c/pl";
import { v13dpl } from "./parts/v13d/pl";
import { v131apl } from "./parts/v131a/pl";
import { v131bpl } from "./parts/v131b/pl";
import { v14pl } from "./parts/v14/pl";
import { v14apl } from "./parts/v14a/pl";
import { v14bpl } from "./parts/v14b/pl";
import { v14cpl } from "./parts/v14c/pl";
import { v14dpl } from "./parts/v14d/pl";
import { v14epl } from "./parts/v14e/pl";
import { v14fpl } from "./parts/v14f/pl";
import { v14gpl } from "./parts/v14g/pl";
import { v14pathspl } from "./parts/v14paths/pl";
import { v14hpl } from "./parts/v14h/pl";
import { v14netpl } from "./parts/v14net/pl";
import { v14keeppl } from "./parts/v14keep/pl";
import { v14formspl } from "./parts/v14forms/pl";
import { v14voicepl } from "./parts/v14voice/pl";
import { v14wpl } from "./parts/v14w/pl";
import { v15spl } from "./parts/v15s/pl";
import { v15savepl } from "./parts/v15save/pl";
import { v15papl } from "./parts/v15pa/pl";
import { v15datapl } from "./parts/v15data/pl";
import { v15inboxpl } from "./parts/v15inbox/pl";
import { v15parishpl } from "./parts/v15parish/pl";
import { v15fixsacpl } from "./parts/v15fixsac/pl";
import { v15fixpapl } from "./parts/v15fixpa/pl";
import { v15polishpapl } from "./parts/v15polishpa/pl";
import { v15polishdatapl } from "./parts/v15polishdata/pl";
import { v15r4polishpl } from "./parts/v15r4polish/pl";
import { v15r4offlinepl } from "./parts/v15r4offline/pl";
import { v15r5bellpl } from "./parts/v15r5bell/pl";
import { v15r7offlinepl } from "./parts/v15r7offline/pl";
import { v15r7enginepl } from "./parts/v15r7engine/pl";
import { v15r7polishpl } from "./parts/v15r7polish/pl";
import { v15r8quietpl } from "./parts/v15r8quiet/pl";

const base: BaseDict = {
  "tabs.today": "Dziś",
  "tabs.calendar": "Kalendarz",
  "nav.back": "Wstecz",
  "nav.close": "Zamknij",
  "appearance.light": "Jasny",
  "appearance.dark": "Ciemny",
  "appearance.system": "Jak w urządzeniu",
  "language.followPhone": "Jak w urządzeniu",
  "loading.what": "Ładowanie: {what}",
  "offline.showingSaved": "Jesteś offline. Widzisz to, co zapisano na tym urządzeniu.",
  "offline.nothingSaved": "Jesteś offline, a tego jeszcze nie zapisano na tym urządzeniu.",
  "offline.title": "Nie zapisano na tym urządzeniu",
  "error.generic": "Coś poszło nie tak. Spróbuj ponownie.",
  "error.title": "Nie udało się otworzyć tej strony",
  "error.retry": "Spróbuj ponownie",
  "error.withdrawn": "Ta strona nie jest już opublikowana.",
  "notFound.title": "Nie znaleziono strony",
  "notFound.body": "Tej strony nie ma w Via Fidei. Mogła zostać przeniesiona.",
  "notFound.action": "Przejdź do: Dziś",
  "liturgical.label": "Kolor liturgiczny",
  "liturgical.white": "Biały",
  "liturgical.green": "Zielony",
  "liturgical.violet": "Fioletowy",
  "liturgical.red": "Czerwony",
  "liturgical.rose": "Różowy",
  "liturgical.black": "Czarny",
  "liturgical.gold": "Złoty",
  "liturgical.unknown": "Nie podano",
  "common.share": "Udostępnij",
  "item.machineTranslated": "Części tej strony są tłumaczeniem maszynowym.",
  "search.label": "Szukaj w Via Fidei",
  "common.opensBrowser": "Otwiera się w przeglądarce.",
  "blocks.mentionHint": "Otwiera tę modlitwę.",
  "item.onThisPage": "Na tej stronie",
  "item.jumpHint": "Przechodzi do tej części strony.",
  "item.prayers": "Modlitwy",
  "item.related": "Powiązane",
  "item.fullText": "Przeczytaj oficjalny tekst",
  "item.stepByStep": "Przewodnik krok po kroku",
  "item.shareHint": "Udostępnia link tej strony w etviafidei.com.",
  "item.favoriteHint": "Zachowuje tę stronę w Ulubionych na tym urządzeniu.",
  "item.favorited": "Dodano do Ulubionych: {title}.",
  "item.unfavorited": "Usunięto z Ulubionych: {title}.",
  "prayer.machine": "Tłumaczenie maszynowe",
  "prayer.instruction": "Wskazówka: {text}",
  "prayer.versicle": "Wezwanie: {text}",
  "prayer.response": "Odpowiedź: {text}",
  "novena.intention": "Intencja",
  "novena.prayersOfDay": "Modlitwy dnia",
  "novena.authorizedText": "Zatwierdzony tekst: {day}",
  "novena.authorizedTextShort": "Zatwierdzony tekst",
  "guide.steps": "Kroki: {count}",
  "rosary.mysteries": "Tajemnice",
  "rosary.mystery": "Tajemnica {n}: {name}",
  "rosary.fruit": "Owoc: {fruit}",
  "rosary.prayedOn": "{name}: odmawiane w {days}.",
  "prayAlong.heading": "Módl się razem",
  "readings.choose": "Wybierz: {label}",
  "readings.noText":
    "Zweryfikowany tekst czytań tego dnia nie jest jeszcze dostępny w używanym tu przekładzie z domeny publicznej. Poniżej podano sygnatury.",
  "readings.douayCredit":
    "Tekst Pisma: przekład Douay-Rheims (Challoner), w domenie publicznej. Numeracja wersetów Lekcjonarza jest dopasowana do numeracji Douay-Rheims (Wulgaty).",
  "readings.sourceLink": "Czytania dnia: {source}",
  "today.prayerOfTheDay": "Modlitwa dnia",
  "today.refresh": "Pociągnij, aby odświeżyć",
  "search.exact": "Dokładne dopasowania",
  "search.more": "Więcej wyników",
  "list.showMore": "Pokaż więcej",
  "list.shownOf": "{shown} z {total}",
  "list.moreFailed": "Nie udało się wczytać następnej strony. Spróbuj ponownie.",
  "list.empty": "Nic tu jeszcze nie opublikowano.",
  "list.filterBy": "Filtruj: {title}",
  "list.filter": "Filtruj",
  "history.readDocument": "Przeczytaj dokument: {title}",
  "calendar.church": "Kościół",
  "calendar.churchHint": "Wybiera Kościół, którego kalendarz jest wyświetlany.",
  "calendar.churchNote":
    "Dziś i Kalendarz pokazują wybrany Kościół. Jeśli własnego kalendarza danego Kościoła nie ma jeszcze w Via Fidei, aplikacja to mówi, zamiast pokazywać dni innego Kościoła.",
  "calendar.notAvailable": "Kalendarz tego Kościoła nie jest jeszcze dostępny w Via Fidei.",
  "calendar.chooseDate": "Wybierz datę",
  "calendar.goToToday": "Przejdź do dziś",
  "calendar.alreadyToday": "Dzisiejszy dzień jest już pokazany.",
  "calendar.previousMonth": "Poprzedni miesiąc",
  "calendar.nextMonth": "Następny miesiąc",
  "parish.mine": "Moja parafia",
  "parish.unpin": "Usuń jako moją parafię",
  "parish.near": "W pobliżu",
  "parish.locationDenied":
    "Via Fidei nie widzi Twojej lokalizacji, więc nie może pokazać pobliskich parafii. Nadal możesz szukać po nazwie lub miejscowości poniżej.",
  "parish.openSettings": "Otwórz Ustawienia",
  "parish.nearFound": "Parafie w pobliżu: {count}.",
  "parish.nearNone": "Nie znaleziono parafii w pobliżu.",
  "parish.widened": "W pobliżu nie było żadnej, więc wyszukiwanie rozszerzono do {km} km.",
  "parish.widenedAnywhere": "Żadnej w promieniu 800 km; oto najbliższe.",
  "parish.search": "Znajdź parafię",
  "parish.address": "Adres",
  "parish.directions": "Wskazówki dojazdu",
  "parish.directionsHint": "Otwiera Mapy.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Przypomnienia",
  "profile.downloads": "Pobrane do trybu offline",
  "profile.support": "Pomoc",
  "profile.shareApp": "Udostępnij Via Fidei",
  "profile.shareAppDetail": "Link do pobrania Via Fidei",
  "profile.shareAppTitle": "Pobierz Via Fidei",
  "profile.prayerLanguageAuto": "Jak wybiera każda modlitwa",
  "profile.prayerLanguageNote":
    "Modlitwy otwierają się w tym języku, jeśli Via Fidei go ma. Łacina i greka to teksty przekazane przez Kościół.",
  "profile.speed": "Szybkość",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Zapisane na tym urządzeniu. Zaloguj się, a ulubione będą dostępne na innych urządzeniach i na stronie.",
  "favorites.empty":
    "Na razie nic. Wybierz „Do ulubionych” przy modlitwie, świętym lub przewodniku, aby zachować je tutaj.",
  "church.roman": "Rzymski (łaciński)",
  "church.byzantine": "Bizantyjski",
  "church.maronite": "Maronicki",
  "church.chaldean": "Chaldejski",
  "church.coptic": "Koptyjski",
  "church.syro-malabar": "Syromalabarski",
  "church.syro-malankara": "Syromalankarski",
  "church.armenian": "Ormiański",
  "church.ethiopic": "Etiopski",
  "church.eritrean": "Erytrejski",
  "church.melkite": "Melchicki",
  "church.ukrainian": "Greckokatolicki ukraiński",
  "church.ruthenian": "Rusiński",
  "church.romanian": "Greckokatolicki rumuński",
  "church.greek": "Grecki",
  "church.italo-albanian": "Italo-albański",
  "church.hungarian": "Greckokatolicki węgierski",
  "church.slovak": "Greckokatolicki słowacki",
  "church.bulgarian": "Greckokatolicki bułgarski",
  "church.croatian-serbian": "Greckokatolicki z Križevci (Chorwacja i Serbia)",
  "church.macedonian": "Greckokatolicki macedoński",
  "church.albanian": "Greckokatolicki albański",
  "church.belarusian": "Greckokatolicki białoruski",
  "church.russian": "Greckokatolicki rosyjski",
  "church.syriac": "Syryjski",
  "account.offline": "Brak połączenia. Połącz się z internetem i spróbuj ponownie.",
  "account.error.placeholderName": "Wpisz swoje prawdziwe imię i nazwisko.",
  "account.signedOut": "Wylogowano. Ulubione zostają na tym urządzeniu.",
  "account.deleted":
    "Konto zostało usunięte. Ulubione, parafia i przypomnienia zostały też usunięte z tego urządzenia.",
  "account.syncNote":
    "Z kontem ulubione, ustawienia i Moja parafia są dostępne na innych telefonach i na stronie.",
  "account.forgot.websiteNote":
    "Link w e-mailu otwiera stronę Via Fidei, gdzie wybierzesz nowe hasło.",
  "account.age.invalid": "Wybierz miesiąc i rok urodzenia.",
  "account.agreementChanged":
    "Umowa Via Fidei właśnie się zmieniła. Przeczytaj ją i zaakceptuj ponownie.",
  "account.agreementNotNow": "Nie teraz (wylogowuje z konta)",
  "account.agreementHeldSignedOut":
    "Wylogowano. Zaakceptuj Umowę Via Fidei przy logowaniu, aby korzystać z konta.",
  "account.agreementHeld":
    "Ulubione i ustawienia konta są wstrzymane, dopóki nie zaakceptujesz obecnej Umowy Via Fidei.",
  "account.continue": "Dalej",
  "account.keepAccount": "Zachowaj moje konto",
  "prayAlong.waitingNetwork":
    "Połączenie zostało przerwane. Modlitwa będzie kontynuowana, gdy wróci.",
  "prayAlong.offlineNotDownloaded":
    "Brak połączenia, a dźwięk tej modlitwy nie jest pobrany. Pobierz go w Profil, Pobrane, aby modlić się offline.",
  "profile.audioNoteLive":
    "Głos i szybkość są używane za każdym razem, gdy modlisz się razem z audio.",
  "reminders.denied":
    "Powiadomienia Via Fidei są wyłączone. Włącz je w Ustawieniach, aby dostawać przypomnienia.",
  "reminders.readings.detail":
    "Codziennie o {time}, z czytaniami dnia Twojego Kościoła. Gdy jest włączone, pobierany jest tydzień naraz.",
  "reminders.readings.saved": "Czytania zapisane na tym urządzeniu na {count} dni.",
  "reminders.readings.title": "Dzisiejsze czytania",
  "reminders.readings.body": "Otwórz czytania dnia.",
  "reminders.saved": "Przypomnienie zapisane.",
  "reminders.savedPrayer":
    "Przypomnienie zapisane. Modlitwa jest w ulubionych i pobiera się do użytku offline.",
  "reminders.kind.general": "Chwila modlitwy",
  "reminders.kind.rosary": "Różaniec",
  "reminders.kind.chaplet": "Koronka do Miłosierdzia Bożego",
  "reminders.kind.prayer": "Konkretna modlitwa",
  "reminders.body.general": "Chwila na modlitwę z Via Fidei.",
  "reminders.body.rosary": "Czas na modlitwę różańcową.",
  "reminders.body.chaplet": "Czas na Koronkę do Miłosierdzia Bożego.",
  "reminders.body.prayer": "Czas na modlitwę.",
  "reminders.body.hour": "Czas na tę Godzinę Liturgii Godzin.",
  "reminders.choosePrayer": "Wybierz modlitwę",
  "reminders.howOften": "Jak często",
  "reminders.daily": "Codziennie",
  "reminders.weekly": "Co tydzień",
  "reminders.biweekly": "Co dwa tygodnie",
  "reminders.onDay": "Dzień",
  "reminders.time": "Godzina",
  "reminders.when.daily": "Codziennie o {time}",
  "reminders.when.weekly": "W każdy {day} o {time}",
  "reminders.when.biweekly": "Co dwa tygodnie w {day} o {time}",
  "hours.office-of-readings": "Godzina czytań",
  "hours.morning": "Jutrznia",
  "hours.midmorning": "Modlitwa przedpołudniowa",
  "hours.midday": "Modlitwa południowa",
  "hours.midafternoon": "Modlitwa popołudniowa",
  "hours.evening": "Nieszpory",
  "hours.night": "Kompleta",
  "hours.fullText": "Pełny zatwierdzony tekst",
  "time.hour": "Godzina",
  "time.minutes": "Minuty",
  "downloads.lede":
    "Strony i ich nagrania modlitw zapisane na tym urządzeniu, gotowe w trybie samolotowym.",
  "downloads.empty":
    "Nic jeszcze nie pobrano. Wybierz „Pobierz do użytku offline” przy modlitwie, przewodniku lub nowennie.",
  "downloads.total": "Pobrano: {count}, łącznie {size}",
  "downloads.withAudio": "Z audio",
  "downloads.audioPending": "Audio jest jeszcze przygotowywane",
  "downloads.update": "Aktualizuj: {title}",
  "downloads.remove": "Usuń: {title}",
  "downloads.removed": "Usunięto z tego urządzenia: {title}.",
  "downloads.updated": "Aktualne: {title}.",
  "downloads.failed": "Nie udało się pobrać: {title}. Sprawdź połączenie i spróbuj ponownie.",
  "downloads.done": "Pobrano do użytku offline: {title}.",
  "downloads.download": "Pobierz do użytku offline",
  "downloads.downloadHint": "Zapisuje tę stronę i jej audio na tym urządzeniu.",
  "downloads.saved": "Pobrano",
  "downloads.savedHint": "Otwiera pobrane.",
  "downloads.airplane":
    "Pobrane strony otwierają się i odtwarzają w trybie samolotowym. Via Fidei sprawdza zmiany mniej więcej raz w tygodniu.",
  "prayAlong.otherVoiceOffline":
    "Jesteś offline, więc ta modlitwa odtwarza się głosem, w którym została pobrana. Zostanie pobrana ponownie w wybranym głosie, gdy znów będziesz online.",
  "account.agreementUnreachable":
    "Nie udało się wczytać Umowy Via Fidei, więc konto nie zostało jeszcze utworzone. Sprawdź połączenie i spróbuj ponownie.",
  "reminders.exact.note":
    "Na tym urządzeniu przypomnienia mogą przychodzić z kilkuminutowym opóźnieniem. Aby przychodziły dokładnie o czasie, zezwól aplikacji Via Fidei na „Alarmy i przypomnienia”.",
  "reminders.exact.allow": "Zezwól na dokładny czas",
  "reminders.exact.on": "Przypomnienia będą przychodzić dokładnie o czasie.",
  "account.age.notChosen": "Nie wybrano",
  "sources.forLede":
    "Źródła, na których opiera się ta strona, wraz z przeczytanymi stronami i licencją każdego z nich.",
  "sources.none": "Dla tej strony nie podano jeszcze źródeł.",
  "reminders.readings.unavailable":
    "Czytania na dany dzień nie są jeszcze dostępne dla tego Kościoła.",
  "favorites.synced":
    "Zapisane na Twoim koncie: ulubione są dostępne na innych urządzeniach i na stronie.",
  "favorites.withdrawn": "Już niedostępne.",
  "favorites.removeFromFavorites": "Usuń z ulubionych",
  "favorites.removeShort": "Usuń",
  "favorites.removeNamed": "Usuń z ulubionych: {title}",
  "favorites.removed": "Usunięto z ulubionych: {title}.",
  "a11y.collapsed": "zwinięte",
  "a11y.openHint": "Otwiera się tutaj, na tej stronie.",
  "a11y.closeHint": "Zwija z powrotem.",
  "account.checkThisBox": "Zaznacz to pole, aby kontynuować.",
  "account.delete.onThisPhone":
    "Na tym urządzeniu Via Fidei usuwa też ulubione, parafię, przypomnienia oraz język modlitwy, głos i szybkość. Wygląd, język i pobrane materiały zostają.",
  "account.error.networkHeld":
    "Z tej sieci wpisano zbyt wiele błędnych haseł, dlatego logowanie z niej jest wstrzymane {duration}. Twoje konto nie jest zablokowane. Aby zalogować się teraz, zresetuj hasło albo spróbuj ponownie w innej sieci, na przykład korzystając z danych mobilnych.",
  "account.networkHeld.minutes.one": "na {count} minutę",
  "account.networkHeld.minutes.few": "na {count} minuty",
  "account.networkHeld.minutes.many": "na {count} minut",
  "account.networkHeld.minutes.other": "na {count} minuty",
  "account.networkHeld.minutes.unknown": "na kilka minut",
  "parish.withdrawn.mine": "Twojej parafii, {name}, nie ma już w katalogu.",
  "parish.withdrawn.page": "Tej parafii nie ma już w katalogu.",
  "parish.withdrawn.reason.closed": "Została zamknięta.",
  "parish.withdrawn.reason.not_in_communion":
    "Nie pozostaje w pełnej jedności z Kościołem katolickim.",
  "parish.withdrawn.reason.not_catholic": "Nie jest to kościół katolicki.",
  "parish.withdrawn.reason.duplicate": "Była wpisana dwa razy.",
  "parish.withdrawn.choose": "Wybierz inną parafię",
  "parish.withdrawn.chooseHint": "Przechodzi do „Znajdź parafię”.",
  "parish.withdrawn.dismiss": "Zamknij",
  "parish.withdrawn.dismissHint":
    "Ukrywa to powiadomienie. „Moja parafia” pozostanie pusta, dopóki nie wybierzesz parafii.",
  "parish.withdrawn.dismissed": "Powiadomienie zamknięte.",
  "parish.moved": "{old} figuruje teraz jako {new}.",
  "prayAlong.pauseShort": "Wstrzymaj",
  "prayAlong.resumeShort": "Wznów",
  "prayAlong.stopShort": "Zatrzymaj",
  "downloads.updateShort": "Aktualizuj",
  "downloads.removeShort": "Usuń",
};

export const pl: AppDict = {
  ...base,
  ...s1pl,
  ...s2pl,
  ...s3pl,
  ...v12apl,
  ...v12bpl,
  ...v12cpl,
  ...v12dpl,
  ...v12epl,
  ...v13apl,
  ...v13bpl,
  ...v13cpl,
  ...v13dpl,
  ...v131apl,
  ...v131bpl,
  ...v14pl,
  ...v14apl,
  ...v14bpl,
  ...v14cpl,
  ...v14dpl,
  ...v14epl,
  ...v14fpl,
  ...v14gpl,
  ...v14pathspl,
  ...v14hpl,
  ...v14netpl,
  ...v14keeppl,
  ...v14formspl,
  ...v14voicepl,
  ...v14wpl,
  ...v15spl,
  ...v15savepl,
  ...v15papl,
  ...v15datapl,
  ...v15inboxpl,
  ...v15parishpl,
  ...v15fixsacpl,
  ...v15fixpapl,
  ...v15polishpapl,
  ...v15polishdatapl,
  ...v15r4polishpl,
  ...v15r4offlinepl,
  ...v15r5bellpl,
  ...v15r7offlinepl,
  ...v15r7enginepl,
  ...v15r7polishpl,
  ...v15r8quietpl,
};
