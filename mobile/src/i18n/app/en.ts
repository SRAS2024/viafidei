import { s1en } from "./parts/s1/en";
import { s2en } from "./parts/s2/en";
import { s3en } from "./parts/s3/en";
import { v12aen } from "./parts/v12a/en";
import { v12ben } from "./parts/v12b/en";
import { v12cen } from "./parts/v12c/en";
import { v12den } from "./parts/v12d/en";
import { v12een } from "./parts/v12e/en";
import { v13aen } from "./parts/v13a/en";
import { v13ben } from "./parts/v13b/en";
import { v13cen } from "./parts/v13c/en";
import { v13den } from "./parts/v13d/en";
import { v131aen } from "./parts/v131a/en";
import { v131ben } from "./parts/v131b/en";
import { v14en } from "./parts/v14/en";
import { v14aen } from "./parts/v14a/en";
import { v14ben } from "./parts/v14b/en";
import { v14cen } from "./parts/v14c/en";
import { v14den } from "./parts/v14d/en";
import { v14een } from "./parts/v14e/en";
import { v14fen } from "./parts/v14f/en";
import { v14gen } from "./parts/v14g/en";
import { v14pathsen } from "./parts/v14paths/en";
import { v14hen } from "./parts/v14h/en";
import { v14neten } from "./parts/v14net/en";
import { v14keepen } from "./parts/v14keep/en";
import { v14formsen } from "./parts/v14forms/en";
import { v14voiceen } from "./parts/v14voice/en";
import { v14wen } from "./parts/v14w/en";
import { v15sen } from "./parts/v15s/en";
import { v15saveen } from "./parts/v15save/en";
import { v15paen } from "./parts/v15pa/en";
import { v15dataen } from "./parts/v15data/en";
import { v15inboxen } from "./parts/v15inbox/en";
import { v15parishen } from "./parts/v15parish/en";
import { v15fixsacen } from "./parts/v15fixsac/en";
import { v15fixpaen } from "./parts/v15fixpa/en";
import { v15polishpaen } from "./parts/v15polishpa/en";
import { v15polishdataen } from "./parts/v15polishdata/en";
import { v15r4polishen } from "./parts/v15r4polish/en";
import { v15r4offlineen } from "./parts/v15r4offline/en";
import { v15r5bellen } from "./parts/v15r5bell/en";
import { v15r7offlineen } from "./parts/v15r7offline/en";
import { v15r7engineen } from "./parts/v15r7engine/en";
import { v15r7polishen } from "./parts/v15r7polish/en";
import { v15r8quieten } from "./parts/v15r8quiet/en";

