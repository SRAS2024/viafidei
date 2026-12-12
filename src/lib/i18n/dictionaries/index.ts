import type { Locale } from "../locales";
import { typesetAll } from "../typography";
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
import { ACCOUNT_STRINGS } from "./account";
import { SUPPORT_DICTIONARIES } from "./support";
import { GIVE_DICTIONARIES } from "./give";
import { SOURCES_DICTIONARIES } from "./sources";
import { AGREEMENT_DICTIONARIES } from "./agreement";
import { SIGNUP_AGE_STRINGS } from "./signup-age";
import { VERIFY_EMAIL_STRINGS } from "./verify-email";
import { TERMS_DICTIONARIES } from "./terms";
import { GOAL_STRINGS } from "./goals";
import { JOURNAL_STRINGS } from "./journal";
import { PAGE_STRINGS } from "./pages";
import { FILTER_STRINGS } from "./filters";
import { READINGS_STRINGS } from "./readings";
import { PARISH_STRINGS } from "./parishes";
import { SACRAMENT_STRINGS } from "./sacraments";

export type { Dict };

/**
 * Each locale with the strings kept in their own files merged over it: the account
 * words (./account), the Support, download and footer-link words (./support), the
 * Give page's words (./give), the Sources pages' words (./sources), the Agreement's
 * (./agreement), the sign-up form's age question (./signup-age), verifying the email
 * address (./verify-email), the Terms & Conditions and Privacy Policy pages, with the one
 * control that agrees to them (./terms), goals and milestones (./goals), the journal's and
 * the favorites' later words (./journal), the public pages' own words (./pages), the names
 * of the list pages' filters (./filters), the words around the Mass readings
 * (./readings), the button of a church's card (./parishes), and the three groups of
 * sacraments (./sacraments).
 * Whichever file a word comes from, it is set in its language's own punctuation
 * (../typography).
 */
const withExtras = (locale: Locale, dict: Dict): Dict =>
  typesetAll(locale, {
    ...dict,
    ...ACCOUNT_STRINGS[locale],
    ...SUPPORT_DICTIONARIES[locale],
    ...GIVE_DICTIONARIES[locale],
    ...SOURCES_DICTIONARIES[locale],
    ...AGREEMENT_DICTIONARIES[locale],
    ...SIGNUP_AGE_STRINGS[locale],
    ...VERIFY_EMAIL_STRINGS[locale],
    ...TERMS_DICTIONARIES[locale],
    ...GOAL_STRINGS[locale],
    ...JOURNAL_STRINGS[locale],
    ...PAGE_STRINGS[locale],
    ...FILTER_STRINGS[locale],
    ...READINGS_STRINGS[locale],
    ...PARISH_STRINGS[locale],
    ...SACRAMENT_STRINGS[locale],
  });

export const DICTIONARIES: Record<Locale, Dict> = {
  en: withExtras("en", en),
  es: withExtras("es", es),
  fr: withExtras("fr", fr),
  it: withExtras("it", it),
  de: withExtras("de", de),
  pt: withExtras("pt", pt),
  pl: withExtras("pl", pl),
  la: withExtras("la", la),
  tl: withExtras("tl", tl),
  vi: withExtras("vi", vi),
  ko: withExtras("ko", ko),
  zh: withExtras("zh", zh),
};
