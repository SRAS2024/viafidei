/**
 * The versions of the Agreement that the current one replaced, for the list at the foot of
 * its pages. Each stays on the website for ever (Agreement section 25) at
 * /agreement/{version}, which shows the text stored when it went out, so a version is named
 * here when its governing English text is stored, and only then.
 */
import type { PrismaClient } from "@prisma/client";

import { prisma } from "../db";
import { logger } from "../observability";
import { AGREEMENT_GOVERNING_LOCALE, AGREEMENT_VERSION } from "./agreement";

export interface EarlierVersion {
  version: string;
  /** The day it took effect (ISO). */
  effectiveDate: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Newest first. The pages read without a database too: then there is no list. */
export async function earlierAgreementVersions(
  db: PrismaClient = prisma,
): Promise<EarlierVersion[]> {
  try {
    const rows = await db.agreementVersion.findMany({
      where: { locale: AGREEMENT_GOVERNING_LOCALE, version: { lt: AGREEMENT_VERSION } },
      select: { version: true, effectiveAt: true },
      orderBy: { version: "desc" },
    });
    return rows
      .filter((row) => ISO_DAY.test(row.version))
      .map((row) => ({
        version: row.version,
        effectiveDate: row.effectiveAt.toISOString().slice(0, 10),
      }));
  } catch (error) {
    logger.error("legal.agreement.earlier_versions_unavailable", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return [];
  }
}
