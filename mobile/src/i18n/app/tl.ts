import type { AppDict, BaseDict } from "./en";
import { s1tl } from "./parts/s1/tl";
import { s2tl } from "./parts/s2/tl";
import { s3tl } from "./parts/s3/tl";
import { v12atl } from "./parts/v12a/tl";
import { v12btl } from "./parts/v12b/tl";
import { v12ctl } from "./parts/v12c/tl";
import { v12dtl } from "./parts/v12d/tl";
import { v12etl } from "./parts/v12e/tl";
import { v13atl } from "./parts/v13a/tl";
import { v13btl } from "./parts/v13b/tl";
import { v13ctl } from "./parts/v13c/tl";
import { v13dtl } from "./parts/v13d/tl";
import { v131atl } from "./parts/v131a/tl";
import { v131btl } from "./parts/v131b/tl";
import { v14tl } from "./parts/v14/tl";
import { v14atl } from "./parts/v14a/tl";
import { v14btl } from "./parts/v14b/tl";
import { v14ctl } from "./parts/v14c/tl";
import { v14dtl } from "./parts/v14d/tl";
import { v14etl } from "./parts/v14e/tl";
import { v14ftl } from "./parts/v14f/tl";
import { v14gtl } from "./parts/v14g/tl";
import { v14pathstl } from "./parts/v14paths/tl";
import { v14htl } from "./parts/v14h/tl";
import { v14nettl } from "./parts/v14net/tl";
import { v14keeptl } from "./parts/v14keep/tl";
import { v14formstl } from "./parts/v14forms/tl";
import { v14voicetl } from "./parts/v14voice/tl";
import { v14wtl } from "./parts/v14w/tl";
import { v15stl } from "./parts/v15s/tl";
import { v15savetl } from "./parts/v15save/tl";
import { v15patl } from "./parts/v15pa/tl";
import { v15datatl } from "./parts/v15data/tl";
import { v15inboxtl } from "./parts/v15inbox/tl";
import { v15parishtl } from "./parts/v15parish/tl";
import { v15fixsactl } from "./parts/v15fixsac/tl";
import { v15fixpatl } from "./parts/v15fixpa/tl";
import { v15polishpatl } from "./parts/v15polishpa/tl";
import { v15polishdatatl } from "./parts/v15polishdata/tl";
import { v15r4polishtl } from "./parts/v15r4polish/tl";
import { v15r4offlinetl } from "./parts/v15r4offline/tl";
import { v15r5belltl } from "./parts/v15r5bell/tl";
import { v15r7offlinetl } from "./parts/v15r7offline/tl";
import { v15r7enginetl } from "./parts/v15r7engine/tl";
import { v15r7polishtl } from "./parts/v15r7polish/tl";
import { v15r8quiettl } from "./parts/v15r8quiet/tl";

