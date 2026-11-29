/**
 * Accepting the Via Fidei Agreement and the records that prove it
 * (docs/legal/implementation.md §2-3, Agreement sections 31(k) and 37).
 *
 * An acceptance names the version and the SHA-256 of its governing English text; both
 * must be the current ones. It records the text shown (language and hash), the consents,
 * how and where it was given, and a keyed fingerprint of the network address, never the
 * address. Records outlive the account by 5 years, then the retention sweep purges them.
 */
import crypto from "node:crypto";

import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../db/client";
import { logger } from "../observability";
import { getPurposeKey } from "../security/keys";
import {
  AGREEMENT_CHANGE_SUMMARY,
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_MATERIAL,
  AGREEMENT_TEXT_LOCALES,
  AGREEMENT_VERSION,
  agreementTextFor,
  currentAgreement,
  englishAgreement,
  isCurrentAgreement,
} from "./agreement";

export const AGREEMENT_PLATFORMS = ["web", "ios", "android"] as const;
export type AgreementPlatform = (typeof AGREEMENT_PLATFORMS)[number];

export const AGREEMENT_METHODS = ["web-signup", "web-signin", "app-signup", "app-signin"] as const;
export type AgreementMethod = (typeof AGREEMENT_METHODS)[number];

/**
 * Agreement records are kept 5 years after the account is deleted (section 37). 1,830
 * days is a little past any 5 calendar years, so the database's own guard (migration
 * 0187: no delete before 5 years) always agrees with the sweep.
 */
export const AGREEMENT_RECORD_RETENTION_MS = 1830 * 24 * 60 * 60 * 1000;

export interface AgreementConsents {
  /** The Agreement, including section 21, and acknowledging the Privacy Policy. */
  agreement: true;
  /** Keeping saved items that may show the member's faith (sections 29 and 36). */
  faith: true;
}

type Db = PrismaClient | Prisma.TransactionClient;

/** HMAC-SHA256 of a network address under the "legal-ip" key; null without an address. */
export function agreementIpHmac(ip: string | null | undefined): string | null {
  if (!ip) return null;
  return crypto.createHmac("sha256", getPurposeKey("legal-ip")).update(ip).digest("hex");
}

let stored: Promise<boolean> | null = null;

/**
 * Write the current version's rows (one per language with its own text) if missing,
 * and check that a row already stored at this version holds the same words. A mismatch
 * means the text changed without a new version: it is logged as critical and
 * acceptances are refused until the version moves (implementation.md §2).
 */
export function ensureAgreementVersionStored(db: PrismaClient = prisma): Promise<boolean> {
  stored ??= (async () => {
    const english = englishAgreement();
    for (const locale of AGREEMENT_TEXT_LOCALES) {
      const text = agreementTextFor(locale)!;
      // Read first, then insert: the rows refuse every UPDATE, even an empty one.
      const where = { version_locale: { version: AGREEMENT_VERSION, locale } };
      let row = await db.agreementVersion.findUnique({ where, select: { sha256: true } });
      if (!row) {
        try {
          row = await db.agreementVersion.create({
            data: {
              version: AGREEMENT_VERSION,
              locale,
              title: text.title,
              body: text.body,
              sha256: text.sha256,
              englishSha256: english.sha256,
              effectiveAt: new Date(`${AGREEMENT_EFFECTIVE_DATE}T00:00:00.000Z`),
              material: AGREEMENT_MATERIAL,
              changeSummary: AGREEMENT_CHANGE_SUMMARY,
            },
            select: { sha256: true },
          });
        } catch (error) {
          // Another server wrote it first.
          row = await db.agreementVersion.findUnique({ where, select: { sha256: true } });
          if (!row) throw error;
        }
      }
      if (row.sha256 !== text.sha256) {
        logger.error("legal.agreement.text_changed_without_new_version", {
          severity: "critical",
          version: AGREEMENT_VERSION,
          locale,
        });
        return false;
      }
    }
    return true;
  })().then(
    (ok) => {
      // Only success is remembered: after a refusal the next acceptance checks again, so
      // a corrected row (or a new version) is picked up without a restart.
      if (!ok) stored = null;
      return ok;
    },
    (error: unknown) => {
      stored = null;
      throw error;
    },
  );
  return stored;
}

/** For tests: forget that the version was stored. */
export function resetAgreementStoreForTests(): void {
  stored = null;
}

export type AcceptanceRefusal = "agreement_outdated" | "consent_missing" | "text_unavailable";

export class AgreementAcceptanceError extends Error {
  constructor(readonly reason: AcceptanceRefusal) {
    super(reason);
  }
}

