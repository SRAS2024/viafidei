/**
 * The one Via Fidei Agreement (terms, privacy, giving): its version, the exact text in
 * each language it exists in, and that text's SHA-256 (docs/legal/implementation.md §2).
 *
 * The words never change without a new version: bump AGREEMENT_VERSION (an ISO date)
 * and AGREEMENT_EFFECTIVE_DATE together with any edit of the Markdown, then run
 * scripts/legal/build-agreement-text.mjs. English governs; a language without a reviewed
 * translation is shown the English text, with the screen's own words in its language.
 */
import crypto from "node:crypto";

import { AGREEMENT_SOURCES } from "./agreement-text.generated";
import { parseAgreement, type AgreementDocument } from "./markdown";

export const AGREEMENT_VERSION = "2026-12-01";
/** The day this version takes effect (ISO). */
export const AGREEMENT_EFFECTIVE_DATE = "2026-12-01";
/** True when this version changes rights, duties or data use (re-acceptance; §6). */
export const AGREEMENT_MATERIAL = true;
/** What changed since the last version, shown before re-acceptance; null for the first. */
export const AGREEMENT_CHANGE_SUMMARY: string | null = null;

export const AGREEMENT_GOVERNING_LOCALE = "en";
export const AGREEMENT_PATH = "/agreement";

/** The locales that have their own text of this version (English only until reviewed translations land). */
export const AGREEMENT_TEXT_LOCALES: readonly string[] = Object.keys(AGREEMENT_SOURCES);

/** "December 1, 2026", as the text prints its effective date. */
export function formatEffectiveDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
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

function fill(source: string): string {
  return source
    .replaceAll("{{VERSION}}", AGREEMENT_VERSION)
    .replaceAll("{{EFFECTIVE_DATE}}", formatEffectiveDate(AGREEMENT_EFFECTIVE_DATE));
}

const textCache = new Map<string, AgreementText>();

/** The text of the current version in `locale`, or null when that locale has none of its own. */
export function agreementTextFor(locale: string): AgreementText | null {
  const cached = textCache.get(locale);
  if (cached) return cached;
  const source = AGREEMENT_SOURCES[locale];
  if (source === undefined) return null;
  const body = normalizeAgreementText(fill(source));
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

/** The current text in `locale` (or English) parsed into parts and sections for display. */
export function agreementDocument(locale: string): AgreementDocument {
  const text = agreementTextFor(locale) ?? englishAgreement();
  const cached = docCache.get(text.sha256);
  if (cached) return cached;
  const doc = parseAgreement(text.body);
  docCache.set(text.sha256, doc);
  return doc;
}

/** True when `version` and `sha256` name the current version's governing text. */
export function isCurrentAgreement(version: unknown, sha256: unknown): boolean {
  return version === AGREEMENT_VERSION && sha256 === englishAgreement().sha256;
}
