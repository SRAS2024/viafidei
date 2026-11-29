/**
 * Arbitration opt-outs (Agreement section 21(l)). A member opts out by emailing
 * support@averentium.com within 30 days of first accepting; the email becomes a support
 * ticket, and an admin records it here from /admin/agreement. Tickets are deleted after
 * 3 years, so this row, not the ticket, is the proof: it is append-only and kept while
 * the account exists and 5 years after it is deleted (section 37). The email address
 * itself is never stored, only a keyed fingerprint of it.
 */
import crypto from "node:crypto";

import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../db/client";
import { logger } from "../observability";
import { getPurposeKey } from "../security/keys";

import { AGREEMENT_RECORD_RETENTION_MS } from "./acceptance";
import { AGREEMENT_VERSION } from "./agreement";

type Db = PrismaClient | Prisma.TransactionClient;

/** The opt-out window: 30 days after the member first accepts (section 21(l)). */
export const OPT_OUT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * 5 years, as for acceptance records (section 37): the same 1,830 days, a little over the
 * trigger's calendar "5 years", so the sweep never asks for a delete the database refuses.
 */
export const OPT_OUT_RECORD_RETENTION_MS = AGREEMENT_RECORD_RETENTION_MS;

/** HMAC-SHA256 of the lower-cased, trimmed address under the "legal-email" key. */
export function optOutEmailHmac(email: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("legal-email"))
    .update(email.trim().toLowerCase())
    .digest("hex");
}

export type OptOutInput = {
  email: string;
  receivedAt: Date;
  ticketRef?: string | null;
  recordedBy: string;
};

export type RecordedOptOut = {
  id: string;
  userId: string | null;
  firstAcceptedAt: Date | null;
  /** Received within 30 days of the first acceptance; null when no account matched. */
  inTime: boolean | null;
};

/** Whether an opt-out received at `receivedAt` is within 30 days of the first acceptance. */
export function optOutInTime(firstAcceptedAt: Date | null, receivedAt: Date): boolean | null {
  if (!firstAcceptedAt) return null;
  return receivedAt.getTime() - firstAcceptedAt.getTime() <= OPT_OUT_WINDOW_MS;
}

export async function recordArbitrationOptOut(
  input: OptOutInput,
  db: Db = prisma,
): Promise<RecordedOptOut> {
  const email = input.email.trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email }, select: { id: true } });
  const first = user
    ? await db.agreementAcceptance.findFirst({
        where: { userId: user.id },
        orderBy: { acceptedAt: "asc" },
        select: { acceptedAt: true },
      })
    : null;
  const row = await db.legalOptOut.create({
    data: {
      kind: "arbitration",
      userId: user?.id ?? null,
      emailHmac: optOutEmailHmac(email),
      version: AGREEMENT_VERSION,
      receivedAt: input.receivedAt,
      firstAcceptedAt: first?.acceptedAt ?? null,
      ticketRef: input.ticketRef?.trim() || null,
      recordedBy: input.recordedBy,
    },
    select: { id: true, userId: true, firstAcceptedAt: true },
  });
  const inTime = optOutInTime(row.firstAcceptedAt, input.receivedAt);
  logger.info("legal.opt_out.recorded", { id: row.id, matched: Boolean(row.userId), inTime });
  return { ...row, inTime };
}

/** The opt-outs on file for one email address (newest first). */
export async function optOutsForEmail(email: string, db: Db = prisma) {
  return db.legalOptOut.findMany({
    where: { emailHmac: optOutEmailHmac(email) },
    orderBy: { receivedAt: "desc" },
  });
}

/** Start the 5-year clock on a deleted account's opt-outs (inside deleteAccount's transaction). */
export async function markOptOutsAccountDeleted(
  userId: string,
  db: Db,
  now: Date = new Date(),
): Promise<number> {
  const result = await db.legalOptOut.updateMany({
    where: { userId, accountDeletedAt: null },
    data: { accountDeletedAt: now },
  });
  return result.count;
}

/** Delete opt-outs 5 years after the account was deleted, or after receipt with no account. */
export async function purgeExpiredOptOuts(
  now: Date = new Date(),
  db: Db = prisma,
): Promise<number> {
  const cutoff = new Date(now.getTime() - OPT_OUT_RECORD_RETENTION_MS);
  const result = await db.legalOptOut.deleteMany({
    where: {
      OR: [{ accountDeletedAt: { lt: cutoff } }, { userId: null, receivedAt: { lt: cutoff } }],
    },
  });
  if (result.count) logger.info("legal.opt_out.records_purged", { count: result.count });
  return result.count;
}
