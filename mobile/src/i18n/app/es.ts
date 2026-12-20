import type { AppDict, BaseDict } from "./en";
import { s1es } from "./parts/s1/es";
import { s2es } from "./parts/s2/es";
import { s3es } from "./parts/s3/es";
import { v12aes } from "./parts/v12a/es";
import { v12bes } from "./parts/v12b/es";
import { v12ces } from "./parts/v12c/es";
import { v12des } from "./parts/v12d/es";
import { v12ees } from "./parts/v12e/es";
import { v13aes } from "./parts/v13a/es";
import { v13bes } from "./parts/v13b/es";
import { v13ces } from "./parts/v13c/es";
import { v13des } from "./parts/v13d/es";
import { v131aes } from "./parts/v131a/es";
import { v131bes } from "./parts/v131b/es";
import { v14es } from "./parts/v14/es";
import { v14aes } from "./parts/v14a/es";
import { v14bes } from "./parts/v14b/es";
import { v14ces } from "./parts/v14c/es";
import { v14des } from "./parts/v14d/es";
import { v14ees } from "./parts/v14e/es";
import { v14fes } from "./parts/v14f/es";
import { v14ges } from "./parts/v14g/es";
import { v14pathses } from "./parts/v14paths/es";
import { v14hes } from "./parts/v14h/es";
import { v14netes } from "./parts/v14net/es";
import { v14keepes } from "./parts/v14keep/es";
import { v14formses } from "./parts/v14forms/es";
import { v14voicees } from "./parts/v14voice/es";
import { v14wes } from "./parts/v14w/es";
import { v15ses } from "./parts/v15s/es";
import { v15savees } from "./parts/v15save/es";
import { v15paes } from "./parts/v15pa/es";
import { v15dataes } from "./parts/v15data/es";
import { v15inboxes } from "./parts/v15inbox/es";
import { v15parishes } from "./parts/v15parish/es";
import { v15fixsaces } from "./parts/v15fixsac/es";
import { v15fixpaes } from "./parts/v15fixpa/es";
import { v15polishpaes } from "./parts/v15polishpa/es";
import { v15polishdataes } from "./parts/v15polishdata/es";
import { v15r4polishes } from "./parts/v15r4polish/es";
import { v15r4offlinees } from "./parts/v15r4offline/es";
import { v15r5belles } from "./parts/v15r5bell/es";
import { v15r7offlinees } from "./parts/v15r7offline/es";
import { v15r7enginees } from "./parts/v15r7engine/es";
import { v15r7polishes } from "./parts/v15r7polish/es";
import { v15r8quietes } from "./parts/v15r8quiet/es";

