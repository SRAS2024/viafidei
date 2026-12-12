/**
 * What changed in the Terms & Conditions since the version a member agreed to, in their own
 * language: for the acceptance page, when a material version asks them again, and for the
 * notice on Profile, when a later version was published without asking (Agreement section
 * 23: members are notified of every update, with a short summary of what changed). The apps
 * ask and tell in the same two ways, so the API gives them every version with its summary.
 *
 * The current version's summary is the code's (currentAgreement); the ones before it are
 * the stored rows', one per version and language.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../db/client";
import type { Locale } from "../i18n/locales";
import { createTranslator } from "../i18n/translator";
import { logger } from "../observability";
import { lastAcceptance, type AgreementStatus } from "./acceptance";
import {
  AGREEMENT_EARLIER_VERSIONS,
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

/** A version that went out: its day, whether it asked everyone again, and what it changed. */
interface PublishedVersion {
  version: string;
  /** The day it took effect (ISO). */
  effectiveDate: string;
  material: boolean;
  summary: string | null;
  /** The summary's language. */
  lang: string;
}

/** A version's summary in the reader's language, or in English where it has no other. */
function summaryIn(
  locale: Locale,
  version: string,
  own: string | null,
  english: string | null,
): Pick<PublishedVersion, "summary" | "lang"> {
  if (locale !== AGREEMENT_GOVERNING_LOCALE && (own === null || own === english)) {
    const key = TRANSLATED_SUMMARIES.get(version);
    if (key && english) return { summary: createTranslator(locale)(key), lang: locale };
    return { summary: english, lang: AGREEMENT_GOVERNING_LOCALE };
  }
  return { summary: own ?? english, lang: locale };
}

/** The current version: the code's, which needs no database. */
function currentVersion(locale: Locale): PublishedVersion {
  const { version, effectiveDate, material, changeSummary } = currentAgreement(locale);
  const english = currentAgreement(AGREEMENT_GOVERNING_LOCALE).changeSummary;
  return {
    version,
    effectiveDate,
    material,
    ...summaryIn(locale, version, changeSummary, english),
  };
}

/**
 * The versions after `after` (all of them for null) up to the current one, newest first.
 * When the stored versions cannot be read, the current one alone, and `complete` is false.
 */
async function versionsAfter(
  after: string | null,
  locale: Locale,
  db: Db,
): Promise<{ versions: PublishedVersion[]; complete: boolean }> {
  const current = currentVersion(locale);
  if (after !== null && after >= current.version) return { versions: [], complete: true };
  const stored = new Map<
    string,
    { effectiveDate: string; material: boolean; own: string | null; en: string | null }
  >();
  let complete = true;
  try {
    const rows = await db.agreementVersion.findMany({
      where: {
        version: { ...(after === null ? {} : { gt: after }), lt: current.version },
        locale: { in: [...new Set([AGREEMENT_GOVERNING_LOCALE, locale])] },
      },
      select: {
        version: true,
        locale: true,
        effectiveAt: true,
        material: true,
        changeSummary: true,
      },
    });
    for (const row of rows) {
      const { version } = row;
      if (!ISO_DAY.test(version) || version >= current.version) continue;
      if (after !== null && version <= after) continue;
      const entry = stored.get(version) ?? {
        effectiveDate: row.effectiveAt.toISOString().slice(0, 10),
        // Material if the code's list or the stored row says so, as for who must agree again.
        material: AGREEMENT_EARLIER_VERSIONS.some((v) => v.version === version && v.material),
        own: null,
        en: null,
      };
      entry.material ||= row.material;
      if (row.locale === AGREEMENT_GOVERNING_LOCALE) entry.en = row.changeSummary;
      if (row.locale === locale) entry.own = row.changeSummary;
      stored.set(version, entry);
    }
  } catch (error) {
    complete = false;
    logger.error("legal.agreement.changes_unavailable", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
  const earlier = [...stored.keys()].sort().reverse();
  return {
    versions: [
      current,
      ...earlier.map((version) => {
        const { effectiveDate, material, own, en } = stored.get(version)!;
        return { version, effectiveDate, material, ...summaryIn(locale, version, own, en) };
      }),
    ],
    complete,
  };
}

/** A version as a change to tell a reader. */
function change(one: PublishedVersion, locale: Locale): TermsChange {
  const { version, effectiveDate, summary, lang } = one;
  return { version, date: formatEffectiveDate(effectiveDate, locale), summary, lang };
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
  const { versions } = await versionsAfter(after, locale, db);
  return versions.map((one) => change(one, locale));
}

/** A version as the API tells it (docs/api-v1.md §7.5). */
export interface AgreementChange {
  version: string;
  /** The day it took effect (ISO). */
  effectiveDate: string;
  /** True: it asked everyone to agree again. */
  material: boolean;
  /** What it changed, in one line; null for a version that has none. */
  changeSummary: string | null;
}

/**
 * Every version so far, newest first, with its summary in `locale`. An app finds in it
 * everything that changed since the version its member agreed to. `complete` is false when
 * the stored versions could not be read and the current one stands alone.
 */
export async function agreementChanges(
  locale: Locale,
  db: Db = prisma,
): Promise<{ changes: AgreementChange[]; complete: boolean }> {
  const { versions, complete } = await versionsAfter(null, locale, db);
  return {
    changes: versions.map(({ version, effectiveDate, material, summary }) => ({
      version,
      effectiveDate,
      material,
      changeSummary: summary,
    })),
    complete,
  };
}

/**
 * What is told to a member who never agreed to any version: what the newest version that
 * asks everyone changed, and what came after it. Nothing when that version has no summary:
 * it is a first text, and there is nothing to compare it with.
 */
async function changesForANewcomer(locale: Locale, db: Db): Promise<TermsChange[]> {
  const { versions } = await versionsAfter(null, locale, db);
  const asking = versions.findIndex((one) => one.material);
  if (asking === -1 || versions[asking]!.summary === null) return [];
  return versions.slice(0, asking + 1).map((one) => change(one, locale));
}

/**
 * What the acceptance page says changed, for a member who must agree again. `updated` is
 * false for someone who has never agreed to any version and meets a first text: the page
 * only asks.
 */
export async function changesToAccept(
  userId: string,
  locale: Locale,
  db: Db = prisma,
): Promise<{ updated: boolean; changes: TermsChange[] }> {
  let last: string | null = null;
  try {
    last = (await lastAcceptance(userId, db))?.version ?? null;
  } catch (error) {
    logger.error("legal.agreement.changes_unavailable", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
  const changes = last
    ? await termsChangesSince(last, locale, db)
    : await changesForANewcomer(locale, db);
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
