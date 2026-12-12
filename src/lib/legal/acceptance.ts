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
import { withMember } from "../db/member";
import { logger } from "../observability";
import { getPurposeKey } from "../security/keys";
import {
  AGREEMENT_EARLIER_VERSIONS,
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_GOVERNING_LOCALE,
  AGREEMENT_MATERIAL,
  AGREEMENT_TEXT_LOCALES,
  AGREEMENT_VERSION,
  agreementChangeSummary,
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

/**
 * What an acceptance gives. The one control, "I Agree with Terms & Conditions", gives both,
 * because section 2 of the text says so; the apps 1.2 to 1.3.1 ask in two boxes.
 */
export interface AgreementConsents {
  /** The whole Agreement, with section 21 and the Privacy Policy (section 2). */
  agreement: true;
  /**
   * Keeping what a member saves and the days they pray, which may show their faith
   * (sections 2, 29 and 36).
   */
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
              changeSummary: agreementChangeSummary(locale),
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

/**
 * A signed-in member's acceptance of the current version on one platform, recorded once. Sent
 * again (its answer was lost on the way, or the button was pressed twice, even in the same
 * moment), it finds the record that is there. One of an earlier version that still holds, or
 * one made on another platform, is another acceptance: this one is recorded beside it.
 */
export async function acceptAgreementOnce(input: AcceptanceInput): Promise<void> {
  checkAcceptance(input);
  await prepareAgreementAcceptance();
  const { userId, platform } = input;
  await withMember(
    userId,
    async (tx) => {
      const recorded = await tx.agreementAcceptance.findFirst({
        where: { userId, platform, version: AGREEMENT_VERSION, sha256: englishAgreement().sha256 },
        select: { id: true },
      });
      if (!recorded) await recordAgreementAcceptance(input, tx);
    },
    { oneAtATime: true },
  );
}

/** An acceptance on record: the version, when, and where it was made. */
export interface AcceptedOn {
  version: string;
  at: string;
  platform: string;
}

export interface AgreementStatus {
  /** The current version and its governing English hash: what a new acceptance names. */
  version: string;
  sha256: string;
  /** True when this person must accept the current version before using account features. */
  required: boolean;
  /**
   * The newest acceptance that still holds, on any platform: of the current version, or of
   * an earlier one when every version since is non-material (`version` says which).
   */
  accepted: AcceptedOn | null;
  /** True when an acceptance that still holds was made on the platform asked about. */
  acceptedOnPlatform: boolean;
}

/** A version an acceptance can name: the version and its governing English text's hash. */
export interface AcceptedVersion {
  version: string;
  sha256: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The versions whose acceptance still holds today, newest first (docs/legal/implementation.md
 * §6): the current version and, while it is non-material, each earlier version back to and
 * including the newest material one. A correction or clarification asks no one to accept
 * again; a material version asks everyone, and from then on only an acceptance of it, or of
 * a later non-material version, counts.
 *
 * The earlier versions are those the code lists (AGREEMENT_EARLIER_VERSIONS) and those with
 * a stored English row; a version is material if either says so, so a doubt always asks.
 * Each counts with the hash of its stored English text, which is what an acceptance of it
 * named. A version with no stored row was never accepted (its rows are written before its
 * first acceptance, and at every server start), so it adds nothing, but a material one still
 * ends the walk. The current version is the code's, material if the code or its stored row
 * says so. A version after the current one (a deploy rolled back) never counts.
 */
export async function versionsStillAccepted(db: Db = prisma): Promise<AcceptedVersion[]> {
  const current: AcceptedVersion = {
    version: AGREEMENT_VERSION,
    sha256: englishAgreement().sha256,
  };
  if (AGREEMENT_MATERIAL) return [current];
  const rows = await db.agreementVersion.findMany({
    where: { locale: AGREEMENT_GOVERNING_LOCALE },
    select: { version: true, sha256: true, material: true },
  });
  if (rows.some((row) => row.version === AGREEMENT_VERSION && row.material)) return [current];
  const earlier = new Map<string, { material: boolean; sha256: string | null }>();
  for (const listed of AGREEMENT_EARLIER_VERSIONS) {
    if (listed.version < AGREEMENT_VERSION) {
      earlier.set(listed.version, { material: listed.material, sha256: null });
    }
  }
  for (const row of rows) {
    if (!ISO_DAY.test(row.version) || row.version >= AGREEMENT_VERSION) continue;
    const listed = earlier.get(row.version);
    earlier.set(row.version, {
      material: row.material || listed?.material === true,
      sha256: row.sha256,
    });
  }
  const counted = [current];
  for (const version of [...earlier.keys()].sort().reverse()) {
    const { material, sha256 } = earlier.get(version)!;
    if (sha256) counted.push({ version, sha256 });
    if (material) break;
  }
  return counted;
}

/**
 * Where a member stands with the current version. On the website one acceptance on any
 * platform is enough; in an app the screen is shown once on that platform too (the
 * owner's "the first time on the app"), so `required` there needs one made in an app of
 * that platform. An acceptance counts while it is of a version that still holds
 * (versionsStillAccepted) and names that version's own English text. An arbitration
 * opt-out (section 21(l)) changes nothing here: the rest of the Agreement still binds. The
 * records of a deleted account are only reached again if that account is restored, and
 * then its acceptance still stands.
 */
export async function agreementStatusFor(
  userId: string,
  platform: AgreementPlatform,
  db: Db = prisma,
): Promise<AgreementStatus> {
  const counted = await versionsStillAccepted(db);
  const current = counted[0]!;
  const rows = await db.agreementAcceptance.findMany({
    where: {
      userId,
      OR: counted.map(({ version, sha256 }) => ({ version, sha256 })),
    },
    orderBy: { acceptedAt: "desc" },
    select: { version: true, sha256: true, platform: true, acceptedAt: true },
    take: 50,
  });
  // The query already asked for these pairs; checked again so a row only ever counts for
  // the exact version and text it names.
  const holding = rows.filter((row) =>
    counted.some((v) => v.version === row.version && v.sha256 === row.sha256),
  );
  const newest = holding[0] ?? null;
  const acceptedOnPlatform = holding.some((row) => row.platform === platform);
  return {
    version: current.version,
    sha256: current.sha256,
    required: platform === "web" ? !newest : !acceptedOnPlatform,
    accepted: newest
      ? {
          version: newest.version,
          at: newest.acceptedAt.toISOString(),
          platform: newest.platform,
        }
      : null,
    acceptedOnPlatform,
  };
}

/**
 * The newest version a member ever agreed to, on any platform, whether or not it still holds:
 * what changed since then is what an update tells them. Null for one who never agreed.
 */
export async function lastAcceptance(userId: string, db: Db = prisma): Promise<AcceptedOn | null> {
  const row = await db.agreementAcceptance.findFirst({
    where: { userId },
    orderBy: [{ version: "desc" }, { acceptedAt: "desc" }],
    select: { version: true, acceptedAt: true, platform: true },
  });
  return row
    ? { version: row.version, at: row.acceptedAt.toISOString(), platform: row.platform }
    : null;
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
