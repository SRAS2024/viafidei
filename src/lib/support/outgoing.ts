import type { SupportItem, SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { recordError } from "@/lib/data/error-log";
import { appConfig } from "@/lib/config";
import { readAdminEmail, renderAdminEmail, sendTransactionalEmail } from "@/lib/email";
import { showAppBadges } from "@/lib/email/app-badges";
import { logger } from "@/lib/observability";
import type { SupportActor } from "./actor";
import { SUPPORT_FROM, SUPPORT_SENDER } from "./addresses";
import { renderSupportConfirmation, renderSupportReply } from "./emails";
import { maskAddress, messageIdsOf, newMessageId, replyThreading } from "./headers";
import { ticketCode, ticketHref, ticketLabel } from "./labels";
import { checkedBody, moveDraftFiles } from "./notes";
import { refusal, type SupportDone, type SupportRefusal } from "./outcomes";
import { statusOf, type TicketStatus } from "./status";
import { closeAfterReply } from "./tickets";
import { lockTicket } from "./ticket-lock";

/**
 * Everything the desk emails: an admin's reply, the confirmation a request gets, and the
 * administrator's notice of a new ticket. Each email to a person is recorded first, as an item
 * carrying its own Message-ID (`<viafidei.<random>@etviafidei.com>`), so an answer that names
 * it joins the ticket. It comes from support@etviafidei.com, and an answer to it goes to the
 * support inbox, the Reply-To of every email the site sends (appConfig.email.replyToAddress).
 */

const FAILED = "failed";

type SendInput = Parameters<typeof sendTransactionalEmail>[0];

/** What became of an email: "failed" also when this server has no email service. */
async function send(
  input: SendInput,
): Promise<{ sent: true; id: string | null } | { sent: false }> {
  try {
    const result = await sendTransactionalEmail(input);
    if (result.ok && result.delivery === "sent") return { sent: true, id: result.id ?? null };
    logger.warn("support.email.not_sent", {
      reason: result.ok ? result.reason : (result.errorName ?? result.reason),
    });
  } catch (error) {
    logger.error("support.email.failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
  }
  return { sent: false };
}

function threadHeaders(messageId: string | null, references: string[]): Record<string, string> {
  const parent = references.at(-1);
  return {
    ...(messageId === null ? {} : { "Message-ID": messageId }),
    ...(parent === undefined ? {} : { "In-Reply-To": parent, References: references.join(" ") }),
  };
}

/** The newest email in the conversation, either way: what a reply answers. */
function parentOf(items: readonly SupportItem[]): SupportItem | null {
  return (
    items.findLast(
      (item) =>
        item.messageId !== null &&
        (item.kind === "message" || item.kind === "reply" || item.eventKind === "confirmation"),
    ) ?? null
  );
}

export function replyIdempotencyKey(itemId: string): string {
  return `vf:support:reply:${itemId}`;
}

export type ReplyResult =
  | {
      ok: true;
      itemId: string;
      /** "sent", "failed", or "sending" when another press is sending it at this moment. */
      delivery: string;
      /** Who it was written for, masked: what the console says aloud. */
      recipient: string;
      status: TicketStatus;
      /** Sending it closed the ticket. */
      statusChanged: boolean;
    }
  | SupportRefusal;

/** A send that has said nothing for this long died with its server: it may be sent again. */
export const STALE_SENDING_MS = 60_000;

/** Take an unsent reply for one more attempt; false when somebody else has it, or it went. */
async function takeForSending(itemId: string, now: Date, evenFailed: boolean): Promise<boolean> {
  const before = new Date(now.getTime() - STALE_SENDING_MS);
  const { count } = await prisma.supportItem.updateMany({
    where: {
      id: itemId,
      OR: [
        ...(evenFailed ? [{ delivery: FAILED }] : []),
        { delivery: "sending", createdAt: { lt: before }, deliveryAt: null },
        { delivery: "sending", deliveryAt: { lt: before } },
      ],
    },
    data: { delivery: "sending", deliveryAt: now },
  });
  return count === 1;
}

/** The store badges close Support's emails too, for somebody who has never used an app. */
const badgesFor = (ticket: Pick<SupportTicket, "memberId">, email: string) =>
  showAppBadges(ticket.memberId === null ? { email } : { userId: ticket.memberId });

async function deliver(
  actor: SupportActor,
  ticket: SupportTicket,
  item: SupportItem,
  now: Date,
): Promise<ReplyResult> {
  const files = await prisma.supportAttachment.findMany({
    where: { itemId: item.id },
    select: { filename: true, contentType: true, data: true },
    orderBy: { createdAt: "asc" },
  });
  // The address it was written for, whatever the ticket says since.
  const to = item.toAddress ?? ticket.requesterEmail;
  const email = renderSupportReply({
    code: ticketCode(ticket),
    subject: ticket.subject,
    body: item.body,
    locale: ticket.locale,
    now,
    appBadges: await badgesFor(ticket, to),
  });
  const result = await send({
    from: SUPPORT_FROM,
    to,
    ...email,
    headers: threadHeaders(item.messageId, messageIdsOf(item.references)),
    idempotencyKey: replyIdempotencyKey(item.id),
    ...(files.length === 0
      ? {}
      : {
          attachments: files.map((file) => ({
            filename: file.filename,
            contentType: file.contentType,
            content: Buffer.from(file.data).toString("base64"),
          })),
        }),
  });
  const sentAt = new Date();
  await prisma.supportItem.update({
    where: { id: item.id },
    data: {
      delivery: result.sent ? "sent" : FAILED,
      deliveryAt: sentAt,
      ...(result.sent ? { resendId: result.id } : {}),
    },
  });
  if (!result.sent) {
    await recordError({
      source: "api",
      kind: "support_reply_not_sent",
      message: "A reply from Support was saved but could not be emailed.",
      severity: "error",
      context: { ticket: ticketCode(ticket), itemId: item.id },
    });
    return answered(ticket, item, FAILED);
  }
  return answered(ticket, item, "sent", await closeAfterReply(actor, ticket.id, sentAt));
}

/** What became of a reply; the ticket's status is as it is now when sending it changed nothing. */
async function answered(
  ticket: Pick<SupportTicket, "id" | "requesterEmail">,
  item: Pick<SupportItem, "id" | "toAddress">,
  delivery: string,
  after?: { status: TicketStatus; changed: boolean },
): Promise<Extract<ReplyResult, { ok: true }>> {
  return {
    ok: true,
    itemId: item.id,
    delivery,
    recipient: maskAddress(item.toAddress ?? ticket.requesterEmail),
    status: after?.status ?? (await statusNow(ticket.id)),
    statusChanged: after?.changed ?? false,
  };
}

async function statusNow(ticketId: string): Promise<TicketStatus> {
  const row = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: { status: true },
  });
  return statusOf(row?.status ?? "active");
}

