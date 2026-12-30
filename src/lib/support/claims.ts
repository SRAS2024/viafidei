import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";

/**
 * A received email is acted on at most once: it is claimed by its sender's id for it before
 * anything happens. A repeat of a finished one is answered and ignored; two at once cannot both
 * act; a claim older than a minute that never finished may be taken again (its first attempt
 * died). A request from the form or the apps is claimed inside the transaction that files it
 * (./intake.ts), so it needs none of this.
 */

export const STALE_CLAIM_MS = 60_000;

export type Claim = "claimed" | "done" | "busy";

type Db = Pick<PrismaClient, "supportClaim">;

export async function claimDelivery(
  id: string,
  type: string,
  now: Date,
  db: Db = prisma,
): Promise<Claim> {
  try {
    await db.supportClaim.create({ data: { id, type, receivedAt: now, claimedAt: now } });
    return "claimed";
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
  const row = await db.supportClaim.findUnique({ where: { id }, select: { processedAt: true } });
  if (row === null) return "busy";
  if (row.processedAt !== null) return "done";
  const { count } = await db.supportClaim.updateMany({
    where: { id, processedAt: null, claimedAt: { lt: new Date(now.getTime() - STALE_CLAIM_MS) } },
    data: { claimedAt: now },
  });
  return count === 1 ? "claimed" : "busy";
}

export async function finishClaim(
  id: string,
  outcome: string,
  now: Date,
  db: Db = prisma,
): Promise<void> {
  await db.supportClaim.update({
    where: { id },
    data: { processedAt: now, outcome: outcome.slice(0, 64) },
  });
}

/** Let the next delivery of this id try again (nothing was done). */
export async function releaseClaim(id: string, db: Db = prisma): Promise<void> {
  await db.supportClaim.deleteMany({ where: { id, processedAt: null } }).catch(() => undefined);
}
