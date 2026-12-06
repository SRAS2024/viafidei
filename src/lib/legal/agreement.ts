/**
 * The one Via Fidei Agreement (terms, privacy, giving): its version, the exact text in
 * each language it exists in, and that text's SHA-256 (docs/legal/implementation.md §2).
 *
 * The words never change without a new version: bump AGREEMENT_VERSION (an ISO date)
 * and AGREEMENT_EFFECTIVE_DATE together with any edit of the Markdown, then run
 * scripts/legal/build-agreement-text.mjs. Every site language has its own translation
 * (docs/legal/via-fidei-agreement.<locale>.md, same numbered parts and sections; a parity
 * test holds them to the English), each stored and hashed as its own text of the version.
 * English governs: each translation says so at its top, and the pages link to the English.
 * A language with no text of its own is shown the English text.
 */
import crypto from "node:crypto";

import { AGREEMENT_SOURCES } from "./agreement-text.generated";
import { parseAgreement, withSectionAliases, type AgreementDocument } from "./markdown";

export const AGREEMENT_VERSION = "2026-12-06";
/** The day this version takes effect (ISO). */
export const AGREEMENT_EFFECTIVE_DATE = "2026-12-06";
/**
 * True when this version changes rights, duties or data use, so everyone accepts it again
 * (docs/legal/implementation.md §6). False for a correction or clarification: an acceptance
 * of an earlier version still counts while every version since is non-material
 * (agreementStatusFor), and no one is asked again.
 */
export const AGREEMENT_MATERIAL = false;
/** What changed since the last version, in one line; null for the first. */
export const AGREEMENT_CHANGE_SUMMARY: string | null =
  "Sections 16 and 38 use the exact labels on the way to delete an account (in the apps: Profile, then Account management, then Delete account).";

/**
 * Every version published before this one, newest first, with whether it was material. When
 * the version moves, the one it replaces goes first here. With the stored rows, which carry
 * the same flag, this says how far back an acceptance still counts (versionsStillAccepted in
 * acceptance.ts); a version is material if either says so. 2026-12-01 never went out: the
 * first published text is 2026-12-04.
 */
export const AGREEMENT_EARLIER_VERSIONS: readonly { version: string; material: boolean }[] = [
  { version: "2026-12-04", material: true },
];

export const AGREEMENT_GOVERNING_LOCALE = "en";
export const AGREEMENT_PATH = "/agreement";

/** The locales that have their own text of this version. */
export const AGREEMENT_TEXT_LOCALES: readonly string[] = Object.keys(AGREEMENT_SOURCES);

const LATIN_MONTHS = [
  "Ianuarii",
  "Februarii",
  "Martii",
  "Aprilis",
  "Maii",
  "Iunii",
  "Iulii",
  "Augusti",
  "Septembris",
  "Octobris",
  "Novembris",
  "Decembris",
];

/** The Intl locale for each site language whose own tag Intl does not know as such. */
const DATE_LOCALES: Readonly<Record<string, string>> = { en: "en-US", tl: "fil", zh: "zh-CN" };

/**
 * "December 1, 2026", as the text prints its effective date, in the text's language
 * ("1 de diciembre de 2026", "2026년 12월 1일", "1 Decembris 2026").
 */
export function formatEffectiveDate(iso: string, locale = "en"): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (locale === "la") return `${d} ${LATIN_MONTHS[m! - 1]} ${y}`;
  return new Intl.DateTimeFormat(DATE_LOCALES[locale] ?? locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/**
 * The canonical form hashed and served: Unicode NFC, LF line endings, no trailing
 * spaces on any line, and exactly one newline at the end.
 */
export function normalizeAgreementText(text: string): string {
  return (
    text
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/, ""))
      .join("\n")
      .replace(/\n+$/, "") + "\n"
  );
}

