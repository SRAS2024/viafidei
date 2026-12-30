import type { Prisma, SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { DESK_NAME, type SupportActor } from "./actor";
import { cleanSubject } from "./headers";
import { ticketRefParam, type TicketRef } from "./labels";
import { cleanText } from "./markup";
import { takeTicketNumber } from "./numbers";
import { refusal, type SupportRefusal } from "./outcomes";
import {
  STATUS_LABEL,
  statusAfterCustomerMessage,
  statusOf,
  type Channel,
  type TicketStatus,
} from "./status";
import { lockTicket } from "./ticket-lock";

/** The longest message body kept, in characters. */
export const MAX_MESSAGE_LENGTH = 50_000;

/** Text as it may be stored and shown: no control characters, no half of an emoji (which the database refuses). */
export function clipMessage(text: string): string {
  return cleanText(text).slice(0, MAX_MESSAGE_LENGTH).toWellFormed();
}

export function personName(name: string): string {
  return cleanText(name).replace(/\s+/g, " ").trim().slice(0, 120).toWellFormed();
}

/** A file an email brought: its name, type and size are kept, its bytes never. */
export type ReceivedFile = { name: string; type: string; size: number };

export type NewTicketInput = {
  channel: Channel;
  subject: string;
  requesterName: string;
  requesterEmail: string;
  body: string;
  locale: string;
  memberId: string | null;
  messageId?: string | null;
  references?: string | null;
  receivedFiles?: ReceivedFile[];
  now: Date;
};

/** File a ticket with its first message, under the next number, in the caller's transaction. */
export async function fileTicket(
  tx: Prisma.TransactionClient,
  input: NewTicketInput,
): Promise<SupportTicket> {
  const name = personName(input.requesterName);
  return tx.supportTicket.create({
    data: {
      number: await takeTicketNumber(tx),
      channel: input.channel,
      subject: cleanSubject(input.subject).toWellFormed(),
      requesterName: name,
      requesterEmail: input.requesterEmail,
      locale: input.locale,
      memberId: input.memberId,
      createdAt: input.now,
      lastCustomerAt: input.now,
      items: {
        create: {
          kind: "message",
          authorName: name || input.requesterEmail,
          body: clipMessage(input.body),
          messageId: input.messageId ?? null,
          references: input.references?.slice(0, 6000) ?? null,
          fromAddress: input.channel === "email" ? input.requesterEmail : null,
          ...(input.receivedFiles?.length ? { receivedFiles: input.receivedFiles } : {}),
          createdAt: input.now,
        },
      },
    },
  });
}

/**
 * Add the person's emailed answer to a ticket. A closed one opens again and goes back to the
 * Queue (`reopened`: the caller gives it out again); an escalated one stays escalated. In Spam
 * it joins the conversation and changes no status: it can only come from an address that is
 * not blocked.
 */
export async function addCustomerMessage(
  ticketId: string,
  input: {
    authorName: string;
    fromAddress: string;
    body: string;
    messageId: string | null;
    references: string | null;
    receivedFiles?: ReceivedFile[];
    now: Date;
  },
): Promise<{ outcome: "added"; reopened: boolean } | { outcome: "duplicate" | "missing" }> {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return { outcome: "missing" };
    if (input.messageId !== null) {
      const seen = await tx.supportItem.findFirst({
        where: { ticketId, messageId: input.messageId, kind: "message" },
        select: { id: true },
      });
      if (seen !== null) return { outcome: "duplicate" };
    }
    await tx.supportItem.create({
      data: {
        ticketId,
        kind: "message",
        authorName: personName(input.authorName) || input.fromAddress,
        fromAddress: input.fromAddress,
        body: clipMessage(input.body),
        messageId: input.messageId,
        references: input.references?.slice(0, 6000) ?? null,
        ...(input.receivedFiles?.length ? { receivedFiles: input.receivedFiles } : {}),
        createdAt: input.now,
      },
    });
    const current = statusOf(ticket.status);
    const next = ticket.spamAt !== null ? current : statusAfterCustomerMessage(current);
    const reopened = next !== current;
    await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        lastCustomerAt: input.now,
        ...(reopened ? { status: next, closedAt: null, closedBy: null } : {}),
      },
    });
    if (reopened) {
      await tx.supportItem.create({
        data: {
          ticketId,
          kind: "event",
          eventKind: "status",
          eventFrom: STATUS_LABEL[current],
          eventTo: STATUS_LABEL[next],
          authorName: DESK_NAME,
          // Just after the message that caused it, so it is read after it.
          createdAt: new Date(input.now.getTime() + 1),
        },
      });
    }
    return { outcome: "added", reopened };
  });
}

export type StatusChangeResult =
  | { ok: true; from: TicketStatus; to: TicketStatus; changed: boolean }
  | SupportRefusal;

/** Set a ticket's status by hand, recording who did it as an event in the conversation. */
export async function changeStatus(
  actor: SupportActor,
  ticketId: string,
  to: TicketStatus,
  now: Date = new Date(),
): Promise<StatusChangeResult> {
  return prisma.$transaction(async (tx): Promise<StatusChangeResult> => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    if (ticket.spamAt !== null) return refusal("in_spam");
    const from = statusOf(ticket.status);
    if (from === to) return { ok: true, from, to, changed: false };
    await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: to,
        closedAt: to === "closed" ? now : null,
        closedBy: to === "closed" ? actor.name : null,
        ...(to === "escalated" ? { escalatedAt: now, escalatedBy: actor.name } : {}),
      },
    });
    await tx.supportItem.create({
      data: {
        ticketId,
        kind: "event",
        eventKind: "status",
        eventFrom: STATUS_LABEL[from],
        eventTo: STATUS_LABEL[to],
        authorId: actor.id,
        authorName: actor.name,
        createdAt: now,
      },
    });
    return { ok: true, from, to, changed: true };
  });
}

/**
 * After a reply has gone: an Active ticket is closed, an Escalated one stays as it is. The
 * status is read again under the lock, since somebody may have changed it while the email went.
 * `changed`: this is what closed it.
 */
export async function closeAfterReply(
  actor: SupportActor,
  ticketId: string,
  now: Date,
): Promise<{ status: TicketStatus; changed: boolean }> {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, ticketId);
    const status = statusOf(ticket?.status ?? "closed");
    if (ticket === null || ticket.spamAt !== null || status !== "active") {
      return { status, changed: false };
    }
    await tx.supportTicket.update({
      where: { id: ticketId },
      data: { status: "closed", closedAt: now, closedBy: actor.name },
    });
    await tx.supportItem.create({
      data: {
        ticketId,
        kind: "event",
        eventKind: "status",
        eventFrom: STATUS_LABEL.active,
        eventTo: STATUS_LABEL.closed,
        authorId: actor.id,
        authorName: actor.name,
        createdAt: new Date(now.getTime() + 1),
      },
    });
    return { status: "closed", changed: true };
  });
}

export function ticketWhere(ref: TicketRef): Prisma.SupportTicketWhereUniqueInput {
  if (ref.by === "id") return { id: ref.id };
  return ref.by === "spam" ? { spamNumber: ref.number } : { number: ref.number };
}

/** The ticket an address names: its label ("V5", "S2", "5") or its id; null when there is none. */
export async function findTicket(param: string) {
  const ref = ticketRefParam(param);
  if (ref === null) return null;
  return prisma.supportTicket.findUnique({
    where: ticketWhere(ref),
    select: { id: true, number: true, spamNumber: true, spamAt: true },
  });
}
