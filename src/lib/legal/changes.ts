/**
 * What changed in the Terms & Conditions since the version a member agreed to, in their own
 * language: for the acceptance page, when a material version asks them again, and for the
 * notice on Profile, when a later version was published without asking (Agreement section
 * 23: members are notified of every update, with a short summary of what changed).
 *
 * The current version's summary is the code's (currentAgreement); the ones between are the
 * stored rows', one per version and language.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../db/client";
import type { Locale } from "../i18n/locales";
import { createTranslator } from "../i18n/translator";
import { logger } from "../observability";
import type { AgreementStatus } from "./acceptance";
import {
  AGREEMENT_GOVERNING_LOCALE,
  currentAgreement,
  formatEffectiveDate,
  sha256Hex,
} from "./agreement";

type Db = PrismaClient | Prisma.TransactionClient;

export interface TermsChange {
  version: string;
  /** The day it took effect, written in the reader's language. */
  date: string;
  /** The one-line summary; null for a version that has none. */
  summary: string | null;
  /** The summary's language: the reader's, or English where a version has no other. */
  lang: string;
}

/**
 * 2026-12-06 was stored with its summary in English in every language's row (the versions
 * after it carry each language's own), so its translations are in the dictionary.
 */
const TRANSLATED_SUMMARIES: ReadonlyMap<string, string> = new Map([
  ["2026-12-06", "terms.changed.2026-12-06"],
]);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function change(
  version: string,
  effectiveDate: string,
  locale: Locale,
  own: string | null,
  english: string | null,
): TermsChange {
  const date = formatEffectiveDate(effectiveDate, locale);
  if (locale !== AGREEMENT_GOVERNING_LOCALE && (own === null || own === english)) {
    const key = TRANSLATED_SUMMARIES.get(version);
    if (key && english)
      return { version, date, summary: createTranslator(locale)(key), lang: locale };
    return { version, date, summary: english, lang: AGREEMENT_GOVERNING_LOCALE };
  }
  return { version, date, summary: own ?? english, lang: locale };
}

/** The current version as a change to tell. */
function currentChange(locale: Locale): TermsChange {
  const current = currentAgreement(locale);
  return change(
    current.version,
    current.effectiveDate,
    locale,
    current.changeSummary,
    currentAgreement(AGREEMENT_GOVERNING_LOCALE).changeSummary,
  );
}

/**
 * Every version after `after` up to the current one, newest first. When the stored versions
 * cannot be read, the current one alone: it needs no database.
 */
export async function termsChangesSince(
  after: string,
  locale: Locale,
  db: Db = prisma,
): Promise<TermsChange[]> {
  const current = currentChange(locale);
  if (after >= current.version) return [];
  const between = new Map<string, { effective: string; own: string | null; en: string | null }>();
  try {
    const rows = await db.agreementVersion.findMany({
      where: {
        version: { gt: after, lt: current.version },
        locale: { in: [...new Set([AGREEMENT_GOVERNING_LOCALE, locale])] },
      },
      select: { version: true, locale: true, effectiveAt: true, changeSummary: true },
    });
    for (const row of rows) {
      if (!ISO_DAY.test(row.version) || row.version <= after || row.version >= current.version) {
        continue;
      }
      const entry = between.get(row.version) ?? {
        effective: row.effectiveAt.toISOString().slice(0, 10),
        own: null,
        en: null,
      };
      if (row.locale === AGREEMENT_GOVERNING_LOCALE) entry.en = row.changeSummary;
      if (row.locale === locale) entry.own = row.changeSummary;
      between.set(row.version, entry);
    }
  } catch (error) {
    logger.error("legal.agreement.changes_unavailable", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
  const earlier = [...between.keys()].sort().reverse();
  return [
    current,
    ...earlier.map((version) => {
      const { effective, own, en } = between.get(version)!;
      return change(version, effective, locale, own, en);
    }),
  ];
}

/**
 * What the acceptance page says changed, for a member who must agree again. `updated` is
 * false for someone who has never agreed to any version and meets a first text: there is
 * nothing to compare it with, so the page only asks.
 */
export async function changesToAccept(
  userId: string,
  locale: Locale,
  db: Db = prisma,
): Promise<{ updated: boolean; changes: TermsChange[] }> {
  let last: string | null = null;
  try {
    const newest = await db.agreementAcceptance.findFirst({
      where: { userId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    last = newest?.version ?? null;
  } catch (error) {
    logger.error("legal.agreement.changes_unavailable", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
  const changes = last
    ? await termsChangesSince(last, locale, db)
    : currentAgreement(locale).material
      ? [currentChange(locale)]
      : [];
  const said = changes.filter((one) => one.summary !== null);
  return { updated: last !== null || said.length > 0, changes: said };
}

/**
 * The versions published since the one a member agreed to, when none of them asks the member
 * to agree again: what the notice on Profile tells them, newest first. Empty for a member
 * who agreed to the current version, one who must still agree (the acceptance page tells
 * them) and one whose standing cannot be read.
 */
export async function changesToTell(
  status: AgreementStatus | null | undefined,
  locale: Locale,
  db: Db = prisma,
): Promise<TermsChange[]> {
  if (!status || status.required || !status.accepted) return [];
  return termsChangesSince(status.accepted.version, locale, db);
}

/**
 * The name under which a browser keeps that a member closed the notice: a digest of the
 * account's id, so a shared browser keeps each member's own without naming anyone.
 */
export function termsNoticeAccount(userId: string): string {
  return sha256Hex(`terms-notice:${userId}`).slice(0, 16);
}
