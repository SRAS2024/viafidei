import type { AppKey } from "./app";
import type { Locale } from "./locales";

/**
 * The names an Android phone gives its settings and its map, where the iPhone has others: a
 * button and its hint name what they open ("Paramètres" for "Réglages", Google Maps for Plans).
 * On Android these win over the language's own words (translate, ./index.ts). A language that is
 * not here has one name for both phones ("Maps", "Mapy", "지도").
 *
 * Tested (__tests__/words-14.test.ts).
 */
export const ANDROID_WORDS: Partial<Record<Locale, Partial<Record<AppKey, string>>>> = {
  es: {
    "parish.directionsHint": "Abre Google Maps.",
    "parishes.mapsSearch": "Buscar en Google Maps",
    "parishes.mapsSearchFor": "Buscar en Google Maps: {name}",
    "parishes.mapsSearchHint": "Busca este lugar en Google Maps.",
  },
  fr: {
    "onboarding.changeLater":
      "Vous pourrez modifier ce choix plus tard dans les paramètres de votre appareil.",
    "reminders.denied":
      "Les notifications de Via Fidei sont désactivées. Activez-les dans les paramètres de votre appareil pour recevoir les rappels.",
    "parish.openSettings": "Ouvrir les paramètres",
    "parish.directionsHint": "Ouvre Google Maps.",
    "parishes.mapsSearch": "Rechercher dans Google Maps",
    "parishes.mapsSearchFor": "Rechercher dans Google Maps : {name}",
    "parishes.mapsSearchHint": "Recherche ce lieu dans Google Maps.",
  },
  it: {
    "parish.directionsHint": "Apre Google Maps.",
    "parishes.mapsSearch": "Cerca in Google Maps",
    "parishes.mapsSearchFor": "Cerca in Google Maps: {name}",
    "parishes.mapsSearchHint": "Cerca questo luogo in Google Maps.",
  },
  de: {
    "parish.directionsHint": "Öffnet Google Maps.",
    "parishes.mapsSearch": "In Google Maps suchen",
    "parishes.mapsSearchFor": "In Google Maps suchen: {name}",
    "parishes.mapsSearchHint": "Sucht diesen Ort in Google Maps.",
  },
  pt: {
    "onboarding.changeLater": "Você pode mudar isso depois nas configurações do dispositivo.",
    "reminders.denied":
      "As notificações do Via Fidei estão desativadas. Ative-as nas configurações do dispositivo para receber lembretes.",
    "parish.openSettings": "Abrir configurações",
    "parish.directionsHint": "Abre o Google Maps.",
    "parishes.mapsSearch": "Buscar no Google Maps",
    "parishes.mapsSearchFor": "Buscar no Google Maps: {name}",
    "parishes.mapsSearchHint": "Busca este lugar no Google Maps.",
  },
};