/**
 * Send an admin's reply, with the files on their draft. It is written down, and the draft is
 * gone, before the email leaves, so a send that fails or dies loses nothing and can be sent
 * again. Once the email has gone an Active ticket is closed; an Escalated one stays Escalated.
 *
 * `key` (a uuid the console made for this press) becomes the item's id, so the same press sent
 * twice emails once: the second hears what became of the first. When the words have changed in
 * between, it is told that the earlier ones went, and these did not.
 */
export async function sendReply(
  actor: SupportActor,
  ticketId: string,
  body: unknown,
  options: { key?: string; now?: Date; pollMs?: number } = {},
): Promise<ReplyResult> {
  const checked = checkedBody(body);
  if (!checked.ok) return checked;
  const now = options.now ?? new Date();
  type Opened =
    | { ok: true; ticket: SupportTicket; item: SupportItem; earlier: boolean }
    | SupportRefusal;
  const opened = await prisma.$transaction(async (tx): Promise<Opened> => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    if (options.key !== undefined) {
      const item = await tx.supportItem.findUnique({ where: { id: options.key } });
      if (item !== null) {
        if (item.ticketId !== ticketId || item.kind !== "reply") return refusal("invalid");
        if (item.body !== checked.source) return refusal("sent_before");
        return { ok: true, ticket, item, earlier: true };
      }
    }
    if (ticket.spamAt !== null) return refusal("in_spam");
    const items = await tx.supportItem.findMany({
      where: { ticketId, messageId: { not: null } },
      orderBy: { createdAt: "asc" },
    });
    const { references } = replyThreading(parentOf(items));
    const item = await tx.supportItem.create({
      data: {
        ...(options.key === undefined ? {} : { id: options.key }),
        ticketId,
        kind: "reply",
        authorId: actor.id,
        authorName: actor.name,
        body: checked.source,
        messageId: newMessageId(SUPPORT_SENDER),
        references: references.join(" ") || null,
        fromAddress: SUPPORT_SENDER,
        toAddress: ticket.requesterEmail,
        delivery: "sending",
        createdAt: now,
      },
    });
    await moveDraftFiles(tx, actor, ticketId, "reply", item.id);
    await tx.supportTicket.update({ where: { id: ticketId }, data: { lastReplyAt: now } });
    return { ok: true, ticket, item, earlier: false };
  });
  if (!opened.ok) return opened;
  const { ticket, item } = opened;
  if (opened.earlier) {
    const delivery = await settledDelivery(item.id, options.pollMs ?? 250);
    const resend =
      delivery === "sending" &&
      ticket.spamAt === null &&
      (await takeForSending(item.id, now, false));
    if (!resend) return answered(ticket, item, delivery);
  }
  return deliver(actor, ticket, item, now);
}

