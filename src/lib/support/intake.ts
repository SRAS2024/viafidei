import type { SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logger } from "@/lib/observability";
import type { SupportChannel } from "./fields";
import { isDeskOpen } from "./desk";
import { ticketCode } from "./labels";
import { sendConfirmation, sendNotice } from "./outgoing";
import { routeQuietly } from "./routing";
import { isBlocked } from "./spam";
import { fileTicket } from "./tickets";

/**
 * Filing one request from the Support page or the apps, in one transaction: the ticket, its
 * first message, its number and the note that this request has been filed all commit together
 * or not at all. The same request handed in again (an app whose first answer was lost, a row
 * of the outbox) finds that note and gets the number it was given the first time.
 */

export type SupportRequest = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  locale: string;
  memberId: string | null;
  channel: SupportChannel;
  /** When the person sent it. */
  sentAt: Date;
};

export type FiledRequest =
  /** `number` is the label's code ("V5"); null for a blocked sender, who is not told. */
  | { outcome: "filed"; number: string | null; ticket: SupportTicket | null }
  /** The desk does not take requests yet (./desk.ts). */
  | { outcome: "not_open" }
  /** The member's account was deleted in this very moment: nothing of theirs may be kept. */
  | { outcome: "member_gone" };

export const requestClaimId = (id: string) => `request:${id}`;

/** The number a finished claim says the request was filed under, as its code. */
function filedNumber(outcome: string | null): string | null {
  const match = /^filed:(\d{1,9})$/.exec(outcome ?? "");
  return match === null ? null : ticketCode({ number: Number(match[1]), spamNumber: null });
}

/** Files it, or throws and changes nothing. Emails nobody: see announce. */
export async function fileRequest(input: SupportRequest): Promise<FiledRequest> {
  return prisma.$transaction(async (tx): Promise<FiledRequest> => {
    if (!(await isDeskOpen(tx))) return { outcome: "not_open" };
    if (input.memberId !== null) {
      // Held until this commits, so a deletion of the account at this moment either comes
      // first, and nothing is filed, or waits and then erases the ticket with the rest.
      const member = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "User" WHERE "id" = ${input.memberId} FOR KEY SHARE`;
      if (member.length === 0) return { outcome: "member_gone" };
    }
    const now = new Date();
    const claimId = requestClaimId(input.id);
    // A second copy at the same moment waits here for the first to commit.
    const { count } = await tx.supportClaim.createMany({
      data: [{ id: claimId, type: "request", receivedAt: now, claimedAt: now, processedAt: now }],
      skipDuplicates: true,
    });
    await tx.supportOutbox.deleteMany({ where: { id: input.id } });
    if (count === 0) {
      const claim = await tx.supportClaim.findUnique({
        where: { id: claimId },
        select: { outcome: true },
      });
      return { outcome: "filed", number: filedNumber(claim?.outcome ?? null), ticket: null };
    }
    if (await isBlocked({ email: input.email, member: input.memberId }, tx)) {
      // Never a refusal, which the sender would see. Nothing of it is kept.
      await tx.supportClaim.update({
        where: { id: claimId },
        data: { outcome: "dropped_blocked" },
      });
      return { outcome: "filed", number: null, ticket: null };
    }
    const ticket = await fileTicket(tx, {
      channel: input.channel,
      subject: input.subject,
      requesterName: input.name,
      requesterEmail: input.email,
      body: input.message,
      locale: input.locale,
      memberId: input.memberId,
      now: input.sentAt,
    });
    await tx.supportClaim.update({
      where: { id: claimId },
      data: { outcome: `filed:${ticket.number}` },
    });
    return { outcome: "filed", number: ticketCode(ticket), ticket };
  });
}

/**
 * What a new ticket sets off once it is filed: it is given to an admin, the administrator is
 * told, and the person gets their confirmation. Never throws, and none of it can undo the
 * ticket. The confirmation names only a member: a visitor's name may not be the address's.
 */
export async function announce(
  ticket: SupportTicket,
  options: { confirm: boolean } = { confirm: true },
): Promise<void> {
  await routeQuietly(ticket.id, new Date());
  await Promise.all([
    sendNotice(ticket).catch((error: unknown) => {
      logger.warn("support.notice.failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
    }),
    options.confirm
      ? sendConfirmation(
          ticket,
          ticket.memberId === null ? null : ticket.requesterName,
          ticket.createdAt,
        )
      : null,
  ]);
}
