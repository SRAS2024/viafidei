import { prisma } from "@/lib/db/client";

/**
 * How long Support keeps things (the Privacy Policy's periods): a ticket until three years
 * after the last thing that happened on it, one in Spam until three years after it was moved
 * there, and the marks that tell a request sent twice for thirty days.
 */
export const TICKET_YEARS = 3;
export const CLAIM_DAYS = 30;

export async function sweepSupport(
  now: Date = new Date(),
): Promise<{ supportTickets: number; supportClaims: number }> {
  const before = new Date(now);
  before.setUTCFullYear(before.getUTCFullYear() - TICKET_YEARS);
  const { count: supportTickets } = await prisma.supportTicket.deleteMany({
    where: {
      OR: [
        { spamAt: { lt: before } },
        {
          spamAt: null,
          updatedAt: { lt: before },
          lastCustomerAt: { lt: before },
          OR: [{ lastReplyAt: null }, { lastReplyAt: { lt: before } }],
        },
      ],
    },
  });
  const { count: supportClaims } = await prisma.supportClaim.deleteMany({
    where: { receivedAt: { lt: new Date(now.getTime() - CLAIM_DAYS * 86_400_000) } },
  });
  return { supportTickets, supportClaims };
}