/** The 1.0 words. Frozen after M0: a stream changes one by an override in its own part. */
const base = {
  "tabs.today": "Today",
  "tabs.calendar": "Calendar",
  "nav.back": "Back",
  "nav.close": "Close",
  "appearance.light": "Light",
  "appearance.dark": "Dark",
  "appearance.system": "Same as device",
  "language.followPhone": "Same as device",
  "loading.what": "Loading {what}",
  "offline.showingSaved": "You're offline. Showing what was saved on this device.",
  "offline.nothingSaved": "You're offline, and this hasn't been saved on this device yet.",
  "offline.title": "Not saved on this device",
  "error.generic": "Something went wrong. Please try again.",
  "error.title": "This page could not be opened",
  "error.retry": "Try again",
  "error.withdrawn": "This page is no longer published.",
  "notFound.title": "Page not found",
  "notFound.body": "This page isn't in Via Fidei. It may have moved.",
  "notFound.action": "Go to Today",
  "liturgical.label": "Liturgical colour",
  "liturgical.white": "White",
  "liturgical.green": "Green",
  "liturgical.violet": "Violet",
  "liturgical.red": "Red",
  "liturgical.rose": "Rose",
  "liturgical.black": "Black",
  "liturgical.gold": "Gold",
  "liturgical.unknown": "Not given",
  "common.share": "Share",
  "item.machineTranslated": "Parts of this page are a machine translation.",
  "search.label": "Search Via Fidei",
  "common.opensBrowser": "Opens in your browser.",
  "blocks.mentionHint": "Opens this prayer.",
  "item.onThisPage": "On this page",
  "item.jumpHint": "Moves to this part of the page.",
  "item.prayers": "Prayers",
  "item.related": "Related",
  "item.fullText": "Read the official text",
  "item.stepByStep": "Step-by-step guide",
  "item.shareHint": "Shares this page's etviafidei.com link.",
  "item.favoriteHint": "Keeps this page in Favorites on this device.",
  "item.favorited": "{title} added to Favorites.",
  "item.unfavorited": "{title} removed from Favorites.",
  "prayer.machine": "Machine translation",
  "prayer.instruction": "Instruction: {text}",
  "prayer.versicle": "Versicle: {text}",
  "prayer.response": "Response: {text}",
  "novena.intention": "Intention",
  "novena.prayersOfDay": "Prayers of the day",
  "novena.authorizedText": "Authorized text of {day}",
  "novena.authorizedTextShort": "Authorized text",
  "guide.steps": "{count} steps",
  "rosary.mysteries": "The Mysteries",
  "rosary.mystery": "Mystery {n}: {name}",
  "rosary.fruit": "Fruit: {fruit}",
  "rosary.prayedOn": "{name}: prayed on {days}.",
  "prayAlong.heading": "Pray along",
  "readings.choose": "Choose the {label}",
  "readings.noText":
    "The verified text of this day's readings is not yet available in the public-domain translation used here. The citations are shown below.",
  "readings.douayCredit":
    "Scripture text: the Douay-Rheims (Challoner) translation, in the public domain. The Lectionary's verse numbering is mapped onto the Douay-Rheims (Vulgate) numbering.",
  "readings.sourceLink": "Readings for the day: {source}",
  "today.prayerOfTheDay": "Prayer of the Day",
  "today.refresh": "Pull to refresh",
  "search.exact": "Exact matches",
  "search.more": "More results",
  "list.showMore": "Show more",
  "list.shownOf": "{shown} of {total}",
  "list.moreFailed": "The next page couldn't be loaded. Please try again.",
  "list.empty": "Nothing is published here yet.",
  "list.filterBy": "Filter {title}",
  "list.filter": "Filter",
  "history.readDocument": "Read the document: {title}",
  "calendar.church": "Church",
  "calendar.churchHint": "Chooses the Church whose calendar is shown.",
  "calendar.churchNote":
    "Today and the Calendar follow the Church you choose. Where a Church's own calendar is not yet in Via Fidei, the app says so instead of showing another Church's days.",
  "calendar.notAvailable": "The calendar of this Church is not yet available in Via Fidei.",
  "calendar.chooseDate": "Choose a date",
  "calendar.goToToday": "Go to today",
  "calendar.alreadyToday": "Today is already shown.",
  "calendar.previousMonth": "Previous month",
  "calendar.nextMonth": "Next month",
  "parish.mine": "My Parish",
  "parish.unpin": "Remove as my parish",
  "parish.near": "Near me",
  "parish.locationDenied":
    "Via Fidei can't see your location, so it can't list parishes near you. You can still search by name or place below.",
  "parish.openSettings": "Open Settings",
  "parish.nearFound": "{count} parishes near you.",
  "parish.nearNone": "No parishes were found near you.",
  "parish.widened": "None were close by, so the search widened to {km} km.",
  "parish.widenedAnywhere": "None were within 800 km; these are the nearest anywhere.",
  "parish.search": "Find a parish",
  "parish.address": "Address",
  "parish.directions": "Directions",
  "parish.directionsHint": "Opens Maps.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Reminders",
  "profile.downloads": "Downloads for offline",
  "profile.support": "Support",
  "profile.shareApp": "Share Via Fidei",
  "profile.shareAppDetail": "A link to download Via Fidei",
  "profile.shareAppTitle": "Download Via Fidei",
  "profile.prayerLanguageAuto": "As each prayer page chooses",
  "profile.prayerLanguageNote":
    "Prayers open in this language where Via Fidei has it. Latin and Greek are the Church's received texts.",
  "profile.speed": "Speed",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Kept on this device. Log in, and your favorites follow you to your other devices and to the website.",
  "favorites.empty":
    "Nothing yet. Choose “Favorite” on any prayer, saint or guide to keep it here.",
  "church.roman": "Roman (Latin)",
  "church.byzantine": "Byzantine",
  "church.maronite": "Maronite",
  "church.chaldean": "Chaldean",
  "church.coptic": "Coptic",
  "church.syro-malabar": "Syro-Malabar",
  "church.syro-malankara": "Syro-Malankara",
  "church.armenian": "Armenian",
  "church.ethiopic": "Ethiopian",
  "church.eritrean": "Eritrean",
  "church.melkite": "Melkite Greek",
  "church.ukrainian": "Ukrainian Greek",
  "church.ruthenian": "Ruthenian",
  "church.romanian": "Romanian Greek",
  "church.greek": "Greek",
  "church.italo-albanian": "Italo-Albanian",
  "church.hungarian": "Hungarian Greek",
  "church.slovak": "Slovak Greek",
  "church.bulgarian": "Bulgarian Greek",
  "church.croatian-serbian": "Croatian and Serbian Greek (Križevci)",
  "church.macedonian": "Macedonian Greek",
  "church.albanian": "Albanian Greek",
  "church.belarusian": "Belarusian Greek",
  "church.russian": "Russian Greek",
  "church.syriac": "Syriac",
  "account.offline": "You're offline. Connect to the internet and try again.",
  "account.error.placeholderName": "Please type your real first and last name.",
  "account.signedOut": "You're signed out. Your favorites stay on this device.",
  "account.deleted":
    "Your account was deleted. Its favorites, parish and reminders were removed from this device too.",
  "account.syncNote":
    "With an account, your favorites, settings and My parish follow you on your other phones and on the website.",
  "account.forgot.websiteNote":
    "The link in the email opens the Via Fidei website, where you choose a new password.",
  "account.age.invalid": "Please choose the month and the year you were born.",
  "account.agreementChanged":
    "The Via Fidei Agreement has just changed. Please read it and accept it again.",
  "account.agreementNotNow": "Not now (signs out of the account)",
  "account.agreementHeldSignedOut":
    "You are signed out. Accept the Via Fidei Agreement when you sign in to use your account.",
  "account.agreementHeld":
    "Your account's favorites and settings are paused until you accept the current Via Fidei Agreement.",
  "account.continue": "Continue",
  "account.keepAccount": "Keep my account",
  "prayAlong.waitingNetwork":
    "The connection was lost. Praying along continues as soon as it is back.",
  "prayAlong.offlineNotDownloaded":
    "You're offline, and this prayer's audio is not downloaded. Download it in Profile, Downloads, to pray along offline.",
  "profile.audioNoteLive": "Voice and speed are used whenever you pray along.",
  "reminders.denied":
    "Notifications are turned off for Via Fidei. Turn them on in Settings to get reminders.",
  "reminders.readings.detail":
    "Every day at {time}, with the day's readings for your Church. One week is downloaded at a time while this is on.",
  "reminders.readings.saved": "Readings saved on this device for {count} days.",
  "reminders.readings.title": "Today's readings",
  "reminders.readings.body": "Open the day's readings.",
  "reminders.saved": "Reminder saved.",
  "reminders.savedPrayer":
    "Reminder saved. The prayer is in your favorites and is being downloaded for offline use.",
  "reminders.kind.general": "A moment of prayer",
  "reminders.kind.rosary": "The Rosary",
  "reminders.kind.chaplet": "The Divine Mercy Chaplet",
  "reminders.kind.prayer": "A specific prayer",
  "reminders.body.general": "A moment to pray with Via Fidei.",
  "reminders.body.rosary": "Time to pray the Rosary.",
  "reminders.body.chaplet": "Time to pray the Divine Mercy Chaplet.",
  "reminders.body.prayer": "Time to pray.",
  "reminders.body.hour": "Time to pray this Hour of the Liturgy of the Hours.",
  "reminders.choosePrayer": "Choose the prayer",
  "reminders.howOften": "How often",
  "reminders.daily": "Daily",
  "reminders.weekly": "Weekly",
  "reminders.biweekly": "Every two weeks",
  "reminders.onDay": "Day",
  "reminders.time": "Time",
  "reminders.when.daily": "Daily at {time}",
  "reminders.when.weekly": "Every {day} at {time}",
  "reminders.when.biweekly": "Every two weeks on {day} at {time}",
  "hours.office-of-readings": "Office of Readings",
  "hours.morning": "Morning Prayer (Lauds)",
  "hours.midmorning": "Midmorning Prayer (Terce)",
  "hours.midday": "Midday Prayer (Sext)",
  "hours.midafternoon": "Midafternoon Prayer (None)",
  "hours.evening": "Evening Prayer (Vespers)",
  "hours.night": "Night Prayer (Compline)",
  "hours.fullText": "The full approved text",
  "time.hour": "Hour",
  "time.minutes": "Minutes",
  "downloads.lede": "Pages and their pray-along audio kept on this device, ready in airplane mode.",
  "downloads.empty":
    "Nothing downloaded yet. Choose “Download for offline” on any prayer, guide or novena.",
  "downloads.total": "{count} downloaded, {size} in all",
  "downloads.withAudio": "With audio",
  "downloads.audioPending": "Audio still being prepared",
  "downloads.update": "Update {title}",
  "downloads.remove": "Remove {title}",
  "downloads.removed": "{title} was removed from this device.",
  "downloads.updated": "{title} is up to date.",
  "downloads.failed": "{title} could not be downloaded. Check your connection and try again.",
  "downloads.done": "{title} is downloaded for offline use.",
  "downloads.download": "Download for offline",
  "downloads.downloadHint": "Keeps this page and its pray-along audio on this device.",
  "downloads.saved": "Downloaded",
  "downloads.savedHint": "Opens your downloads.",
  "downloads.airplane":
    "Downloaded pages open and pray along in airplane mode. Via Fidei looks for changes about once a week.",
  "prayAlong.otherVoiceOffline":
    "You're offline, so this prayer plays in the voice it was downloaded in. It is downloaded again in your chosen voice once you are back online.",
  "account.agreementUnreachable":
    "The Via Fidei Agreement could not be loaded, so no account was made yet. Check your connection and try again.",
  "reminders.exact.note":
    "Reminders may arrive a few minutes late on this device. To have them at the exact time, allow “Alarms & reminders” for Via Fidei.",
  "reminders.exact.allow": "Allow exact times",
  "reminders.exact.on": "Reminders will arrive at the exact time.",
  "account.age.notChosen": "Not chosen",
  "sources.forLede": "The sources this page draws on, with the pages read and each licence.",
  "sources.none": "No sources are listed for this page yet.",
  "reminders.readings.unavailable": "The daily readings are not available for this Church yet.",
  "favorites.synced":
    "Kept with your account: your favorites follow you to your other devices and to the website.",
  "favorites.withdrawn": "No longer listed.",
  "favorites.removeFromFavorites": "Remove from favorites",
  "favorites.removeShort": "Remove",
  "favorites.removeNamed": "Remove {title} from favorites",
  "favorites.removed": "{title} was removed from your favorites.",
  "a11y.collapsed": "collapsed",
  "a11y.openHint": "Opens here, on this page.",
  "a11y.closeHint": "Closes it again.",
  "account.checkThisBox": "Check this box to continue.",
  "account.delete.onThisPhone":
    "On this device, Via Fidei also removes your favorites, your parish, your reminders, and your prayer language, voice and speed. Your appearance, language and downloads stay.",
  "account.error.networkHeld":
    "Too many wrong passwords have come from this network, so logging in from it is paused {duration}. Your account is not locked. To log in now, reset your password, or try again on another network, such as mobile data.",
  "account.networkHeld.minutes.one": "for {count} minute",
  "account.networkHeld.minutes.few": "for {count} minutes",
  "account.networkHeld.minutes.many": "for {count} minutes",
  "account.networkHeld.minutes.other": "for {count} minutes",
  "account.networkHeld.minutes.unknown": "for a few minutes",
  "parish.withdrawn.mine": "Your parish, {name}, is no longer listed.",
  "parish.withdrawn.page": "This parish is no longer listed.",
  "parish.withdrawn.reason.closed": "It has closed.",
  "parish.withdrawn.reason.not_in_communion":
    "It is not in full communion with the Catholic Church.",
  "parish.withdrawn.reason.not_catholic": "It is not a Catholic church.",
  "parish.withdrawn.reason.duplicate": "It was listed twice.",
  "parish.withdrawn.choose": "Choose another parish",
  "parish.withdrawn.chooseHint": "Goes to “Find a parish”.",
  "parish.withdrawn.dismiss": "Dismiss",
  "parish.withdrawn.dismissHint":
    "Hides this notice. “My Parish” stays empty until you choose a parish.",
  "parish.withdrawn.dismissed": "Notice dismissed.",
  "parish.moved": "{old} is now listed as {new}.",
  "prayAlong.pauseShort": "Pause",
  "prayAlong.resumeShort": "Resume",
  "prayAlong.stopShort": "Stop",
  "downloads.updateShort": "Update",
  "downloads.removeShort": "Remove",
} as const;

