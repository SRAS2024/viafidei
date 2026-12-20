import type { AppKey, MessageKey, Translate } from "@/i18n";
import { LOCALE_LABELS, type Locale } from "@/i18n/locales";
import { offlineNow } from "@/offline/network";
import type { LanguageNote, LanguageNoteKind, PlayerError, Snapshot } from "./engine";

const ERROR_KEY: Record<PlayerError, MessageKey> = {
  missing: "site:prayAlong.status.missing",
  unavailable: "site:prayAlong.status.unavailable",
  offline: "prayAlong.offlineNotDownloaded",
  // Offline, downloaded while its audio was being made: it comes by itself (1.5 round 7).
  audioLater: "prayAlong.offlineAudioLater",
  // Online, and no answer in two minutes: never the offline words (1.5 polish).
  noAnswer: "prayAlong.noAnswer",
  busy: "site:auth.error.rateLimited",
  failed: "site:prayAlong.status.error",
};

/**
 * Pure and tested: how a pray-along stands, in words ("" while nothing has been prayed). A line's
 * audio that did not come ("waiting") was lost with the connection only while the phone is offline
 * (`offline`, src/offline/network.ts); online no answer came for it (round 4, round 2).
 */
export function prayAlongWords(
  t: Translate,
  snap: Pick<Snapshot, "state" | "error"> & Partial<Pick<Snapshot, "busy">>,
  offline = offlineNow(),
): string {
  switch (snap.state) {
    case "preparing":
      return t(snap.busy ? "prayAlong.busy" : "site:prayAlong.status.loading");
    case "playing":
      return t("site:prayAlong.status.playing");
    case "paused":
      return t("site:prayAlong.status.paused");
    case "waiting":
      return t(offline ? "prayAlong.waitingNetwork" : "prayAlong.waitingNoAnswer");
    case "finished":
      return t("site:prayAlong.status.finished");
    case "stopped":
      return t("site:prayAlong.status.stopped");
    case "error":
      return snap.error ? t(ERROR_KEY[snap.error]) : "";
    default:
      return "";
  }
}

const NOTE_KEY: Record<LanguageNoteKind, AppKey> = {
  wait: "prayAlong.languageWait",
  now: "prayAlong.languageNow",
  none: "prayAlong.languageNone",
  offline: "prayAlong.languageOffline",
  noAnswer: "prayAlong.languageNoAnswer",
};

/**
 * The languages whose names are written small inside a sentence ("reza en latín", "w języku:
 * łacina", "bằng tiếng Latinh"): the website's names are its chips' labels, written large.
 */
const SMALL_IN_A_SENTENCE: ReadonlySet<Locale> = new Set<Locale>([
  "es",
  "fr",
  "it",
  "pt",
  "pl",
  "vi",
]);

/**
 * Pure and tested: a prayer language's name in the reader's language, as the chips name it (the
 * website's prayerLanguage names), else as the language names itself; `code` null is the reader's
 * own language.
 */
export function prayerLanguageName(t: Translate, code: string | null): string {
  const c = code ?? t.locale;
  const key = `site:prayerLanguage.${c}` as const;
  const name = t(key);
  if (name !== key.slice(5)) return name;
  return (LOCALE_LABELS as Record<string, string | undefined>)[c] ?? c;
}

/** Pure: the name as it stands inside a sentence of the reader's language. */
function nameInSentence(t: Translate, code: string | null): string {
  const name = prayerLanguageName(t, code);
  return SMALL_IN_A_SENTENCE.has(t.locale)
    ? name.charAt(0).toLocaleLowerCase(t.locale) + name.slice(1)
    : name;
}

/** Pure and tested: what the reader is told of the prayer's language (LanguageNote), in words. */
export function languageNoteWords(
  t: Translate,
  note: Pick<LanguageNote, "kind" | "language" | "current">,
): string {
  return t(NOTE_KEY[note.kind], {
    language: nameInSentence(t, note.language),
    current: nameInSentence(t, note.current),
  });
}