/** What to tell the admin about a reply, in the words of ./outcomes.ts. */
export function replyDone(result: Extract<ReplyResult, { ok: true }>): SupportDone {
  if (result.delivery === "failed") return "reply_saved_not_sent";
  if (result.delivery === "sending") return "reply_sending";
  return result.status === "escalated" ? "replied_kept" : "replied";
}

/** What became of a reply: its first attempt is given a few seconds to end. */
async function settledDelivery(itemId: string, pollMs: number): Promise<string> {
  for (let tries = 0; ; tries += 1) {
    const item = await prisma.supportItem.findUnique({
      where: { id: itemId },
      select: { delivery: true },
    });
    const delivery = item?.delivery ?? FAILED;
    if (delivery !== "sending" || tries >= 12) return delivery;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

/** Send a failed or interrupted reply again: the same words, files, Message-ID and idempotency key. */
export async function retryReply(
  actor: SupportActor,
  ticketId: string,
  itemId: string,
  options: { now?: Date } = {},
): Promise<ReplyResult> {
  const now = options.now ?? new Date();
  const item = await prisma.supportItem.findFirst({
    where: { id: itemId, ticketId, kind: "reply" },
    include: { ticket: true },
  });
  if (item === null) return refusal("item_not_found");
  if (item.ticket.spamAt !== null) return refusal("in_spam");
  // It went, or two presses at once: the other one is sending it.
  if (!(await takeForSending(itemId, now, true))) return refusal("not_failed");
  return deliver(actor, item.ticket, item, now);
}

export function confirmationIdempotencyKey(ticketId: string): string {
  return `vf:support:confirmation:${ticketId}`;
}

/** Tells the person their request arrived, in their language. Never throws. */
export async function sendConfirmation(
  ticket: SupportTicket,
  memberName: string | null,
  now: Date = new Date(),
): Promise<"sent" | "failed"> {
  try {
    const messageId = newMessageId(SUPPORT_SENDER);
    const item = await prisma.supportItem.create({
      data: {
        ticketId: ticket.id,
        kind: "event",
        eventKind: "confirmation",
        authorName: "Via Fidei Support",
        body: "sent the confirmation",
        messageId,
        fromAddress: SUPPORT_SENDER,
        toAddress: ticket.requesterEmail,
        delivery: "sending",
        // Just after the message it confirms, so it is read after it.
        createdAt: new Date(now.getTime() + 1),
      },
    });
    const result = await send({
      from: SUPPORT_FROM,
      to: ticket.requesterEmail,
      ...renderSupportConfirmation({
        code: ticketCode(ticket),
        locale: ticket.locale,
        memberName,
        now,
        appBadges: await badgesFor(ticket, ticket.requesterEmail),
      }),
      headers: {
        ...threadHeaders(messageId, []),
        "Auto-Submitted": "auto-replied",
        "X-Auto-Response-Suppress": "All",
      },
      idempotencyKey: confirmationIdempotencyKey(ticket.id),
    });
    await prisma.supportItem.update({
      where: { id: item.id },
      data: {
        delivery: result.sent ? "sent" : FAILED,
        deliveryAt: new Date(),
        ...(result.sent ? { resendId: result.id } : {}),
      },
    });
    return result.sent ? "sent" : "failed";
  } catch (error) {
    // Its ticket may have gone with its account in the meantime.
    logger.warn("support.confirmation.failed", {
      ticket: ticketCode(ticket),
      error: error instanceof Error ? error.name : "unknown",
    });
    return "failed";
  }
}

/** The administrator's notice of a new ticket: its number and its page, nothing of what it says. Never throws. */
export async function sendNotice(
  ticket: Pick<SupportTicket, "id" | "number" | "spamNumber">,
): Promise<void> {
  const to = readAdminEmail();
  if (to === null) return;
  const label = ticketLabel(ticket);
  const email = renderAdminEmail({
    subject: `Support request ${label}`,
    heading: `Support request ${label}`,
    intro: "A new support request is waiting in Support.",
    sections: [{ paragraphs: [`${appConfig.canonicalUrl}${ticketHref(ticket)}`] }],
    signoff: "Answer it in Support, not by replying to this email.",
  });
  await send({
    to,
    subject: email.subject,
    textBody: email.textBody,
    htmlBody: email.htmlBody,
    idempotencyKey: `vf:support:notice:${ticket.id}`,
  });
}
