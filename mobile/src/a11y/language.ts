/**
 * The voice the app is read in, on iPhone and iPad. VoiceOver reads an app with the phone's own
 * voice unless it is told the language of the words, and this app has a language of its own: in
 * Spanish on an English phone, every row and button was Spanish read by an English voice.
 *
 * So it is told, once for the whole app (`tellLanguage`: iOS asks the app for the language of
 * whatever names none, its own questions and the wheel among them), and words in another language
 * than the app's name theirs (`voiceFor`). Nothing is told of an app in the phone's language: its
 * voice is the one the reader has chosen for VoiceOver.
 *
 * Android has no such thing: an app cannot tell TalkBack its language.
 */
import { Platform } from "react-native";

import type { Translate } from "@/i18n";
import { matchLocale, SPEECH_LANGUAGE, type Locale } from "@/i18n/locales";
import { ScreenReader, type ScreenReaderModule } from "../../modules/screen-reader";

const native = (): ScreenReaderModule | null => (Platform.OS === "ios" ? ScreenReader : null);

let phone: string | null | undefined;
let told: string | null = null;

/** The phone's first language ("en-US"), asked once: iOS starts an app anew when it changes. */
export function phoneLanguage(): string | null {
  if (phone === undefined) phone = native()?.phoneLanguage() ?? null;
  return phone;
}

/** "pt-BR" and "pt-PT", "fil-PH" and "tl": one language, whatever the country. */
const sameLanguage = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((tag) => matchLocale(tag) ?? tag.toLowerCase().split(/[-_]/)[0]);
  return x === y;
};

/**
 * The voice of one of the app's languages. iOS has no Latin one: an Italian voice says Latin as
 * the Church does.
 */
const voiceOf = (locale: Locale): string => SPEECH_LANGUAGE[locale === "la" ? "it" : locale];

/**
 * Pure and tested: the language the whole app is said to be in; null where nothing is to be told:
 * the phone speaks it already, iOS has no voice for it (Filipino), or the phone's is not known.
 */
export function appVoice(locale: Locale, of: string | null = phoneLanguage()): string | null {
  const voice = voiceOf(locale);
  return !of || locale === "tl" || sameLanguage(of, voice) ? null : voice;
}

/**
 * Pure and tested: the `accessibilityLanguage` of words in `lang` in an app in `locale`. None for
 * the app's own language, and for the phone's its own tag, so that its reader's voice reads them.
 */
export function voiceFor(
  lang: string | null | undefined,
  locale: Locale,
  of: string | null = phoneLanguage(),
): string | undefined {
  const own = matchLocale(lang);
  if (!lang || own === locale) return undefined;
  const voice = own ? voiceOf(own) : lang;
  return of && sameLanguage(of, voice) ? of : voice;
}

/** Words and the language they are in (none: the app's own), as content.ts hands them. */
export type Worded = { text?: string | null; lang?: string | null };

/**
 * Pure and tested: the language of a stop made of words in two (a card's English title over the
 * app's own lines). A stop has one voice, so it is that of most of its words.
 */
export function mainLanguage(parts: readonly Worded[]): string | undefined {
  const sizes = new Map<string, number>();
  for (const { text, lang } of parts) {
    sizes.set(lang ?? "", (sizes.get(lang ?? "") ?? 0) + (text?.length ?? 0));
  }
  let main = "";
  let most = 0;
  for (const [lang, size] of sizes) {
    if (size > most) [main, most] = [lang, size];
  }
  return main || undefined;
}

/**
 * What React Native says of the links inside a text, in English whatever the phone's language:
 * each sentence under its English one, its numbers as C writes them.
 */
export function linkWords(t: Translate): Record<string, string> {
  return {
    "Link %ld of %ld.": t("a11y.link.index", { n: "%1$ld", count: "%2$ld" }),
    "One link found, swipe to move to the link.": t("a11y.link.one"),
    "%ld links found, swipe to move to the first link.": t("a11y.link.many", { count: "%1$ld" }),
  };
}

/** Tells the phone the language of the app (app/_layout.tsx, whenever it changes). */
export function tellLanguage(t: Translate): void {
  const to = native();
  if (!to) return;
  told = appVoice(t.locale);
  to.setLanguage(told);
  to.setWords(linkWords(t));
}

/** Says `text` in the language the app was told to be in, if it was; false: not said. */
export function sayInLanguage(text: string): boolean {
  const to = native();
  if (!to || !told) return false;
  to.announce(text, told);
  return true;
}

/** Tests only: the phone is asked for its language again, and has been told nothing. */
export function forgetTheLanguage(): void {
  phone = undefined;
  told = null;
}
