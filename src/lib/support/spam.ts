import type { Prisma, PrismaClient, SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { SupportActor } from "./actor";
import { normaliseAddress } from "./headers";
import { ticketLabel } from "./labels";
import { freeTicketNumber, takeSpamNumber, takeTicketNumber } from "./numbers";
import { refusal, type SupportRefusal } from "./outcomes";
import { inAssignmentLock, routeQuietly } from "./routing";
import { lockTicket } from "./ticket-lock";

/**
 * Spam. A ticket moved there loses its number (free for the next new ticket), gets the next
 * Spam number, is nobody's any more, keeps the status it had, and its sender is blocked; "Not
 * spam" puts all of that back, under the lowest free number or the next, and an open ticket is
 * given out again like a new one. Pressed twice or by two admins at once, each happens once:
 * the ticket's row is locked first.
 *
 * A block concerns messages to Support only. It is one row for each key of each ticket in Spam
 * (the address and, for a member, the account), so it ends with the last of the contact's
 * tickets to leave Spam.
 */

type Keys = { email: string | null; member: string | null };

function keysOf(contact: Keys): Array<{ kind: string; value: string }> {
  const email = normaliseAddress(contact.email);
  return [
    ...(email === null ? [] : [{ kind: "email", value: email }]),
    ...(contact.member === null ? [] : [{ kind: "member", value: contact.member }]),
  ];
}

const contactOf = (ticket: Pick<SupportTicket, "requesterEmail" | "memberId">): Keys => ({
  email: ticket.requesterEmail,
  member: ticket.memberId,
});

/** Whether this contact may not write to Support. */
export async function isBlocked(
  contact: Keys,
  db: Pick<PrismaClient, "supportBlockedContact"> = prisma,
): Promise<boolean> {
  const keys = keysOf(contact);
  if (keys.length === 0) return false;
  const row = await db.supportBlockedContact.findFirst({
    where: { OR: keys },
    select: { ticketId: true },
  });
  return row !== null;
}

/** Whom a ticket's sender is to the console's words about Spam (./spam-words.ts), or null. */
export function blockedWho(
  ticket: Pick<SupportTicket, "requesterEmail" | "memberId">,
): string | null {
  const address = normaliseAddress(ticket.requesterEmail);
  if (ticket.memberId === null) return address;
  return address === null ? "that Via Fidei account" : `${address} and that Via Fidei account`;
}

/** Two of one contact's tickets moved at once wait for each other, so what is said is true. */
async function lockContact(tx: Prisma.TransactionClient, ticket: SupportTicket): Promise<void> {
  const key = `support-blocked:${ticket.requesterEmail}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

export type SpamResult =
  | {
      ok: true;
      ticket: SupportTicket;
      changed: boolean;
      /** The label it had, and the one it has now. */
      from: string;
      label: string;
      who: string | null;
      stillBlocked: boolean;
    }
  | SupportRefusal;

export async function moveToSpam(
  actor: SupportActor,
  ticketId: string,
  now: Date = new Date(),
): Promise<SpamResult> {
  return inAssignmentLock(async (tx): Promise<SpamResult> => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    const from = ticketLabel(ticket);
    const who = blockedWho(ticket);
    if (ticket.spamAt !== null || ticket.number === null) {
      return { ok: true, ticket, changed: false, from, label: from, who, stillBlocked: false };
    }
    await lockContact(tx, ticket);
    const moved = await tx.supportTicket.update({
      where: { id: ticket.id },
      data: {
        number: null,
        spamAt: now,
        spamBy: actor.name,
        spamNumber: await takeSpamNumber(tx),
        assigneeId: null,
        assigneeName: null,
        assignedAt: null,
        assignedById: null,
        assignedByName: null,
      },
    });
    await freeTicketNumber(tx, ticket.number, now);
    await tx.supportBlockedContact.createMany({
      data: keysOf(contactOf(ticket)).map((key) => ({
        ...key,
        ticketId: ticket.id,
        blockedAt: now,
        blockedBy: actor.name,
      })),
    });
    const label = ticketLabel(moved);
    await tx.supportItem.create({
      data: {
        ticketId: ticket.id,
        kind: "event",
        eventKind: "spam",
        eventFrom: from,
        eventTo: label,
        authorId: actor.id,
        authorName: actor.name,
        createdAt: now,
      },
    });
    return { ok: true, ticket: moved, changed: true, from, label, who, stillBlocked: false };
  });
}

export async function takeOutOfSpam(
  actor: SupportActor,
  ticketId: string,
  now: Date = new Date(),
): Promise<SpamResult> {
  const result = await inAssignmentLock(async (tx): Promise<SpamResult> => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    const from = ticketLabel(ticket);
    const who = blockedWho(ticket);
    if (ticket.spamAt === null) {
      const stillBlocked = await isBlocked(contactOf(ticket), tx);
      return { ok: true, ticket, changed: false, from, label: from, who, stillBlocked };
    }
    await lockContact(tx, ticket);
    await tx.supportBlockedContact.deleteMany({ where: { ticketId: ticket.id } });
    const back = await tx.supportTicket.update({
      where: { id: ticket.id },
      data: { number: await takeTicketNumber(tx), spamAt: null, spamBy: null, spamNumber: null },
    });
    const label = ticketLabel(back);
    await tx.supportItem.create({
      data: {
        ticketId: ticket.id,
        kind: "event",
        eventKind: "unspam",
        eventFrom: from,
        eventTo: label,
        authorId: actor.id,
        authorName: actor.name,
        createdAt: now,
      },
    });
    const stillBlocked = await isBlocked(contactOf(ticket), tx);
    return { ok: true, ticket: back, changed: true, from, label, who, stillBlocked };
  });
  if (result.ok && result.changed) await routeQuietly(result.ticket.id, now);
  return result;
}
