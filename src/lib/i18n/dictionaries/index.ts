import type { Locale } from "../locales";
import type { Dict } from "./types";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { de } from "./de";
import { pt } from "./pt";
import { pl } from "./pl";
import { la } from "./la";
import { tl } from "./tl";
import { vi } from "./vi";
import { ko } from "./ko";
import { zh } from "./zh";
import { SUPPORT_DICTIONARIES } from "./support";

export type { Dict };

// Each language's dictionary, with the Support, download and footer-link words
// (./support) laid over it.
export const DICTIONARIES: Record<Locale, Dict> = {
  en: { ...en, ...SUPPORT_DICTIONARIES.en },
  es: { ...es, ...SUPPORT_DICTIONARIES.es },
  fr: { ...fr, ...SUPPORT_DICTIONARIES.fr },
  it: { ...it, ...SUPPORT_DICTIONARIES.it },
  de: { ...de, ...SUPPORT_DICTIONARIES.de },
  pt: { ...pt, ...SUPPORT_DICTIONARIES.pt },
  pl: { ...pl, ...SUPPORT_DICTIONARIES.pl },
  la: { ...la, ...SUPPORT_DICTIONARIES.la },
  tl: { ...tl, ...SUPPORT_DICTIONARIES.tl },
  vi: { ...vi, ...SUPPORT_DICTIONARIES.vi },
  ko: { ...ko, ...SUPPORT_DICTIONARIES.ko },
  zh: { ...zh, ...SUPPORT_DICTIONARIES.zh },
};