const base: BaseDict = {
  "tabs.today": "Ngayon",
  "tabs.calendar": "Kalendaryo",
  "nav.back": "Bumalik",
  "nav.close": "Isara",
  "appearance.light": "Maliwanag",
  "appearance.dark": "Madilim",
  "appearance.system": "Gaya ng device",
  "language.followPhone": "Gaya ng device",
  "loading.what": "Nilo-load ang {what}",
  "offline.showingSaved": "Offline ka. Ipinapakita ang naka-save sa device na ito.",
  "offline.nothingSaved": "Offline ka, at hindi pa ito naka-save sa device na ito.",
  "offline.title": "Hindi naka-save sa device na ito",
  "error.generic": "May nangyaring mali. Pakisubukang muli.",
  "error.title": "Hindi mabuksan ang pahinang ito",
  "error.retry": "Subukang muli",
  "error.withdrawn": "Hindi na nakalathala ang pahinang ito.",
  "notFound.title": "Hindi nahanap ang pahina",
  "notFound.body": "Wala ang pahinang ito sa Via Fidei. Maaaring nailipat na ito.",
  "notFound.action": "Pumunta sa Ngayon",
  "liturgical.label": "Kulay liturhiko",
  "liturgical.white": "Puti",
  "liturgical.green": "Berde",
  "liturgical.violet": "Lila",
  "liturgical.red": "Pula",
  "liturgical.rose": "Rosas",
  "liturgical.black": "Itim",
  "liturgical.gold": "Ginto",
  "liturgical.unknown": "Hindi nakasaad",
  "common.share": "Ibahagi",
  "item.machineTranslated": "Ang ilang bahagi ng pahinang ito ay salin ng makina.",
  "search.label": "Maghanap sa Via Fidei",
  "common.opensBrowser": "Bubukas sa iyong browser.",
  "blocks.mentionHint": "Binubuksan ang panalanging ito.",
  "item.onThisPage": "Sa pahinang ito",
  "item.jumpHint": "Pupunta sa bahaging ito ng pahina.",
  "item.prayers": "Mga Panalangin",
  "item.related": "Kaugnay",
  "item.fullText": "Basahin ang opisyal na teksto",
  "item.stepByStep": "Gabay nang hakbang-hakbang",
  "item.shareHint": "Ibinabahagi ang link ng pahinang ito sa etviafidei.com.",
  "item.favoriteHint": "Itinatago ang pahinang ito sa Mga Paborito sa device na ito.",
  "item.favorited": "Naidagdag ang {title} sa Mga Paborito.",
  "item.unfavorited": "Inalis ang {title} sa Mga Paborito.",
  "prayer.machine": "Salin ng makina",
  "prayer.instruction": "Tagubilin: {text}",
  "prayer.versicle": "Bersikulo: {text}",
  "prayer.response": "Tugon: {text}",
  "novena.intention": "Intensiyon",
  "novena.prayersOfDay": "Mga panalangin sa araw na ito",
  "novena.authorizedText": "Awtorisadong teksto ng {day}",
  "novena.authorizedTextShort": "Awtorisadong teksto",
  "guide.steps": "{count} hakbang",
  "rosary.mysteries": "Ang mga Misteryo",
  "rosary.mystery": "Misteryo {n}: {name}",
  "rosary.fruit": "Bunga: {fruit}",
  "rosary.prayedOn": "{name}: dinarasal tuwing {days}.",
  "prayAlong.heading": "Sabayan sa pagdarasal",
  "readings.choose": "Piliin: {label}",
  "readings.noText":
    "Hindi pa makukuha ang napatunayang teksto ng mga pagbasa sa araw na ito sa salin na nasa pampublikong domain na ginagamit dito. Nasa ibaba ang mga sanggunian.",
  "readings.douayCredit":
    "Teksto ng Banal na Kasulatan: ang saling Douay-Rheims (Challoner), nasa pampublikong domain. Itinugma ang bilang ng mga talata ng Leksiyonaryo sa bilang ng Douay-Rheims (Vulgata).",
  "readings.sourceLink": "Mga pagbasa sa araw na ito: {source}",
  "today.prayerOfTheDay": "Panalangin sa araw na ito",
  "today.refresh": "Hilahin para i-refresh",
  "search.exact": "Eksaktong tugma",
  "search.more": "Iba pang resulta",
  "list.showMore": "Magpakita pa",
  "list.shownOf": "{shown} sa {total}",
  "list.moreFailed": "Hindi ma-load ang susunod na pahina. Pakisubukang muli.",
  "list.empty": "Wala pang nailalathala rito.",
  "list.filterBy": "I-filter ang {title}",
  "list.filter": "I-filter",
  "history.readDocument": "Basahin ang dokumento: {title}",
  "calendar.church": "Simbahan",
  "calendar.churchHint": "Pinipili ang Simbahang ipinapakita ang kalendaryo.",
  "calendar.churchNote":
    "Sinusunod ng Ngayon at ng Kalendaryo ang Simbahang pipiliin mo. Kung wala pa sa Via Fidei ang sariling kalendaryo ng isang Simbahan, sasabihin iyon ng app sa halip na ipakita ang mga araw ng ibang Simbahan.",
  "calendar.notAvailable": "Hindi pa makukuha sa Via Fidei ang kalendaryo ng Simbahang ito.",
  "calendar.chooseDate": "Pumili ng petsa",
  "calendar.goToToday": "Pumunta sa ngayon",
  "calendar.alreadyToday": "Ipinapakita na ang araw na ito.",
  "calendar.previousMonth": "Nakaraang buwan",
  "calendar.nextMonth": "Susunod na buwan",
  "parish.mine": "Parokya Ko",
  "parish.unpin": "Alisin bilang aking parokya",
  "parish.near": "Malapit sa akin",
  "parish.locationDenied":
    "Hindi makita ng Via Fidei ang iyong lokasyon, kaya hindi nito maililista ang mga parokyang malapit sa iyo. Maaari ka pa ring maghanap ayon sa pangalan o lugar sa ibaba.",
  "parish.openSettings": "Buksan ang Settings",
  "parish.nearFound": "{count} parokyang malapit sa iyo.",
  "parish.nearNone": "Walang nakitang parokyang malapit sa iyo.",
  "parish.widened": "Walang malapit, kaya pinalawak ang paghahanap hanggang {km} km.",
  "parish.widenedAnywhere": "Walang nasa loob ng 800 km; ito ang pinakamalapit saanman.",
  "parish.search": "Maghanap ng parokya",
  "parish.address": "Address",
  "parish.directions": "Direksiyon",
  "parish.directionsHint": "Binubuksan ang Maps.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Mga paalala",
  "profile.downloads": "Mga download para sa offline",
  "profile.support": "Suporta",
  "profile.shareApp": "Ibahagi ang Via Fidei",
  "profile.shareAppDetail": "Isang link para i-download ang Via Fidei",
  "profile.shareAppTitle": "I-download ang Via Fidei",
  "profile.prayerLanguageAuto": "Ayon sa bawat panalangin",
  "profile.prayerLanguageNote":
    "Bubukas ang mga panalangin sa wikang ito kung mayroon nito ang Via Fidei. Ang Latin at Griyego ang mga tekstong tinanggap ng Simbahan.",
  "profile.speed": "Bilis",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Nakatago sa device na ito. Mag-log in, at susundan ka ng mga paborito mo sa iba mo pang device at sa website.",
  "favorites.empty":
    "Wala pa. Piliin ang “Paborito” sa anumang panalangin, santo o gabay para itago ito rito.",
  "church.roman": "Romano (Latin)",
  "church.byzantine": "Bisantino",
  "church.maronite": "Maronita",
  "church.chaldean": "Kaldeo",
  "church.coptic": "Copto",
  "church.syro-malabar": "Syro-Malabar",
  "church.syro-malankara": "Syro-Malankara",
  "church.armenian": "Armenyo",
  "church.ethiopic": "Etiope",
  "church.eritrean": "Eritreo",
  "church.melkite": "Melkita",
  "church.ukrainian": "Ukranyanong Griyego",
  "church.ruthenian": "Ruteno",
  "church.romanian": "Rumanong Griyego",
  "church.greek": "Griyego",
  "church.italo-albanian": "Italo-Albanes",
  "church.hungarian": "Unggarong Griyego",
  "church.slovak": "Eslobakong Griyego",
  "church.bulgarian": "Bulgarong Griyego",
  "church.croatian-serbian": "Griyego ng Križevci (Croatia at Serbia)",
  "church.macedonian": "Masedonyong Griyego",
  "church.albanian": "Albanyanong Griyego",
  "church.belarusian": "Belarusong Griyego",
  "church.russian": "Rusong Griyego",
  "church.syriac": "Siriako",
  "account.offline": "Offline ka. Kumonekta sa internet at subukang muli.",
  "account.error.placeholderName": "Pakisulat ang tunay mong pangalan at apelyido.",
  "account.signedOut": "Naka-sign out ka na. Mananatili sa device na ito ang mga paborito mo.",
  "account.deleted":
    "Nabura na ang iyong account. Inalis na rin sa device na ito ang iyong mga paborito, parokya at paalala.",
  "account.syncNote":
    "Kapag may account, sasama sa iba mong telepono at sa website ang mga paborito, setting at Aking parokya.",
  "account.forgot.websiteNote":
    "Bubuksan ng link sa email ang website ng Via Fidei, kung saan ka pipili ng bagong password.",
  "account.age.invalid": "Pakipili ang buwan at taon ng iyong kapanganakan.",
  "account.agreementChanged":
    "Kababago lang ng Kasunduan ng Via Fidei. Pakibasa at tanggapin itong muli.",
  "account.agreementNotNow": "Hindi muna (mag-sign out sa account)",
  "account.agreementHeldSignedOut":
    "Naka-sign out ka. Tanggapin ang Kasunduan ng Via Fidei pag-sign in mo para magamit ang account.",
  "account.agreementHeld":
    "Nakahinto ang mga paborito at setting ng account mo hanggang tanggapin mo ang kasalukuyang Kasunduan ng Via Fidei.",
  "account.continue": "Magpatuloy",
  "account.keepAccount": "Panatilihin ang account ko",
  "prayAlong.waitingNetwork":
    "Nawala ang koneksyon. Magpapatuloy ang pagdarasal kapag bumalik ito.",
  "prayAlong.offlineNotDownloaded":
    "Offline ka at hindi pa na-download ang audio ng dasal na ito. I-download ito sa Profile, Mga Download, para makapagdasal offline.",
  "profile.audioNoteLive": "Ginagamit ang tinig at bilis tuwing sasabay ka sa pagdarasal.",
  "reminders.denied":
    "Naka-off ang mga abiso ng Via Fidei. I-on ang mga ito sa Settings para makatanggap ng mga paalala.",
  "reminders.readings.detail":
    "Araw-araw sa ganap na {time}, kasama ang mga pagbasa sa araw para sa iyong Simbahan. Isang linggo ang dina-download bawat pagkakataon habang naka-on.",
  "reminders.readings.saved": "Naka-save sa device na ito ang mga pagbasa para sa {count} araw.",
  "reminders.readings.title": "Mga Pagbasa Ngayon",
  "reminders.readings.body": "Buksan ang mga pagbasa sa araw.",
  "reminders.saved": "Na-save ang paalala.",
  "reminders.savedPrayer":
    "Na-save ang paalala. Nasa mga paborito mo na ang dasal at dina-download ito para magamit offline.",
  "reminders.kind.general": "Sandali ng pagdarasal",
  "reminders.kind.rosary": "Ang Rosaryo",
  "reminders.kind.chaplet": "Ang Koronilya ng Banal na Awa",
  "reminders.kind.prayer": "Isang tiyak na dasal",
  "reminders.body.general": "Isang sandali para magdasal kasama ang Via Fidei.",
  "reminders.body.rosary": "Oras na para magdasal ng Rosaryo.",
  "reminders.body.chaplet": "Oras na para magdasal ng Koronilya ng Banal na Awa.",
  "reminders.body.prayer": "Oras na para magdasal.",
  "reminders.body.hour": "Oras na para dasalin ang Oras na ito ng Liturhiya ng mga Oras.",
  "reminders.choosePrayer": "Piliin ang dasal",
  "reminders.howOften": "Gaano kadalas",
  "reminders.daily": "Araw-araw",
  "reminders.weekly": "Lingguhan",
  "reminders.biweekly": "Kada dalawang linggo",
  "reminders.onDay": "Araw",
  "reminders.time": "Oras",
  "reminders.when.daily": "Araw-araw sa ganap na {time}",
  "reminders.when.weekly": "Tuwing {day} sa ganap na {time}",
  "reminders.when.biweekly": "Kada dalawang linggo, tuwing {day}, sa ganap na {time}",
  "hours.office-of-readings": "Opisyo ng mga Pagbasa",
  "hours.morning": "Panalangin sa Umaga (Laudes)",
  "hours.midmorning": "Panalangin sa Kalagitnaan ng Umaga",
  "hours.midday": "Panalangin sa Tanghali",
  "hours.midafternoon": "Panalangin sa Kalagitnaan ng Hapon",
  "hours.evening": "Panalangin sa Gabi (Bisperas)",
  "hours.night": "Panalangin bago Matulog (Completas)",
  "hours.fullText": "Ang buong aprubadong teksto",
  "time.hour": "Oras",
  "time.minutes": "Minuto",
  "downloads.lede":
    "Mga pahina at ang audio ng pagdarasal na naka-save sa device na ito, handa kahit naka-airplane mode.",
  "downloads.empty":
    "Wala pang na-download. Piliin ang “I-download para sa offline” sa anumang dasal, gabay o nobena.",
  "downloads.total": "{count} ang na-download, {size} lahat",
  "downloads.withAudio": "May audio",
  "downloads.audioPending": "Inihahanda pa ang audio",
  "downloads.update": "I-update ang {title}",
  "downloads.remove": "Alisin ang {title}",
  "downloads.removed": "Inalis ang {title} sa device na ito.",
  "downloads.updated": "Napapanahon ang {title}.",
  "downloads.failed": "Hindi ma-download ang {title}. Suriin ang koneksyon at subukang muli.",
  "downloads.done": "Na-download ang {title} para magamit offline.",
  "downloads.download": "I-download para sa offline",
  "downloads.downloadHint": "Itatago ang pahinang ito at ang audio nito sa device na ito.",
  "downloads.saved": "Na-download",
  "downloads.savedHint": "Bubuksan ang iyong mga download.",
  "downloads.airplane":
    "Nabubuksan ang mga na-download na pahina at makakasabay ka sa pagdarasal kahit naka-airplane mode. Sinusuri ng Via Fidei ang mga pagbabago halos minsan bawat linggo.",
  "prayAlong.otherVoiceOffline":
    "Offline ka, kaya ang dasal na ito ay tumutugtog sa tinig kung saan ito na-download. Ida-download itong muli sa napili mong tinig kapag online ka na ulit.",
  "account.agreementUnreachable":
    "Hindi ma-load ang Kasunduan ng Via Fidei, kaya wala pang account na nagawa. Suriin ang iyong koneksyon at subukang muli.",
  "reminders.exact.note":
    "Maaaring dumating nang ilang minutong huli ang mga paalala sa device na ito. Para dumating ang mga ito sa eksaktong oras, payagan ang “Mga alarm at paalala” para sa Via Fidei.",
  "reminders.exact.allow": "Payagan ang eksaktong oras",
  "reminders.exact.on": "Darating ang mga paalala sa eksaktong oras.",
  "account.age.notChosen": "Hindi pa napipili",
  "sources.forLede":
    "Ang mga pinagkunang ginamit ng pahinang ito, kasama ang mga pahinang binasa at ang lisensiya ng bawat isa.",
  "sources.none": "Wala pang nakalistang pinagkunan para sa pahinang ito.",
  "reminders.readings.unavailable":
    "Hindi pa available ang mga pagbasa sa araw-araw para sa Simbahang ito.",
  "favorites.synced":
    "Nakatago sa iyong account: sinusundan ka ng mga paborito mo sa iba mo pang device at sa website.",
  "favorites.withdrawn": "Wala na sa listahan.",
  "favorites.removeFromFavorites": "Alisin sa mga paborito",
  "favorites.removeShort": "Alisin",
  "favorites.removeNamed": "Alisin ang {title} sa mga paborito",
  "favorites.removed": "Inalis na ang {title} sa iyong mga paborito.",
  "a11y.collapsed": "nakatiklop",
  "a11y.openHint": "Bubukas dito, sa pahinang ito.",
  "a11y.closeHint": "Isinasara itong muli.",
  "account.checkThisBox": "Lagyan ng tsek ang kahong ito para magpatuloy.",
  "account.delete.onThisPhone":
    "Sa device na ito, inaalis din ng Via Fidei ang iyong mga paborito, parokya, paalala, at ang wika ng panalangin, tinig at bilis. Mananatili ang hitsura, wika at mga download.",
  "account.error.networkHeld":
    "Napakaraming maling password ang nanggaling sa network na ito, kaya naka-pause ang pag-log in mula rito {duration}. Hindi naka-lock ang iyong account. Para makapag-log in ngayon, i-reset ang iyong password, o subukang muli sa ibang network, tulad ng mobile data.",
  "account.networkHeld.minutes.one": "nang {count} minuto",
  "account.networkHeld.minutes.few": "nang {count} minuto",
  "account.networkHeld.minutes.many": "nang {count} minuto",
  "account.networkHeld.minutes.other": "nang {count} minuto",
  "account.networkHeld.minutes.unknown": "nang ilang minuto",
  "parish.withdrawn.mine": "Wala na sa direktoryo ang iyong parokya, ang {name}.",
  "parish.withdrawn.page": "Wala na sa direktoryo ang parokyang ito.",
  "parish.withdrawn.reason.closed": "Nagsara na ito.",
  "parish.withdrawn.reason.not_in_communion": "Hindi ito ganap na kaisa ng Simbahang Katolika.",
  "parish.withdrawn.reason.not_catholic": "Hindi ito simbahang Katoliko.",
  "parish.withdrawn.reason.duplicate": "Dalawang beses itong nakalista.",
  "parish.withdrawn.choose": "Pumili ng ibang parokya",
  "parish.withdrawn.chooseHint": "Pupunta sa “Maghanap ng parokya”.",
  "parish.withdrawn.dismiss": "Isara",
  "parish.withdrawn.dismissHint":
    "Itinatago ang abisong ito. Walang laman ang “Parokya Ko” hanggang pumili ka ng parokya.",
  "parish.withdrawn.dismissed": "Naitago ang abiso.",
  "parish.moved": "Nakalista na ngayon ang {old} bilang {new}.",
  "prayAlong.pauseShort": "Ihinto",
  "prayAlong.resumeShort": "Ituloy",
  "prayAlong.stopShort": "Itigil",
  "downloads.updateShort": "I-update",
  "downloads.removeShort": "Alisin",
};

export const tl: AppDict = {
  ...base,
  ...s1tl,
  ...s2tl,
  ...s3tl,
  ...v12atl,
  ...v12btl,
  ...v12ctl,
  ...v12dtl,
  ...v12etl,
  ...v13atl,
  ...v13btl,
  ...v13ctl,
  ...v13dtl,
  ...v131atl,
  ...v131btl,
  ...v14tl,
  ...v14atl,
  ...v14btl,
  ...v14ctl,
  ...v14dtl,
  ...v14etl,
  ...v14ftl,
  ...v14gtl,
  ...v14pathstl,
  ...v14htl,
  ...v14nettl,
  ...v14keeptl,
  ...v14formstl,
  ...v14voicetl,
  ...v14wtl,
  ...v15stl,
  ...v15savetl,
  ...v15patl,
  ...v15datatl,
  ...v15inboxtl,
  ...v15parishtl,
  ...v15fixsactl,
  ...v15fixpatl,
  ...v15polishpatl,
  ...v15polishdatatl,
  ...v15r4polishtl,
  ...v15r4offlinetl,
  ...v15r5belltl,
  ...v15r7offlinetl,
  ...v15r7enginetl,
  ...v15r7polishtl,
  ...v15r8quiettl,
};
