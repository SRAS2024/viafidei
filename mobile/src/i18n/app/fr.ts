import type { AppDict, BaseDict } from "./en";
import { s1fr } from "./parts/s1/fr";
import { s2fr } from "./parts/s2/fr";
import { s3fr } from "./parts/s3/fr";
import { v12afr } from "./parts/v12a/fr";
import { v12bfr } from "./parts/v12b/fr";
import { v12cfr } from "./parts/v12c/fr";
import { v12dfr } from "./parts/v12d/fr";
import { v12efr } from "./parts/v12e/fr";
import { v13afr } from "./parts/v13a/fr";
import { v13bfr } from "./parts/v13b/fr";
import { v13cfr } from "./parts/v13c/fr";
import { v13dfr } from "./parts/v13d/fr";
import { v131afr } from "./parts/v131a/fr";
import { v131bfr } from "./parts/v131b/fr";
import { v14fr } from "./parts/v14/fr";
import { v14afr } from "./parts/v14a/fr";
import { v14bfr } from "./parts/v14b/fr";
import { v14cfr } from "./parts/v14c/fr";
import { v14dfr } from "./parts/v14d/fr";
import { v14efr } from "./parts/v14e/fr";
import { v14ffr } from "./parts/v14f/fr";
import { v14gfr } from "./parts/v14g/fr";
import { v14pathsfr } from "./parts/v14paths/fr";
import { v14hfr } from "./parts/v14h/fr";
import { v14netfr } from "./parts/v14net/fr";
import { v14keepfr } from "./parts/v14keep/fr";
import { v14formsfr } from "./parts/v14forms/fr";
import { v14voicefr } from "./parts/v14voice/fr";
import { v14wfr } from "./parts/v14w/fr";
import { v15sfr } from "./parts/v15s/fr";
import { v15savefr } from "./parts/v15save/fr";
import { v15pafr } from "./parts/v15pa/fr";
import { v15datafr } from "./parts/v15data/fr";
import { v15inboxfr } from "./parts/v15inbox/fr";
import { v15parishfr } from "./parts/v15parish/fr";
import { v15fixsacfr } from "./parts/v15fixsac/fr";
import { v15fixpafr } from "./parts/v15fixpa/fr";
import { v15polishpafr } from "./parts/v15polishpa/fr";
import { v15polishdatafr } from "./parts/v15polishdata/fr";
import { v15r4polishfr } from "./parts/v15r4polish/fr";
import { v15r4offlinefr } from "./parts/v15r4offline/fr";
import { v15r5bellfr } from "./parts/v15r5bell/fr";
import { v15r7offlinefr } from "./parts/v15r7offline/fr";
import { v15r7enginefr } from "./parts/v15r7engine/fr";
import { v15r7polishfr } from "./parts/v15r7polish/fr";
import { v15r8quietfr } from "./parts/v15r8quiet/fr";

