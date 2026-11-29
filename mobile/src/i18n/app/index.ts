import type { Locale } from "../locales";
import type { AppDict } from "./en";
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

export type { AppKey, AppDict } from "./en";

/** Every locale must define every key: a missing one is a type error. */
export const APP_DICTIONARIES: Record<Locale, AppDict> = {
  en,
  es,
  fr,
  it,
  de,
  pt,
  pl,
  la,
  tl,
  vi,
  ko,
  zh,
};
