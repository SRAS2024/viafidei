import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { logger } from "@/lib/observability";

/**
 * Whether an email to this person ends with the two store badges: only when they have
 * never signed in to a Via Fidei app (owner, 2026-12-29). Everything that sends an email to
 * a member asks here and hands the answer to the template's `appBadges`; admin emails never
 * carry them.
 *
 * Ask by account id, or by address when that is all there is (a support answer): the
 * answer follows the account with that address, and an address without an account belongs
 * to nobody who has used an app. An app that is signed in counts even if the note of its
 * first sign-in was never written. When the database cannot say, no badges: telling
 * somebody to get the app they are holding is the mistake to avoid.
 */
export async function showAppBadges(
  to: { userId: string } | { email: string },
  db: Pick<PrismaClient | Prisma.TransactionClient, "user"> = prisma,
): Promise<boolean> {
  try {
    const account = await db.user.findUnique({
      where: "userId" in to ? { id: to.userId } : { email: to.email.trim().toLowerCase() },
      select: { firstAppSignInAt: true, appSessions: { select: { id: true }, take: 1 } },
    });
    if (!account) return "email" in to;
    return account.firstAppSignInAt === null && account.appSessions.length === 0;
  } catch (error) {
    logger.warn("email.app_badges.unknown", {
      message: (error as Error)?.message ?? "unknown_error",
    });
    return false;
  }
}
