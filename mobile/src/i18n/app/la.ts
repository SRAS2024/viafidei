import type { AppDict, BaseDict } from "./en";
import { s1la } from "./parts/s1/la";
import { s2la } from "./parts/s2/la";
import { s3la } from "./parts/s3/la";
import { v12ala } from "./parts/v12a/la";
import { v12bla } from "./parts/v12b/la";
import { v12cla } from "./parts/v12c/la";
import { v12dla } from "./parts/v12d/la";
import { v12ela } from "./parts/v12e/la";
import { v13ala } from "./parts/v13a/la";
import { v13bla } from "./parts/v13b/la";
import { v13cla } from "./parts/v13c/la";
import { v13dla } from "./parts/v13d/la";
import { v131ala } from "./parts/v131a/la";
import { v131bla } from "./parts/v131b/la";
import { v14la } from "./parts/v14/la";
import { v14ala } from "./parts/v14a/la";
import { v14bla } from "./parts/v14b/la";
import { v14cla } from "./parts/v14c/la";
import { v14dla } from "./parts/v14d/la";
import { v14ela } from "./parts/v14e/la";
import { v14fla } from "./parts/v14f/la";
import { v14gla } from "./parts/v14g/la";
import { v14pathsla } from "./parts/v14paths/la";
import { v14hla } from "./parts/v14h/la";
import { v14netla } from "./parts/v14net/la";
import { v14keepla } from "./parts/v14keep/la";
import { v14formsla } from "./parts/v14forms/la";
import { v14voicela } from "./parts/v14voice/la";
import { v14wla } from "./parts/v14w/la";
import { v15sla } from "./parts/v15s/la";
import { v15savela } from "./parts/v15save/la";
import { v15pala } from "./parts/v15pa/la";
import { v15datala } from "./parts/v15data/la";
import { v15inboxla } from "./parts/v15inbox/la";
import { v15parishla } from "./parts/v15parish/la";
import { v15fixsacla } from "./parts/v15fixsac/la";
import { v15fixpala } from "./parts/v15fixpa/la";
import { v15polishpala } from "./parts/v15polishpa/la";
import { v15polishdatala } from "./parts/v15polishdata/la";
import { v15r4polishla } from "./parts/v15r4polish/la";
import { v15r4offlinela } from "./parts/v15r4offline/la";
import { v15r5bellla } from "./parts/v15r5bell/la";
import { v15r7offlinela } from "./parts/v15r7offline/la";
import { v15r7enginela } from "./parts/v15r7engine/la";
import { v15r7polishla } from "./parts/v15r7polish/la";
import { v15r8quietla } from "./parts/v15r8quiet/la";