const base: BaseDict = {
  "tabs.today": "Aujourd'hui",
  "tabs.calendar": "Calendrier",
  "nav.back": "Retour",
  "nav.close": "Fermer",
  "appearance.light": "Clair",
  "appearance.dark": "Sombre",
  "appearance.system": "Comme l’appareil",
  "language.followPhone": "Comme l’appareil",
  "loading.what": "Chargement : {what}",
  "offline.showingSaved": "Vous êtes hors ligne. Voici ce qui est enregistré sur cet appareil.",
  "offline.nothingSaved":
    "Vous êtes hors ligne, et ceci n'est pas encore enregistré sur cet appareil.",
  "offline.title": "Non enregistré sur cet appareil",
  "error.generic": "Un problème est survenu. Veuillez réessayer.",
  "error.title": "Impossible d’ouvrir cette page",
  "error.retry": "Réessayer",
  "error.withdrawn": "Cette page n'est plus publiée.",
  "notFound.title": "Page introuvable",
  "notFound.body": "Cette page n'est pas dans Via Fidei. Elle a peut-être été déplacée.",
  "notFound.action": "Aller à Aujourd'hui",
  "liturgical.label": "Couleur liturgique",
  "liturgical.white": "Blanc",
  "liturgical.green": "Vert",
  "liturgical.violet": "Violet",
  "liturgical.red": "Rouge",
  "liturgical.rose": "Rose",
  "liturgical.black": "Noir",
  "liturgical.gold": "Or",
  "liturgical.unknown": "Non indiquée",
  "common.share": "Partager",
  "item.machineTranslated": "Certaines parties de cette page sont une traduction automatique.",
  "search.label": "Rechercher dans Via Fidei",
  "common.opensBrowser": "S’ouvre dans votre navigateur.",
  "blocks.mentionHint": "Ouvre cette prière.",
  "item.onThisPage": "Sur cette page",
  "item.jumpHint": "Va à cette partie de la page.",
  "item.prayers": "Prières",
  "item.related": "Voir aussi",
  "item.fullText": "Lire le texte officiel",
  "item.stepByStep": "Guide pas à pas",
  "item.shareHint": "Partage le lien etviafidei.com de cette page.",
  "item.favoriteHint": "Garde cette page dans les favoris sur cet appareil.",
  "item.favorited": "Ajouté aux favoris : {title}.",
  "item.unfavorited": "Retiré des favoris : {title}.",
  "prayer.machine": "Traduction automatique",
  "prayer.instruction": "Indication : {text}",
  "prayer.versicle": "Verset : {text}",
  "prayer.response": "Répons : {text}",
  "novena.intention": "Intention",
  "novena.prayersOfDay": "Prières du jour",
  "novena.authorizedText": "Texte autorisé du {day}",
  "novena.authorizedTextShort": "Texte autorisé",
  "guide.steps": "{count} étapes",
  "rosary.mysteries": "Les mystères",
  "rosary.mystery": "Mystère {n} : {name}",
  "rosary.fruit": "Fruit : {fruit}",
  "rosary.prayedOn": "{name} : priés le {days}.",
  "prayAlong.heading": "Prier ensemble",
  "readings.choose": "Choisir : {label}",
  "readings.noText":
    "Le texte vérifié des lectures de ce jour n’est pas encore disponible dans la traduction du domaine public utilisée ici. Les références figurent ci-dessous.",
  "readings.douayCredit":
    "Texte biblique : la traduction Douay-Rheims (Challoner), du domaine public. La numérotation des versets du Lectionnaire est rapportée à celle de la Douay-Rheims (Vulgate).",
  "readings.sourceLink": "Lectures du jour : {source}",
  "today.prayerOfTheDay": "Prière du jour",
  "today.refresh": "Tirer pour actualiser",
  "search.exact": "Correspondances exactes",
  "search.more": "Autres résultats",
  "list.showMore": "Afficher plus",
  "list.shownOf": "{shown} sur {total}",
  "list.moreFailed": "La page suivante n’a pas pu être chargée. Veuillez réessayer.",
  "list.empty": "Rien n’est encore publié ici.",
  "list.filterBy": "Filtrer : {title}",
  "list.filter": "Filtrer",
  "history.readDocument": "Lire le document : {title}",
  "calendar.church": "Église",
  "calendar.churchHint": "Choisit l’Église dont le calendrier s’affiche.",
  "calendar.churchNote":
    "Aujourd’hui et le Calendrier suivent l’Église que vous choisissez. Si le calendrier propre d’une Église n’est pas encore dans Via Fidei, l’application le dit au lieu de montrer les jours d’une autre Église.",
  "calendar.notAvailable":
    "Le calendrier de cette Église n’est pas encore disponible dans Via Fidei.",
  "calendar.chooseDate": "Choisir une date",
  "calendar.goToToday": "Aller à aujourd’hui",
  "calendar.alreadyToday": "Aujourd’hui est déjà affiché.",
  "calendar.previousMonth": "Mois précédent",
  "calendar.nextMonth": "Mois suivant",
  "parish.mine": "Ma paroisse",
  "parish.unpin": "Retirer comme ma paroisse",
  "parish.near": "Près de moi",
  "parish.locationDenied":
    "Via Fidei ne peut pas voir votre position et ne peut donc pas lister les paroisses proches. Vous pouvez toujours chercher par nom ou par lieu ci-dessous.",
  "parish.openSettings": "Ouvrir les réglages",
  "parish.nearFound": "{count} paroisses près de vous.",
  "parish.nearNone": "Aucune paroisse trouvée près de vous.",
  "parish.widened": "Aucune n’était proche : la recherche s’est étendue à {km} km.",
  "parish.widenedAnywhere": "Aucune à moins de 800 km ; voici les plus proches.",
  "parish.search": "Trouver une paroisse",
  "parish.address": "Adresse",
  "parish.directions": "Itinéraire",
  "parish.directionsHint": "Ouvre Plans.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Rappels",
  "profile.downloads": "Téléchargements hors ligne",
  "profile.support": "Assistance",
  "profile.shareApp": "Partager Via Fidei",
  "profile.shareAppDetail": "Un lien pour télécharger Via Fidei",
  "profile.shareAppTitle": "Télécharger Via Fidei",
  "profile.prayerLanguageAuto": "Selon chaque prière",
  "profile.prayerLanguageNote":
    "Les prières s’ouvrent dans cette langue quand Via Fidei l’a. Le latin et le grec sont les textes reçus de l’Église.",
  "profile.speed": "Vitesse",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Gardés sur cet appareil. Connectez-vous, et vos favoris vous suivront sur vos autres appareils et sur le site.",
  "favorites.empty":
    "Rien pour l’instant. Choisissez « Favori » sur une prière, un saint ou un guide pour le garder ici.",
  "church.roman": "Romaine (latine)",
  "church.byzantine": "Byzantine",
  "church.maronite": "Maronite",
  "church.chaldean": "Chaldéenne",
  "church.coptic": "Copte",
  "church.syro-malabar": "Syro-malabare",
  "church.syro-malankara": "Syro-malankare",
  "church.armenian": "Arménienne",
  "church.ethiopic": "Éthiopienne",
  "church.eritrean": "Érythréenne",
  "church.melkite": "Grecque-melkite",
  "church.ukrainian": "Grecque-catholique ukrainienne",
  "church.ruthenian": "Ruthène",
  "church.romanian": "Grecque-catholique roumaine",
  "church.greek": "Grecque",
  "church.italo-albanian": "Italo-albanaise",
  "church.hungarian": "Grecque-catholique hongroise",
  "church.slovak": "Grecque-catholique slovaque",
  "church.bulgarian": "Grecque-catholique bulgare",
  "church.croatian-serbian": "Grecque-catholique de Križevci (Croatie et Serbie)",
  "church.macedonian": "Grecque-catholique macédonienne",
  "church.albanian": "Grecque-catholique albanaise",
  "church.belarusian": "Grecque-catholique biélorusse",
  "church.russian": "Grecque-catholique russe",
  "church.syriac": "Syriaque",
  "account.offline": "Vous êtes hors ligne. Connectez-vous à Internet et réessayez.",
  "account.error.placeholderName": "Veuillez saisir vos vrais prénom et nom.",
  "account.signedOut": "Vous êtes déconnecté. Vos favoris restent sur cet appareil.",
  "account.deleted":
    "Votre compte a été supprimé. Vos favoris, votre paroisse et vos rappels ont aussi été retirés de cet appareil.",
  "account.syncNote":
    "Avec un compte, vos favoris, réglages et Ma paroisse vous suivent sur vos autres téléphones et sur le site.",
  "account.forgot.websiteNote":
    "Le lien de l’e-mail ouvre le site Via Fidei, où vous choisissez un nouveau mot de passe.",
  "account.age.invalid": "Veuillez choisir le mois et l'année de votre naissance.",
  "account.agreementChanged":
    "Le Contrat Via Fidei vient de changer. Veuillez le lire et l'accepter à nouveau.",
  "account.agreementNotNow": "Pas maintenant (déconnecte le compte)",
  "account.agreementHeldSignedOut":
    "Vous êtes déconnecté. Acceptez le Contrat Via Fidei à la connexion pour utiliser votre compte.",
  "account.agreementHeld":
    "Les favoris et réglages de votre compte sont en pause jusqu'à ce que vous acceptiez le Contrat Via Fidei actuel.",
  "account.continue": "Continuer",
  "account.keepAccount": "Garder mon compte",
  "prayAlong.waitingNetwork": "La connexion a été perdue. La prière reprend dès son retour.",
  "prayAlong.offlineNotDownloaded":
    "Vous êtes hors ligne et l'audio de cette prière n'est pas téléchargé. Téléchargez-le dans Profil, Téléchargements, pour prier hors ligne.",
  "profile.audioNoteLive": "La voix et la vitesse servent chaque fois que vous priez avec l'audio.",
  "reminders.denied":
    "Les notifications de Via Fidei sont désactivées. Activez-les dans les réglages de votre appareil pour recevoir les rappels.",
  "reminders.readings.detail":
    "Chaque jour à {time}, avec les lectures du jour de votre Église. Une semaine est téléchargée à la fois tant que c'est activé.",
  "reminders.readings.saved": "Lectures enregistrées sur cet appareil pour {count} jours.",
  "reminders.readings.title": "Lectures du jour",
  "reminders.readings.body": "Ouvrez les lectures du jour.",
  "reminders.saved": "Rappel enregistré.",
  "reminders.savedPrayer":
    "Rappel enregistré. La prière est dans vos favoris et se télécharge pour une utilisation hors ligne.",
  "reminders.kind.general": "Un moment de prière",
  "reminders.kind.rosary": "Le Rosaire",
  "reminders.kind.chaplet": "Le Chapelet de la Divine Miséricorde",
  "reminders.kind.prayer": "Une prière précise",
  "reminders.body.general": "Un moment pour prier avec Via Fidei.",
  "reminders.body.rosary": "C'est l'heure de prier le Rosaire.",
  "reminders.body.chaplet": "C'est l'heure de prier le Chapelet de la Divine Miséricorde.",
  "reminders.body.prayer": "C'est l'heure de prier.",
  "reminders.body.hour": "C'est l'heure de prier cette Heure de la Liturgie des Heures.",
  "reminders.choosePrayer": "Choisissez la prière",
  "reminders.howOften": "Fréquence",
  "reminders.daily": "Chaque jour",
  "reminders.weekly": "Chaque semaine",
  "reminders.biweekly": "Toutes les deux semaines",
  "reminders.onDay": "Jour",
  "reminders.time": "Heure",
  "reminders.when.daily": "Chaque jour à {time}",
  "reminders.when.weekly": "Chaque {day} à {time}",
  "reminders.when.biweekly": "Toutes les deux semaines le {day} à {time}",
  "hours.office-of-readings": "Office des lectures",
  "hours.morning": "Laudes",
  "hours.midmorning": "Tierce",
  "hours.midday": "Sexte",
  "hours.midafternoon": "None",
  "hours.evening": "Vêpres",
  "hours.night": "Complies",
  "hours.fullText": "Le texte approuvé complet",
  "time.hour": "Heure",
  "time.minutes": "Minutes",
  "downloads.lede": "Pages et leur audio de prière gardés sur cet appareil, prêts en mode avion.",
  "downloads.empty":
    "Rien de téléchargé. Choisissez « Télécharger pour une utilisation hors ligne » sur une prière, un guide ou une neuvaine.",
  "downloads.total": "{count} téléchargés, {size} au total",
  "downloads.withAudio": "Avec l'audio",
  "downloads.audioPending": "Audio encore en préparation",
  "downloads.update": "Mettre à jour {title}",
  "downloads.remove": "Retirer {title}",
  "downloads.removed": "Retiré de cet appareil : {title}.",
  "downloads.updated": "{title} est à jour.",
  "downloads.failed": "Téléchargement impossible : {title}. Vérifiez la connexion et réessayez.",
  "downloads.done": "Téléchargé pour une utilisation hors ligne : {title}.",
  "downloads.download": "Télécharger pour une utilisation hors ligne",
  "downloads.downloadHint": "Garde cette page et son audio sur cet appareil.",
  "downloads.saved": "Téléchargé",
  "downloads.savedHint": "Ouvre vos téléchargements.",
  "downloads.airplane":
    "Les pages téléchargées s’ouvrent et prient avec vous en mode avion. Via Fidei cherche les changements environ une fois par semaine.",
  "prayAlong.otherVoiceOffline":
    "Vous êtes hors ligne : cette prière est donc lue avec la voix choisie lors du téléchargement. Elle sera téléchargée de nouveau avec la voix choisie dès votre retour en ligne.",
  "account.agreementUnreachable":
    "L'Accord Via Fidei n'a pas pu être chargé : le compte n'a donc pas encore été créé. Vérifiez votre connexion et réessayez.",
  "reminders.exact.note":
    "Les rappels peuvent arriver avec quelques minutes de retard sur cet appareil. Pour les recevoir à l’heure exacte, autorisez « Alarmes et rappels » pour Via Fidei.",
  "reminders.exact.allow": "Autoriser les heures exactes",
  "reminders.exact.on": "Les rappels arriveront à l'heure exacte.",
  "account.age.notChosen": "Non choisi",
  "sources.forLede":
    "Les sources sur lesquelles s'appuie cette page, avec les pages consultées et la licence de chacune.",
  "sources.none": "Aucune source n'est encore indiquée pour cette page.",
  "reminders.readings.unavailable":
    "Les lectures du jour ne sont pas encore disponibles pour cette Église.",
  "favorites.synced":
    "Gardés avec votre compte : vos favoris vous suivent sur vos autres appareils et sur le site.",
  "favorites.withdrawn": "N’est plus disponible.",
  "favorites.removeFromFavorites": "Retirer des favoris",
  "favorites.removeShort": "Retirer",
  "favorites.removeNamed": "Retirer {title} des favoris",
  "favorites.removed": "Retiré de vos favoris : {title}.",
  "a11y.collapsed": "réduit",
  "a11y.openHint": "S’ouvre ici, sur cette page.",
  "a11y.closeHint": "Le referme.",
  "account.checkThisBox": "Cochez cette case pour continuer.",
  "account.delete.onThisPhone":
    "Sur cet appareil, Via Fidei retire aussi vos favoris, votre paroisse, vos rappels, ainsi que votre langue de prière, votre voix et votre vitesse. Votre apparence, votre langue et vos téléchargements restent.",
  "account.error.networkHeld":
    "Trop de mots de passe erronés ont été saisis depuis ce réseau, donc la connexion depuis ce réseau est suspendue {duration}. Votre compte n’est pas bloqué. Pour vous connecter maintenant, réinitialisez votre mot de passe, ou réessayez depuis un autre réseau, comme les données mobiles.",
  "account.networkHeld.minutes.one": "pendant {count} minute",
  "account.networkHeld.minutes.few": "pendant {count} minutes",
  "account.networkHeld.minutes.many": "pendant {count} minutes",
  "account.networkHeld.minutes.other": "pendant {count} minutes",
  "account.networkHeld.minutes.unknown": "pendant quelques minutes",
  "parish.withdrawn.mine": "Votre paroisse, {name}, ne figure plus dans l’annuaire.",
  "parish.withdrawn.page": "Cette paroisse ne figure plus dans l’annuaire.",
  "parish.withdrawn.reason.closed": "Elle a fermé.",
  "parish.withdrawn.reason.not_in_communion":
    "Elle n’est pas en pleine communion avec l’Église catholique.",
  "parish.withdrawn.reason.not_catholic": "Ce n’est pas une église catholique.",
  "parish.withdrawn.reason.duplicate": "Elle figurait deux fois.",
  "parish.withdrawn.choose": "Choisir une autre paroisse",
  "parish.withdrawn.chooseHint": "Va à « Trouver une paroisse ».",
  "parish.withdrawn.dismiss": "Masquer",
  "parish.withdrawn.dismissHint":
    "Masque cet avis. « Ma paroisse » reste vide jusqu’à ce que vous choisissiez une paroisse.",
  "parish.withdrawn.dismissed": "Avis masqué.",
  "parish.moved": "{old} figure désormais sous le nom {new}.",
  "prayAlong.pauseShort": "Pause",
  "prayAlong.resumeShort": "Reprendre",
  "prayAlong.stopShort": "Arrêter",
  "downloads.updateShort": "Mettre à jour",
  "downloads.removeShort": "Retirer",
};

export const fr: AppDict = {
  ...base,
  ...s1fr,
  ...s2fr,
  ...s3fr,
  ...v12afr,
  ...v12bfr,
  ...v12cfr,
  ...v12dfr,
  ...v12efr,
  ...v13afr,
  ...v13bfr,
  ...v13cfr,
  ...v13dfr,
  ...v131afr,
  ...v131bfr,
  ...v14fr,
  ...v14afr,
  ...v14bfr,
  ...v14cfr,
  ...v14dfr,
  ...v14efr,
  ...v14ffr,
  ...v14gfr,
  ...v14pathsfr,
  ...v14hfr,
  ...v14netfr,
  ...v14keepfr,
  ...v14formsfr,
  ...v14voicefr,
  ...v14wfr,
  ...v15sfr,
  ...v15savefr,
  ...v15pafr,
  ...v15datafr,
  ...v15inboxfr,
  ...v15parishfr,
  ...v15fixsacfr,
  ...v15fixpafr,
  ...v15polishpafr,
  ...v15polishdatafr,
  ...v15r4polishfr,
  ...v15r4offlinefr,
  ...v15r5bellfr,
  ...v15r7offlinefr,
  ...v15r7enginefr,
  ...v15r7polishfr,
  ...v15r8quietfr,
};
