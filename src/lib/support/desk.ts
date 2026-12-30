import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/client";

/**
 * Whether the desk takes requests yet. A database with members starts closed: its tickets are
 * still in Averentium's console, whose numbers this desk goes on from, so nothing is filed
 * until they have been copied (scripts/support/import-console-tickets.ts opens it). Until then
 * a request waits in the outbox, the person is told it was received, and an email is asked for
 * again later (503). A database with no members is open from the start (migration 0202).
 */
export async function isDeskOpen(
  db: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<boolean> {
  const row = await db.supportDesk.findUnique({ where: { id: "desk" }, select: { id: true } });
  return row !== null;
}