export function sha256Hex(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export interface AgreementText {
  version: string;
  effectiveDate: string;
  locale: string;
  title: string;
  /** The exact Markdown served and hashed. */
  body: string;
  sha256: string;
}

function fill(source: string, locale: string): string {
  return source
    .replaceAll("{{VERSION}}", AGREEMENT_VERSION)
    .replaceAll("{{EFFECTIVE_DATE}}", formatEffectiveDate(AGREEMENT_EFFECTIVE_DATE, locale));
}

const textCache = new Map<string, AgreementText>();

/** The text of the current version in `locale`, or null when that locale has none of its own. */
export function agreementTextFor(locale: string): AgreementText | null {
  const cached = textCache.get(locale);
  if (cached) return cached;
  const source = AGREEMENT_SOURCES[locale];
  if (source === undefined) return null;
  const body = normalizeAgreementText(fill(source, locale));
  const title = /^# (.+)$/m.exec(body)?.[1]?.trim() ?? "Via Fidei Agreement";
  const text: AgreementText = {
    version: AGREEMENT_VERSION,
    effectiveDate: AGREEMENT_EFFECTIVE_DATE,
    locale,
    title,
    body,
    sha256: sha256Hex(body),
  };
  textCache.set(locale, text);
  return text;
}

/**
 * The language a page shows the current text in: the reader's own when it has a text of
 * its own, English when it has none or when the reader asks for the English (`?text=en`).
 */
export function shownAgreementLocale(locale: string, askedText?: string | string[]): string {
  if (askedText === AGREEMENT_GOVERNING_LOCALE) return AGREEMENT_GOVERNING_LOCALE;
  return agreementTextFor(locale) ? locale : AGREEMENT_GOVERNING_LOCALE;
}

/** The governing English text of the current version. */
export function englishAgreement(): AgreementText {
  return agreementTextFor(AGREEMENT_GOVERNING_LOCALE)!;
}

export interface CurrentAgreement {
  version: string;
  effectiveDate: string;
  /** SHA-256 of the governing English text: what an acceptance must name. */
  sha256: string;
  /** The language whose text is shown (English when the asked one has no reviewed text). */
  locale: string;
  requestedLocale: string;
  translated: boolean;
  /** SHA-256 of the text shown. */
  shownSha256: string;
  title: string;
  body: string;
  material: boolean;
  changeSummary: string | null;
}

/** The current version as a reader of `requestedLocale` is shown it. */
export function currentAgreement(requestedLocale: string): CurrentAgreement {
  const english = englishAgreement();
  const shown = agreementTextFor(requestedLocale) ?? english;
  return {
    version: AGREEMENT_VERSION,
    effectiveDate: AGREEMENT_EFFECTIVE_DATE,
    sha256: english.sha256,
    locale: shown.locale,
    requestedLocale,
    translated: shown.locale !== AGREEMENT_GOVERNING_LOCALE,
    shownSha256: shown.sha256,
    title: shown.title,
    body: shown.body,
    material: AGREEMENT_MATERIAL,
    changeSummary: AGREEMENT_CHANGE_SUMMARY,
  };
}

const docCache = new Map<string, AgreementDocument>();

/**
 * The current text in `locale` (or English) parsed into parts and sections for display,
 * each numbered section also anchored by its English heading's slug (withSectionAliases).
 */
export function agreementDocument(locale: string): AgreementDocument {
  const text = agreementTextFor(locale) ?? englishAgreement();
  const cached = docCache.get(text.sha256);
  if (cached) return cached;
  const parsed = parseAgreement(text.body);
  const english =
    text.locale === AGREEMENT_GOVERNING_LOCALE
      ? parsed
      : agreementDocument(AGREEMENT_GOVERNING_LOCALE);
  const doc = withSectionAliases(parsed, english);
  docCache.set(text.sha256, doc);
  return doc;
}

/** True when `version` and `sha256` name the current version's governing text. */
export function isCurrentAgreement(version: unknown, sha256: unknown): boolean {
  return version === AGREEMENT_VERSION && sha256 === englishAgreement().sha256;
}