const base: BaseDict = {
  "tabs.today": "Hoy",
  "tabs.calendar": "Calendario",
  "nav.back": "Atrás",
  "nav.close": "Cerrar",
  "appearance.light": "Claro",
  "appearance.dark": "Oscuro",
  "appearance.system": "Igual que el dispositivo",
  "language.followPhone": "Igual que el dispositivo",
  "loading.what": "Cargando {what}",
  "offline.showingSaved": "Estás sin conexión. Se muestra lo guardado en este dispositivo.",
  "offline.nothingSaved": "Estás sin conexión y esto aún no se ha guardado en este dispositivo.",
  "offline.title": "No guardado en este dispositivo",
  "error.generic": "Algo salió mal. Inténtalo de nuevo.",
  "error.title": "No se pudo abrir esta página",
  "error.retry": "Intentar de nuevo",
  "error.withdrawn": "Esta página ya no está publicada.",
  "notFound.title": "Página no encontrada",
  "notFound.body": "Esta página no está en Via Fidei. Puede que se haya movido.",
  "notFound.action": "Ir a Hoy",
  "liturgical.label": "Color litúrgico",
  "liturgical.white": "Blanco",
  "liturgical.green": "Verde",
  "liturgical.violet": "Morado",
  "liturgical.red": "Rojo",
  "liturgical.rose": "Rosa",
  "liturgical.black": "Negro",
  "liturgical.gold": "Dorado",
  "liturgical.unknown": "No indicado",
  "common.share": "Compartir",
  "item.machineTranslated": "Partes de esta página son una traducción automática.",
  "search.label": "Buscar en Via Fidei",
  "common.opensBrowser": "Se abre en el navegador.",
  "blocks.mentionHint": "Abre esta oración.",
  "item.onThisPage": "En esta página",
  "item.jumpHint": "Va a esta parte de la página.",
  "item.prayers": "Oraciones",
  "item.related": "Relacionado",
  "item.fullText": "Leer el texto oficial",
  "item.stepByStep": "Guía paso a paso",
  "item.shareHint": "Comparte el enlace de esta página en etviafidei.com.",
  "item.favoriteHint": "Guarda esta página en Favoritos en este dispositivo.",
  "item.favorited": "Añadido a Favoritos: {title}.",
  "item.unfavorited": "Quitado de Favoritos: {title}.",
  "prayer.machine": "Traducción automática",
  "prayer.instruction": "Indicación: {text}",
  "prayer.versicle": "Versículo: {text}",
  "prayer.response": "Respuesta: {text}",
  "novena.intention": "Intención",
  "novena.prayersOfDay": "Oraciones del día",
  "novena.authorizedText": "Texto autorizado del {day}",
  "novena.authorizedTextShort": "Texto autorizado",
  "guide.steps": "{count} pasos",
  "rosary.mysteries": "Los misterios",
  "rosary.mystery": "Misterio {n}: {name}",
  "rosary.fruit": "Fruto: {fruit}",
  "rosary.prayedOn": "{name}: se rezan el {days}.",
  "prayAlong.heading": "Rezar juntos",
  "readings.choose": "Elige: {label}",
  "readings.noText":
    "El texto verificado de las lecturas de este día aún no está disponible en la traducción de dominio público que se usa aquí. Abajo se muestran las citas.",
  "readings.douayCredit":
    "Texto bíblico: la traducción Douay-Rheims (Challoner), de dominio público. La numeración de versículos del Leccionario se adapta a la de la Douay-Rheims (Vulgata).",
  "readings.sourceLink": "Lecturas del día: {source}",
  "today.prayerOfTheDay": "Oración del día",
  "today.refresh": "Desliza para actualizar",
  "search.exact": "Coincidencias exactas",
  "search.more": "Más resultados",
  "list.showMore": "Mostrar más",
  "list.shownOf": "{shown} de {total}",
  "list.moreFailed": "No se pudo cargar la página siguiente. Inténtalo de nuevo.",
  "list.empty": "Todavía no hay nada publicado aquí.",
  "list.filterBy": "Filtrar: {title}",
  "list.filter": "Filtrar",
  "history.readDocument": "Leer el documento: {title}",
  "calendar.church": "Iglesia",
  "calendar.churchHint": "Elige la Iglesia cuyo calendario se muestra.",
  "calendar.churchNote":
    "Hoy y el Calendario siguen la Iglesia que elijas. Si el calendario propio de una Iglesia aún no está en Via Fidei, la aplicación lo dice en lugar de mostrar los días de otra Iglesia.",
  "calendar.notAvailable": "El calendario de esta Iglesia aún no está disponible en Via Fidei.",
  "calendar.chooseDate": "Elegir una fecha",
  "calendar.goToToday": "Ir a hoy",
  "calendar.alreadyToday": "Ya se muestra el día de hoy.",
  "calendar.previousMonth": "Mes anterior",
  "calendar.nextMonth": "Mes siguiente",
  "parish.mine": "Mi parroquia",
  "parish.unpin": "Quitar como mi parroquia",
  "parish.near": "Cerca de mí",
  "parish.locationDenied":
    "Via Fidei no puede ver tu ubicación, así que no puede mostrar parroquias cercanas. Aún puedes buscar por nombre o lugar abajo.",
  "parish.openSettings": "Abrir Ajustes",
  "parish.nearFound": "{count} parroquias cerca de ti.",
  "parish.nearNone": "No se encontraron parroquias cerca de ti.",
  "parish.widened": "No había ninguna cerca, así que la búsqueda se amplió a {km} km.",
  "parish.widenedAnywhere": "No había ninguna a menos de 800 km; estas son las más cercanas.",
  "parish.search": "Buscar una parroquia",
  "parish.address": "Dirección",
  "parish.directions": "Cómo llegar",
  "parish.directionsHint": "Abre Mapas.",
  "parish.miles": "{n} mi",
  "parish.km": "{n} km",
  "profile.reminders": "Recordatorios",
  "profile.downloads": "Descargas sin conexión",
  "profile.support": "Soporte",
  "profile.shareApp": "Compartir Via Fidei",
  "profile.shareAppDetail": "Un enlace para descargar Via Fidei",
  "profile.shareAppTitle": "Descarga Via Fidei",
  "profile.prayerLanguageAuto": "Como elija cada oración",
  "profile.prayerLanguageNote":
    "Las oraciones se abren en este idioma cuando Via Fidei lo tiene. El latín y el griego son los textos recibidos de la Iglesia.",
  "profile.speed": "Velocidad",
  "profile.rate": "{rate}×",
  "favorites.onThisPhone":
    "Guardados en este dispositivo. Inicia sesión y tus favoritos te acompañarán en tus otros dispositivos y en el sitio web.",
  "favorites.empty":
    "Nada todavía. Elige «Favorito» en cualquier oración, santo o guía para guardar aquí su página.",
  "church.roman": "Romana (latina)",
  "church.byzantine": "Bizantina",
  "church.maronite": "Maronita",
  "church.chaldean": "Caldea",
  "church.coptic": "Copta",
  "church.syro-malabar": "Siro-malabar",
  "church.syro-malankara": "Siro-malankar",
  "church.armenian": "Armenia",
  "church.ethiopic": "Etíope",
  "church.eritrean": "Eritrea",
  "church.melkite": "Greco-melquita",
  "church.ukrainian": "Greco-católica ucraniana",
  "church.ruthenian": "Rutena",
  "church.romanian": "Greco-católica rumana",
  "church.greek": "Griega",
  "church.italo-albanian": "Ítalo-albanesa",
  "church.hungarian": "Greco-católica húngara",
  "church.slovak": "Greco-católica eslovaca",
  "church.bulgarian": "Greco-católica búlgara",
  "church.croatian-serbian": "Greco-católica de Križevci (Croacia y Serbia)",
  "church.macedonian": "Greco-católica macedonia",
  "church.albanian": "Greco-católica albanesa",
  "church.belarusian": "Greco-católica bielorrusa",
  "church.russian": "Greco-católica rusa",
  "church.syriac": "Siria",
  "account.offline": "No tienes conexión. Conéctate a internet e inténtalo de nuevo.",
  "account.error.placeholderName": "Escribe tu nombre y apellido reales.",
  "account.signedOut": "Has cerrado sesión. Tus favoritos se quedan en este dispositivo.",
  "account.deleted":
    "Tu cuenta se eliminó. Tus favoritos, tu parroquia y tus recordatorios también se quitaron de este dispositivo.",
  "account.syncNote":
    "Con una cuenta, tus favoritos, ajustes y Mi parroquia te acompañan en tus otros teléfonos y en el sitio web.",
  "account.forgot.websiteNote":
    "El enlace del correo abre el sitio web de Via Fidei, donde eliges una nueva contraseña.",
  "account.age.invalid": "Elige el mes y el año en que naciste.",
  "account.agreementChanged":
    "El Acuerdo de Via Fidei acaba de cambiar. Léelo y acéptalo de nuevo.",
  "account.agreementNotNow": "Ahora no (cierra la sesión de la cuenta)",
  "account.agreementHeldSignedOut":
    "Has cerrado sesión. Acepta el Acuerdo de Via Fidei al iniciar sesión para usar tu cuenta.",
  "account.agreementHeld":
    "Los favoritos y ajustes de tu cuenta están en pausa hasta que aceptes el Acuerdo de Via Fidei vigente.",
  "account.continue": "Continuar",
  "account.keepAccount": "Conservar mi cuenta",
  "prayAlong.waitingNetwork": "Se perdió la conexión. La oración continúa en cuanto vuelva.",
  "prayAlong.offlineNotDownloaded":
    "No tienes conexión y el audio de esta oración no está descargado. Descárgalo en Perfil, Descargas, para orar sin conexión.",
  "profile.audioNoteLive": "La voz y la velocidad se usan cada vez que rezas con el audio.",
  "reminders.denied":
    "Las notificaciones de Via Fidei están desactivadas. Actívalas en Ajustes para recibir recordatorios.",
  "reminders.readings.detail":
    "Cada día a las {time}, con las lecturas del día de tu Iglesia. Mientras esté activado se descarga una semana cada vez.",
  "reminders.readings.saved": "Lecturas guardadas en este dispositivo para {count} días.",
  "reminders.readings.title": "Lecturas de hoy",
  "reminders.readings.body": "Abre las lecturas del día.",
  "reminders.saved": "Recordatorio guardado.",
  "reminders.savedPrayer":
    "Recordatorio guardado. La oración está en tus favoritos y se está descargando para usarla sin conexión.",
  "reminders.kind.general": "Un momento de oración",
  "reminders.kind.rosary": "El Rosario",
  "reminders.kind.chaplet": "La Coronilla de la Divina Misericordia",
  "reminders.kind.prayer": "Una oración concreta",
  "reminders.body.general": "Un momento para orar con Via Fidei.",
  "reminders.body.rosary": "Es hora de rezar el Rosario.",
  "reminders.body.chaplet": "Es hora de rezar la Coronilla de la Divina Misericordia.",
  "reminders.body.prayer": "Es hora de orar.",
  "reminders.body.hour": "Es hora de rezar esta Hora de la Liturgia de las Horas.",
  "reminders.choosePrayer": "Elige la oración",
  "reminders.howOften": "Con qué frecuencia",
  "reminders.daily": "Cada día",
  "reminders.weekly": "Cada semana",
  "reminders.biweekly": "Cada dos semanas",
  "reminders.onDay": "Día",
  "reminders.time": "Hora",
  "reminders.when.daily": "Cada día a las {time}",
  "reminders.when.weekly": "Cada {day} a las {time}",
  "reminders.when.biweekly": "Cada dos semanas, el {day} a las {time}",
  "hours.office-of-readings": "Oficio de lectura",
  "hours.morning": "Laudes",
  "hours.midmorning": "Tercia",
  "hours.midday": "Sexta",
  "hours.midafternoon": "Nona",
  "hours.evening": "Vísperas",
  "hours.night": "Completas",
  "hours.fullText": "El texto aprobado completo",
  "time.hour": "Hora",
  "time.minutes": "Minutos",
  "downloads.lede":
    "Páginas y su audio para orar guardados en este dispositivo, listos en modo avión.",
  "downloads.empty":
    "Aún no hay descargas. Elige «Descargar para usar sin conexión» en cualquier oración, guía o novena.",
  "downloads.total": "{count} descargados, {size} en total",
  "downloads.withAudio": "Con audio",
  "downloads.audioPending": "El audio aún se está preparando",
  "downloads.update": "Actualizar {title}",
  "downloads.remove": "Quitar {title}",
  "downloads.removed": "{title} se quitó de este dispositivo.",
  "downloads.updated": "{title} está al día.",
  "downloads.failed": "No se pudo descargar {title}. Comprueba tu conexión e inténtalo de nuevo.",
  "downloads.done": "Descargado para usarlo sin conexión: {title}.",
  "downloads.download": "Descargar para usar sin conexión",
  "downloads.downloadHint": "Guarda esta página y su audio en este dispositivo.",
  "downloads.saved": "Descargado",
  "downloads.savedHint": "Abre tus descargas.",
  "downloads.airplane":
    "Las páginas descargadas se abren y rezan contigo en modo avión. Via Fidei busca cambios más o menos una vez por semana.",
  "prayAlong.otherVoiceOffline":
    "Estás sin conexión, así que esta oración suena con la voz con la que se descargó. Se descargará de nuevo con la voz elegida cuando vuelvas a tener conexión.",
  "account.agreementUnreachable":
    "No se pudo cargar el Acuerdo de Via Fidei, así que todavía no se creó la cuenta. Revisa tu conexión e inténtalo de nuevo.",
  "reminders.exact.note":
    "Es posible que los recordatorios lleguen unos minutos tarde en este dispositivo. Para recibirlos a la hora exacta, permite «Alarmas y recordatorios» para Via Fidei.",
  "reminders.exact.allow": "Permitir horas exactas",
  "reminders.exact.on": "Los recordatorios llegarán a la hora exacta.",
  "account.age.notChosen": "Sin elegir",
  "sources.forLede":
    "Las fuentes en las que se basa esta página, con las páginas consultadas y la licencia de cada una.",
  "sources.none": "Todavía no constan fuentes para esta página.",
  "reminders.readings.unavailable":
    "Las lecturas del día todavía no están disponibles para esta Iglesia.",
  "favorites.synced":
    "Guardados en tu cuenta: tus favoritos te acompañan en tus otros dispositivos y en el sitio web.",
  "favorites.withdrawn": "Ya no está disponible.",
  "favorites.removeFromFavorites": "Quitar de favoritos",
  "favorites.removeShort": "Quitar",
  "favorites.removeNamed": "Quitar {title} de favoritos",
  "favorites.removed": "{title} se quitó de tus favoritos.",
  "a11y.collapsed": "contraído",
  "a11y.openHint": "Se abre aquí, en esta página.",
  "a11y.closeHint": "Lo vuelve a cerrar.",
  "account.checkThisBox": "Marca esta casilla para continuar.",
  "account.delete.onThisPhone":
    "En este dispositivo, Via Fidei también quita tus favoritos, tu parroquia, tus recordatorios y tu idioma de oración, voz y velocidad. Tu apariencia, tu idioma y tus descargas se quedan.",
  "account.error.networkHeld":
    "Desde esta red se han escrito demasiadas contraseñas incorrectas, así que el inicio de sesión desde ella está en pausa {duration}. Tu cuenta no está bloqueada. Para iniciar sesión ahora, restablece tu contraseña o vuelve a intentarlo desde otra red, como los datos móviles.",
  "account.networkHeld.minutes.one": "durante {count} minuto",
  "account.networkHeld.minutes.few": "durante {count} minutos",
  "account.networkHeld.minutes.many": "durante {count} minutos",
  "account.networkHeld.minutes.other": "durante {count} minutos",
  "account.networkHeld.minutes.unknown": "durante unos minutos",
  "parish.withdrawn.mine": "Tu parroquia, {name}, ya no aparece en el directorio.",
  "parish.withdrawn.page": "Esta parroquia ya no aparece en el directorio.",
  "parish.withdrawn.reason.closed": "Ha cerrado.",
  "parish.withdrawn.reason.not_in_communion": "No está en plena comunión con la Iglesia católica.",
  "parish.withdrawn.reason.not_catholic": "No es una iglesia católica.",
  "parish.withdrawn.reason.duplicate": "Aparecía dos veces.",
  "parish.withdrawn.choose": "Elegir otra parroquia",
  "parish.withdrawn.chooseHint": "Va a «Buscar una parroquia».",
  "parish.withdrawn.dismiss": "Descartar",
  "parish.withdrawn.dismissHint":
    "Oculta este aviso. «Mi parroquia» queda vacía hasta que elijas una parroquia.",
  "parish.withdrawn.dismissed": "Aviso descartado.",
  "parish.moved": "{old} ahora aparece como {new}.",
  "prayAlong.pauseShort": "Pausar",
  "prayAlong.resumeShort": "Reanudar",
  "prayAlong.stopShort": "Detener",
  "downloads.updateShort": "Actualizar",
  "downloads.removeShort": "Quitar",
};

export const es: AppDict = {
  ...base,
  ...s1es,
  ...s2es,
  ...s3es,
  ...v12aes,
  ...v12bes,
  ...v12ces,
  ...v12des,
  ...v12ees,
  ...v13aes,
  ...v13bes,
  ...v13ces,
  ...v13des,
  ...v131aes,
  ...v131bes,
  ...v14es,
  ...v14aes,
  ...v14bes,
  ...v14ces,
  ...v14des,
  ...v14ees,
  ...v14fes,
  ...v14ges,
  ...v14pathses,
  ...v14hes,
  ...v14netes,
  ...v14keepes,
  ...v14formses,
  ...v14voicees,
  ...v14wes,
  ...v15ses,
  ...v15savees,
  ...v15paes,
  ...v15dataes,
  ...v15inboxes,
  ...v15parishes,
  ...v15fixsaces,
  ...v15fixpaes,
  ...v15polishpaes,
  ...v15polishdataes,
  ...v15r4polishes,
  ...v15r4offlinees,
  ...v15r5belles,
  ...v15r7offlinees,
  ...v15r7enginees,
  ...v15r7polishes,
  ...v15r8quietes,
};