const base: BaseDict = {
  "tabs.today": "Hodie",
  "tabs.calendar": "Calendarium",
  "nav.back": "Retro",
  "nav.close": "Claude",
  "appearance.light": "Clara",
  "appearance.dark": "Obscura",
  "appearance.system": "Ut in instrumento",
  "language.followPhone": "Ut in instrumento",
  "loading.what": "Oneratio: {what}",
  "offline.showingSaved": "Sine conexu es. Quae in hoc instrumento servata sunt ostenduntur.",
  "offline.nothingSaved": "Sine conexu es, et hoc nondum in hoc instrumento servatum est.",
  "offline.title": "In hoc instrumento non servatum",
  "error.generic": "Aliquid erravit. Iterum conare.",
  "error.title": "Haec pagina aperiri non potuit",
  "error.retry": "Iterum conare",
  "error.withdrawn": "Haec pagina iam non editur.",
  "notFound.title": "Pagina non inventa",
  "notFound.body": "Haec pagina in Via Fidei non est. Fortasse alio translata est.",
  "notFound.action": "Ad paginam Hodie",
  "liturgical.label": "Color liturgicus",
  "liturgical.white": "Albus",
  "liturgical.green": "Viridis",
  "liturgical.violet": "Violaceus",
  "liturgical.red": "Ruber",
  "liturgical.rose": "Rosaceus",
  "liturgical.black": "Niger",
  "liturgical.gold": "Aureus",
  "liturgical.unknown": "Non indicatus",
  "common.share": "Communica",
  "item.machineTranslated": "Partes huius paginae a machina conversae sunt.",
  "search.label": "In Via Fidei quaere",
  "common.opensBrowser": "In navigatro aperitur.",
  "blocks.mentionHint": "Hanc orationem aperit.",
  "item.onThisPage": "In hac pagina",
  "item.jumpHint": "Ad hanc paginae partem transit.",
  "item.prayers": "Orationes",
  "item.related": "Coniuncta",
  "item.fullText": "Textum officialem lege",
  "item.stepByStep": "Enchiridion gradatim procedens",
  "item.shareHint": "Nexum huius paginae in etviafidei.com communicat.",
  "item.favoriteHint": "Hanc paginam inter dilecta in hoc instrumento servat.",
  "item.favorited": "Inter dilecta additum: {title}.",
  "item.unfavorited": "Ex dilectis remotum: {title}.",
  "prayer.machine": "Translatio machinalis",
  "prayer.instruction": "Rubrica: {text}",
  "prayer.versicle": "Versus: {text}",
  "prayer.response": "Responsorium: {text}",
  "novena.intention": "Intentio",
  "novena.prayersOfDay": "Orationes diei",
  "novena.authorizedText": "Textus approbatus: {day}",
  "novena.authorizedTextShort": "Textus approbatus",
  "guide.steps": "{count} gradus",
  "rosary.mysteries": "Mysteria",
  "rosary.mystery": "Mysterium {n}: {name}",
  "rosary.fruit": "Fructus: {fruit}",
  "rosary.prayedOn": "{name}: orantur {days}.",
  "prayAlong.heading": "Una ora",
  "readings.choose": "Elige: {label}",
  "readings.noText":
    "Textus probatus lectionum huius diei nondum praesto est in versione publici iuris hic adhibita. Loci infra ostenduntur.",
  "readings.douayCredit":
    "Textus Scripturae: versio Douay-Rheims (Challoner), publici iuris. Numeri versuum Lectionarii ad numeros Douay-Rheims (Vulgatae) accommodantur.",
  "readings.sourceLink": "Lectiones diei: {source}",
  "today.prayerOfTheDay": "Oratio diei",
  "today.refresh": "Trahe ut renoves",
  "search.exact": "Congruentia exacta",
  "search.more": "Plura",
  "list.showMore": "Plura ostende",
  "list.shownOf": "{shown} ex {total}",
  "list.moreFailed": "Pagina sequens onerari non potuit. Iterum conare.",
  "list.empty": "Nihil hic adhuc editum est.",
  "list.filterBy": "Cola: {title}",
  "list.filter": "Cola",
  "history.readDocument": "Documentum lege: {title}",
  "calendar.church": "Ecclesia",
  "calendar.churchHint": "Ecclesiam eligit cuius calendarium ostenditur.",
  "calendar.churchNote":
    "Hodie et Calendarium Ecclesiam a te electam sequuntur. Ubi calendarium proprium Ecclesiae nondum in Via Fidei est, applicatio id dicit, non dies alterius Ecclesiae ostendit.",
  "calendar.notAvailable": "Calendarium huius Ecclesiae nondum in Via Fidei praesto est.",
  "calendar.chooseDate": "Diem elige",
  "calendar.goToToday": "Ad hodiernum diem",
  "calendar.alreadyToday": "Hodiernus dies iam ostenditur.",
  "calendar.previousMonth": "Mensis prior",
  "calendar.nextMonth": "Mensis sequens",
  "parish.mine": "Paroecia mea",
  "parish.unpin": "Ut paroeciam meam remove",
  "parish.near": "Prope me",
  "parish.locationDenied":
    "Via Fidei locum tuum videre non potest, itaque paroecias propinquas enumerare non potest. Tamen infra nomine vel loco quaerere potes.",
  "parish.openSettings": "Optiones aperi",
  "parish.nearFound": "{count} paroeciae prope te.",
  "parish.nearNone": "Nullae paroeciae prope te inventae sunt.",
  "parish.widened": "Nulla prope erat, itaque inquisitio ad {km} chiliometra dilatata est.",
  "parish.widenedAnywhere": "Nulla intra 800 chiliometra; hae sunt proximae.",
  "parish.search": "Paroeciam inveni",
  "parish.address": "Inscriptio",
  "parish.directions": "Iter",
  "parish.directionsHint": "Tabulas aperit.",
  "parish.miles": "{n} mil.",
  "parish.km": "{n} km",
  "profile.reminders": "Monita",
  "profile.downloads": "Res depromptae sine conexu",
  "profile.support": "Auxilium",
  "profile.shareApp": "Via Fidei communica",
  "profile.shareAppDetail": "Nexus ad Via Fidei depromendam",
  "profile.shareAppTitle": "Via Fidei deprome",
  "profile.prayerLanguageAuto": "Ut quaeque oratio eligit",
  "profile.prayerLanguageNote":
    "Orationes hac lingua aperiuntur ubi Via Fidei eam habet. Latina et Graeca sunt textus ab Ecclesia traditi.",
  "profile.speed": "Celeritas",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "In hoc instrumento servata. Intra, et dilecta tua te in aliis instrumentis et in situ sequentur.",
  "favorites.empty":
    "Nihil adhuc. Elige «Ad dilecta» in quavis oratione, sancto vel enchiridio, ut hic servetur.",
  "church.roman": "Romana (Latina)",
  "church.byzantine": "Byzantina",
  "church.maronite": "Maronitica",
  "church.chaldean": "Chaldaica",
  "church.coptic": "Coptica",
  "church.syro-malabar": "Syro-Malabarensis",
  "church.syro-malankara": "Syro-Malankarensis",
  "church.armenian": "Armena",
  "church.ethiopic": "Aethiopica",
  "church.eritrean": "Erythraea",
  "church.melkite": "Melchitica Graeca",
  "church.ukrainian": "Ucraina Graeca",
  "church.ruthenian": "Ruthena",
  "church.romanian": "Romena Graeca",
  "church.greek": "Graeca",
  "church.italo-albanian": "Italo-Albanensis",
  "church.hungarian": "Hungarica Graeca",
  "church.slovak": "Slovaca Graeca",
  "church.bulgarian": "Bulgarica Graeca",
  "church.croatian-serbian": "Crisiensis Graeca (Croatia et Serbia)",
  "church.macedonian": "Macedonica Graeca",
  "church.albanian": "Albanensis Graeca",
  "church.belarusian": "Bielorussica Graeca",
  "church.russian": "Russica Graeca",
  "church.syriac": "Syra",
  "account.offline": "Sine conexu es. Te conecte cum interreti et iterum conare.",
  "account.error.placeholderName": "Scribe verum praenomen et nomen tuum.",
  "account.signedOut": "Egressus es. Dilecta tua in hoc instrumento manent.",
  "account.deleted":
    "Ratio tua deleta est. Dilecta, paroecia et admonitiones tuae etiam ex hoc instrumento remotae sunt.",
  "account.syncNote":
    "Ratione habita, dilecta, optiones et paroecia tua te in aliis telephonis et in situ sequuntur.",
  "account.forgot.websiteNote":
    "Nexus in epistula situm Via Fidei aperit, ubi novam tesseram eligis.",
  "account.age.invalid": "Elige mensem et annum ortus tui.",
  "account.agreementChanged": "Pactum Via Fidei modo mutatum est. Lege et iterum accipe.",
  "account.agreementNotNow": "Non nunc (e ratione egreditur)",
  "account.agreementHeldSignedOut":
    "Egressus es. Pactum Via Fidei accipe cum ingrederis, ut ratione utaris.",
  "account.agreementHeld":
    "Dilecta et optiones rationis tuae suspensa sunt donec Pactum Via Fidei praesens accipias.",
  "account.continue": "Perge",
  "account.keepAccount": "Rationem meam serva",
  "prayAlong.waitingNetwork": "Conexus amissus est. Oratio pergit cum redierit.",
  "prayAlong.offlineNotDownloaded":
    "Sine conexu es, et sonus huius orationis non est depromptus. Deprome eum in Profilo, Deprompta, ut sine conexu ores.",
  "profile.audioNoteLive": "Vox et celeritas adhibentur quotiens una oras.",
  "reminders.denied":
    "Nuntii Via Fidei exstincti sunt. Eos in Optionibus accende ut monita accipias.",
  "reminders.readings.detail":
    "Cotidie hora {time}, cum lectionibus diei Ecclesiae tuae. Dum accensum est, hebdomas una simul depromitur.",
  "reminders.readings.saved": "Lectiones in hoc instrumento servatae pro {count} diebus.",
  "reminders.readings.title": "Lectiones hodiernae",
  "reminders.readings.body": "Aperi lectiones diei.",
  "reminders.saved": "Monitum servatum.",
  "reminders.savedPrayer":
    "Monitum servatum. Oratio in dilectis est et ad usum sine conexu depromitur.",
  "reminders.kind.general": "Momentum orationis",
  "reminders.kind.rosary": "Rosarium",
  "reminders.kind.chaplet": "Corona Divinae Misericordiae",
  "reminders.kind.prayer": "Oratio certa",
  "reminders.body.general": "Momentum orandi cum Via Fidei.",
  "reminders.body.rosary": "Tempus est Rosarium orandi.",
  "reminders.body.chaplet": "Tempus est Coronam Divinae Misericordiae orandi.",
  "reminders.body.prayer": "Tempus est orandi.",
  "reminders.body.hour": "Tempus est hanc Horam Liturgiae Horarum orandi.",
  "reminders.choosePrayer": "Elige orationem",
  "reminders.howOften": "Quam saepe",
  "reminders.daily": "Cotidie",
  "reminders.weekly": "Singulis hebdomadis",
  "reminders.biweekly": "Alternis hebdomadis",
  "reminders.onDay": "Dies",
  "reminders.time": "Hora",
  "reminders.when.daily": "Cotidie hora {time}",
  "reminders.when.weekly": "Singulis hebdomadis, {day}, hora {time}",
  "reminders.when.biweekly": "Alternis hebdomadis, {day}, hora {time}",
  "hours.office-of-readings": "Officium lectionis",
  "hours.morning": "Laudes matutinae",
  "hours.midmorning": "Tertia",
  "hours.midday": "Sexta",
  "hours.midafternoon": "Nona",
  "hours.evening": "Vesperae",
  "hours.night": "Completorium",
  "hours.fullText": "Textus approbatus integer",
  "time.hour": "Hora",
  "time.minutes": "Minuta",
  "downloads.lede":
    "Paginae et earum soni orationis in hoc instrumento servati, parati in modo aeroplani.",
  "downloads.empty":
    "Nihil adhuc depromptum. Elige «Deprome ad usum sine conexu» in oratione, enchiridio aut novendiali.",
  "downloads.total": "{count} deprompta, {size} omnino",
  "downloads.withAudio": "Cum sono",
  "downloads.audioPending": "Sonus adhuc paratur",
  "downloads.update": "Renova {title}",
  "downloads.remove": "Tolle ex hoc instrumento: {title}",
  "downloads.removed": "Ex hoc instrumento remotum: {title}.",
  "downloads.updated": "Renovatum: {title}.",
  "downloads.failed": "Deprompi non potuit: {title}. Conexum inspice et iterum conare.",
  "downloads.done": "Ad usum sine conexu depromptum: {title}.",
  "downloads.download": "Deprome ad usum sine conexu",
  "downloads.downloadHint": "Hanc paginam et eius sonum in hoc instrumento servat.",
  "downloads.saved": "Depromptum",
  "downloads.savedHint": "Deprompta tua aperit.",
  "downloads.airplane":
    "Paginae depromptae in modo aeroplani aperiuntur et tecum orant. Via Fidei mutationes semel fere in hebdomada quaerit.",
  "prayAlong.otherVoiceOffline":
    "Sine conexu es; ideo haec oratio ea voce sonat qua deprompta est. Cum conexus redierit, voce electa iterum deprometur.",
  "account.agreementUnreachable":
    "Pactum Via Fidei onerari non potuit; ideo ratio nondum facta est. Conexionem inspice et iterum conare.",
  "reminders.exact.note":
    "Monita in hoc instrumento paucis minutis serius advenire possunt. Ut tempore exacto adveniant, Via Fidei permitte «Alarms & reminders».",
  "reminders.exact.allow": "Tempora exacta permitte",
  "reminders.exact.on": "Monita tempore exacto advenient.",
  "account.age.notChosen": "Non electum",
  "sources.forLede": "Fontes quibus haec pagina nititur, cum paginis lectis et licentia cuiusque.",
  "sources.none": "Nulli fontes huic paginae adhuc indicantur.",
  "reminders.readings.unavailable": "Lectiones cotidianae huic Ecclesiae nondum praesto sunt.",
  "favorites.synced":
    "Cum ratione tua servata: dilecta tua te in aliis instrumentis et in situ sequuntur.",
  "favorites.withdrawn": "Iam non praesto est.",
  "favorites.removeFromFavorites": "E dilectis remove",
  "favorites.removeShort": "Tolle",
  "favorites.removeNamed": "Remove ex dilectis: {title}",
  "favorites.removed": "Ex dilectis remotum: {title}.",
  "a11y.collapsed": "contractum",
  "a11y.openHint": "Hic aperitur, in hac pagina.",
  "a11y.closeHint": "Iterum clauditur.",
  "account.checkThisBox": "Hanc capsulam nota ut pergas.",
  "account.delete.onThisPhone":
    "In hoc instrumento Via Fidei etiam dilecta, paroeciam, admonitiones, atque linguam orationis, vocem et celeritatem tuam removet. Species, lingua et res depromptae manent.",
  "account.error.networkHeld":
    "Ex hoc rete nimis multae tesserae falsae missae sunt, itaque {duration} ex eo intrare non licet. Ratio tua non tenetur. Ut nunc intres, tesseram tuam renova, aut ex alio rete iterum conare, ut ex rete telephoni mobilis.",
  "account.networkHeld.minutes.one": "per {count} minutum",
  "account.networkHeld.minutes.few": "per {count} minuta",
  "account.networkHeld.minutes.many": "per {count} minuta",
  "account.networkHeld.minutes.other": "per {count} minuta",
  "account.networkHeld.minutes.unknown": "per pauca minuta",
  "parish.withdrawn.mine": "Paroecia tua, {name}, iam non in indice est.",
  "parish.withdrawn.page": "Haec paroecia iam non in indice est.",
  "parish.withdrawn.reason.closed": "Clausa est.",
  "parish.withdrawn.reason.not_in_communion": "In plena communione cum Ecclesia catholica non est.",
  "parish.withdrawn.reason.not_catholic": "Ecclesia catholica non est.",
  "parish.withdrawn.reason.duplicate": "Bis inscripta erat.",
  "parish.withdrawn.choose": "Aliam paroeciam elige",
  "parish.withdrawn.chooseHint": "Ad «Paroeciam inveni» ducit.",
  "parish.withdrawn.dismiss": "Omitte",
  "parish.withdrawn.dismissHint":
    "Hunc nuntium celat. «Paroecia mea» vacua manet donec paroeciam eligas.",
  "parish.withdrawn.dismissed": "Nuntius celatus.",
  "parish.moved": "{old} nunc ut {new} inscribitur.",
  "prayAlong.pauseShort": "Intermitte",
  "prayAlong.resumeShort": "Resume",
  "prayAlong.stopShort": "Siste",
  "downloads.updateShort": "Renova",
  "downloads.removeShort": "Tolle",
};

export const la: AppDict = {
  ...base,
  ...s1la,
  ...s2la,
  ...s3la,
  ...v12ala,
  ...v12bla,
  ...v12cla,
  ...v12dla,
  ...v12ela,
  ...v13ala,
  ...v13bla,
  ...v13cla,
  ...v13dla,
  ...v131ala,
  ...v131bla,
  ...v14la,
  ...v14ala,
  ...v14bla,
  ...v14cla,
  ...v14dla,
  ...v14ela,
  ...v14fla,
  ...v14gla,
  ...v14pathsla,
  ...v14hla,
  ...v14netla,
  ...v14keepla,
  ...v14formsla,
  ...v14voicela,
  ...v14wla,
  ...v15sla,
  ...v15savela,
  ...v15pala,
  ...v15datala,
  ...v15inboxla,
  ...v15parishla,
  ...v15fixsacla,
  ...v15fixpala,
  ...v15polishpala,
  ...v15polishdatala,
  ...v15r4polishla,
  ...v15r4offlinela,
  ...v15r5bellla,
  ...v15r7offlinela,
  ...v15r7enginela,
  ...v15r7polishla,
  ...v15r8quietla,
};