export interface AcceptanceInput {
  userId: string;
  /** What the person accepted: must be the current version and English hash. */
  version: unknown;
  sha256: unknown;
  /** The language of the text shown (defaults to what `locale` is shown). */
  shownLocale?: string | null;
  /** The interface language of the screen. */
  locale: string;
  consents: { agreement?: unknown; faith?: unknown };
  method: AgreementMethod;
  platform: AgreementPlatform;
  appVersion?: string | null;
  ip?: string | null;
}

/** Throws AgreementAcceptanceError when the input cannot be recorded as given. */
export function checkAcceptance(input: Pick<AcceptanceInput, "version" | "sha256" | "consents">) {
  if (!isCurrentAgreement(input.version, input.sha256)) {
    throw new AgreementAcceptanceError("agreement_outdated");
  }
  if (input.consents.agreement !== true || input.consents.faith !== true) {
    throw new AgreementAcceptanceError("consent_missing");
  }
}

/**
 * Record an acceptance (inside the caller's transaction when `db` is one, so an account
 * and its acceptance are created together). The version rows are written first, outside
 * that transaction, so a failure there never leaves an account half made.
 */
export async function recordAgreementAcceptance(
  input: AcceptanceInput,
  db: Db = prisma,
): Promise<{ id: string; acceptedAt: Date }> {
  checkAcceptance(input);
  const shown = currentAgreement(input.shownLocale ?? input.locale);
  return db.agreementAcceptance.create({
    data: {
      userId: input.userId,
      version: AGREEMENT_VERSION,
      sha256: shown.sha256,
      shownLocale: shown.locale,
      shownSha256: shown.shownSha256,
      locale: input.locale,
      consents: { agreement: true, faith: true },
      method: input.method,
      platform: input.platform,
      appVersion: input.appVersion?.slice(0, 40) ?? null,
      ipHmac: agreementIpHmac(input.ip),
    },
    select: { id: true, acceptedAt: true },
  });
}

/** Before an acceptance is recorded: the version rows exist and hold these words. */
export async function prepareAgreementAcceptance(): Promise<void> {
  if (!(await ensureAgreementVersionStored())) {
    throw new AgreementAcceptanceError("text_unavailable");
  }
}

export interface AgreementStatus {
  version: string;
  sha256: string;
  /** True when this person must accept the current version before using account features. */
  required: boolean;
  /** The newest acceptance of the current version, on any platform. */
  accepted: { version: string; at: string; platform: string } | null;
  /** True when the current version was accepted on the platform asked about. */
  acceptedOnPlatform: boolean;
}

/**
 * Where a member stands with the current version. On the website one acceptance on any
 * platform is enough; in an app the screen is shown once on that platform too (the
 * owner's "the first time on the app"), so `required` there needs one made in an app of
 * that platform.
 */
export async function agreementStatusFor(
  userId: string,
  platform: AgreementPlatform,
  db: Db = prisma,
): Promise<AgreementStatus> {
  const sha256 = englishAgreement().sha256;
  const rows = await db.agreementAcceptance.findMany({
    where: { userId, version: AGREEMENT_VERSION, sha256 },
    orderBy: { acceptedAt: "desc" },
    select: { platform: true, acceptedAt: true },
    take: 10,
  });
  const newest = rows[0] ?? null;
  const acceptedOnPlatform = rows.some((r) => r.platform === platform);
  return {
    version: AGREEMENT_VERSION,
    sha256,
    required: platform === "web" ? !newest : !acceptedOnPlatform,
    accepted: newest
      ? {
          version: AGREEMENT_VERSION,
          at: newest.acceptedAt.toISOString(),
          platform: newest.platform,
        }
      : null,
    acceptedOnPlatform,
  };
}

/** Mark a deleted account's records so the 5-year clock starts (inside deleteAccount's transaction). */
export async function markAgreementRecordsAccountDeleted(
  userId: string,
  db: Db,
  now: Date = new Date(),
): Promise<number> {
  const result = await db.agreementAcceptance.updateMany({
    where: { userId, accountDeletedAt: null },
    data: { accountDeletedAt: now },
  });
  return result.count;
}

/** Delete records whose account was deleted more than 5 years ago (the retention sweep). */
export async function purgeExpiredAgreementRecords(
  now: Date = new Date(),
  db: Db = prisma,
): Promise<number> {
  const result = await db.agreementAcceptance.deleteMany({
    where: { accountDeletedAt: { lt: new Date(now.getTime() - AGREEMENT_RECORD_RETENTION_MS) } },
  });
  if (result.count) logger.info("legal.agreement.records_purged", { count: result.count });
  return result.count;
}
