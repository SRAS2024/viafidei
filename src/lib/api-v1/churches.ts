/**
 * The Churches the API accepts (docs/api-v1.md §4.13), so the apps read the list
 * instead of carrying their own copy.
 *
 * The ids and their order are `CHURCHES` (today.ts), the values `church=` takes on
 * `/today` and `/readings`. `available` is what `resolveCalendar` answers for that
 * Church with no country, so it follows the calendar itself: true only for the Roman
 * calendars today, and it turns true for another Church the day its calendar ships.
 *
 * Names: the dictionary's `church.<id>` in the reader's language where the
 * dictionaries have it (the calendars lane adds all 25 in 12 languages), else the
 * English name below; `nameLang` says which.
 */
import type { Locale } from "@/lib/i18n/locales";
import { getDictionary } from "@/lib/i18n/translator";

import { CHURCHES, resolveCalendar, type Church } from "./today";

/** English names, as the website's Church menu shows them. */
const ENGLISH_NAMES: Record<Church, string> = {
  roman: "Roman (Latin)",
  byzantine: "Byzantine",
  maronite: "Maronite",
  chaldean: "Chaldean",
  coptic: "Coptic",
  "syro-malabar": "Syro-Malabar",
  "syro-malankara": "Syro-Malankara",
  armenian: "Armenian",
  ethiopic: "Ethiopian",
  eritrean: "Eritrean",
  melkite: "Melkite Greek",
  ukrainian: "Ukrainian Greek",
  ruthenian: "Ruthenian",
  romanian: "Romanian Greek",
  greek: "Greek",
  "italo-albanian": "Italo-Albanian",
  hungarian: "Hungarian Greek",
  slovak: "Slovak Greek",
  bulgarian: "Bulgarian Greek",
  "croatian-serbian": "Croatian and Serbian Greek (Križevci)",
  macedonian: "Macedonian Greek",
  albanian: "Albanian Greek",
  belarusian: "Belarusian Greek",
  russian: "Russian Greek",
  syriac: "Syriac",
};

export interface ApiChurch {
  id: Church;
  name: string;
  nameLang: string;
  /** True when `/today` and `/readings` compute this Church's calendar. */
  available: boolean;
  /** "byzantine" is the rite family, kept as a choice; the others are Churches sui iuris. */
  family: boolean;
}

export interface ApiChurchList {
  default: Church;
  churches: ApiChurch[];
}

export function listChurches(locale: Locale): ApiChurchList {
  const dict = getDictionary(locale);
  const english = getDictionary("en");
  return {
    default: "roman",
    churches: CHURCHES.map((id) => {
      const key = `church.${id}`;
      const own = locale === "en" ? undefined : dict[key];
      const name = own ?? english[key] ?? ENGLISH_NAMES[id];
      const { available } = resolveCalendar({ church: id, country: null, diocese: null }, locale);
      return {
        id,
        name,
        nameLang: own ? locale : "en",
        available,
        family: id === "byzantine",
      };
    }),
  };
}