/**
 * App-only strings (the website's shared words come from ../site): the base, then each
 * stream's part (DESIGN-1.1 §9.3), so a part's override wins.
 */
export const en = {
  ...base,
  ...s1en,
  ...s2en,
  ...s3en,
  ...v12aen,
  ...v12ben,
  ...v12cen,
  ...v12den,
  ...v12een,
  ...v13aen,
  ...v13ben,
  ...v13cen,
  ...v13den,
  ...v131aen,
  ...v131ben,
  ...v14en,
  ...v14aen,
  ...v14ben,
  ...v14cen,
  ...v14den,
  ...v14een,
  ...v14fen,
  ...v14gen,
  ...v14pathsen,
  ...v14hen,
  ...v14neten,
  ...v14keepen,
  ...v14formsen,
  ...v14voiceen,
  ...v14wen,
  ...v15sen,
  ...v15saveen,
  ...v15paen,
  ...v15dataen,
  ...v15inboxen,
  ...v15parishen,
  ...v15fixsacen,
  ...v15fixpaen,
  ...v15polishpaen,
  ...v15polishdataen,
  ...v15r4polishen,
  ...v15r4offlineen,
  ...v15r5bellen,
  ...v15r7offlineen,
  ...v15r7engineen,
  ...v15r7polishen,
  ...v15r8quieten,
} as const;

export type AppKey = keyof typeof en;
export type AppDict = Record<AppKey, string>;
export type BaseKey = keyof typeof base;
/** One language's 1.0 words (every base key). */
export type BaseDict = Record<BaseKey, string>;
/** The base keys (tests tell an override from a new key by them). */
export const BASE_KEYS = Object.keys(base) as BaseKey[];
