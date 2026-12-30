import type { SupportItem, SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { ROUTING_ID, type SupportActor } from "./actor";
import { ATTACHMENT_META_SELECT, attachmentMeta, type AttachmentMeta } from "./attachments";
import { maskAddress } from "./headers";
import { ticketHref, ticketLabel, ticketRefParam } from "./labels";
import { parseMarkup, plainTextBlocks, type MarkupBlock } from "./markup";
import { mayChangeNote } from "./notes";
import { STALE_SENDING_MS } from "./outgoing";
import { channelLabel, STATUS_LABEL, statusOf, type TicketStatus } from "./status";
import { ticketWhere, type ReceivedFile } from "./tickets";

/**
 * One ticket as its page shows it (`/admin/support/V12`): the header, the whole conversation
 * oldest first, and who has helped.
 *
 * Everything a person wrote comes back as a tree of blocks (`MarkupBlock`), never as HTML: a
 * person's message as plain paragraphs (nothing in it is read as formatting), a reply or a note
 * parsed from the desk's restricted markup. The page renders the tree with React, which
 * escapes it. A deleted note is not in the conversation.
 *
 * At most `MAX_ITEMS` items are read, the newest, so what came in last is always there;
 * `olderLeftOut` says how many older ones are not.
 */

export type ThreadItemKind = "message" | "reply" | "note" | "event";

export interface ThreadItemView {
  id: string;
  kind: ThreadItemKind;
  at: Date;
  /** The admin's id and name for a reply, note or event; the person's name for a message; the desk's own, with a null key, for what it did by itself. */
  author: { key: string | null; name: string };
  blocks: MarkupBlock[];
  /** The same as it was written. */
  text: string;
  /** For an event: what changed and the names or labels either side. */
  event: { kind: string; from: string | null; to: string | null } | null;
  /** A note's last edit. */
  edited: { at: Date; byName: string | null } | null;
  /** What became of a reply or the confirmation: `sending`, `sent`, `failed`, or on a copied ticket `delivered`, `bounced`, `complained`. */
  delivery: { state: string; at: Date | null } | null;
  /** Where it was sent, masked (`s•••@gmail.com`). */
  recipient: string | null;
  /** The address an emailed message came from. */
  fromAddress: string | null;
  /** The files an admin sent with it. */
  attachments: AttachmentMeta[];
  /** The files the person's email brought: their names, which is all that is kept. */
  receivedFiles: ReceivedFile[];
  /** A note this admin may edit and delete (its author, or the Super Admin). */
  canChange: boolean;
  /** A reply that was not emailed and may be sent again. */
  canRetry: boolean;
}

export interface TicketView {
  id: string;
  /** Null in Spam, where the label is all it is called by. */
  number: number | null;
  /** "#V12", or "#S5" in Spam. */
  label: string;
  href: string;
  spam: { at: Date; byName: string | null } | null;
  subject: string;
  status: TicketStatus;
  statusLabel: string;
  source: string;
  sourceLabel: string;
  locale: string;
  customer: {
    name: string;
    contact: string;
    /** The member it was filed by, signed in; null for a visitor or an email. */
    memberId: string | null;
    /** The member whose account has this address, when the ticket is not theirs for certain. */
    addressMatch: { memberId: string; name: string } | null;
  };
  createdAt: Date;
  lastMessageAt: Date;
  /** When the person last wrote, while the ticket is open; null when it is closed. */
  waitingSince: Date | null;
  escalated: { at: Date; byName: string | null } | null;
  closed: { at: Date; byName: string | null } | null;
  assignee: { key: string; name: string } | null;
  /** The latest assignment: who made it (null when routing did), whether that was the admin looking, and when. */
  assignment: { byName: string | null; automatic: boolean; byYou: boolean; at: Date } | null;
  assignedToYou: boolean;
  items: ThreadItemView[];
  /** How many older items of the conversation are not in `items`; 0 when it is whole. */
  olderLeftOut: number;
  /** The admins who replied or added a note, in the order they first did, by the name they had then. */
  supportingAdmins: Array<{ key: string | null; name: string }>;
}

/** The most items a ticket page draws: the newest ones. */
export const MAX_ITEMS = 1000;

/** The newest message either way, for "last activity". */
export function lastMessageAt(ticket: Pick<SupportTicket, "lastCustomerAt" | "lastReplyAt">): Date {
  const { lastCustomerAt, lastReplyAt } = ticket;
  return lastReplyAt !== null && lastReplyAt > lastCustomerAt ? lastReplyAt : lastCustomerAt;
}

function filesOf(value: SupportItem["receivedFiles"]): ReceivedFile[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((file) => {
    if (file === null || typeof file !== "object" || Array.isArray(file)) return [];
    const { name, type, size } = file;
    return typeof name === "string"
      ? [
          {
            name,
            type: typeof type === "string" ? type : "",
            size: typeof size === "number" ? size : 0,
          },
        ]
      : [];
  });
}

const memberName = (user: { firstName: string; lastName: string }) =>
  `${user.firstName} ${user.lastName}`.replace(/\s+/g, " ").trim();

async function addressMatch(
  ticket: Pick<SupportTicket, "memberId" | "requesterEmail">,
): Promise<{ memberId: string; name: string } | null> {
  if (ticket.memberId !== null) return null;
  const user = await prisma.user.findFirst({
    where: { email: ticket.requesterEmail, role: "USER" },
    select: { id: true, firstName: true, lastName: true },
  });
  return user === null ? null : { memberId: user.id, name: memberName(user) };
}

/** The ticket an address names, for this admin, or null. In Spam it is read like any other, and nothing on it can be changed. */
export async function loadTicket(
  actor: Pick<SupportActor, "id" | "superAdmin">,
  param: string,
  now: Date = new Date(),
): Promise<TicketView | null> {
  const ref = ticketRefParam(param);
  if (ref === null) return null;
  const ticket = await prisma.supportTicket.findUnique({
    where: ticketWhere(ref),
    include: {
      // The newest, read newest first and turned round below.
      items: {
        where: { deletedAt: null },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MAX_ITEMS,
        include: {
          attachments: { select: ATTACHMENT_META_SELECT, orderBy: { createdAt: "asc" } },
        },
      },
      _count: { select: { items: { where: { deletedAt: null } } } },
    },
  });
  if (ticket === null) return null;
  const spam = ticket.spamAt !== null;
  const shown = [...ticket.items].reverse();
  const status = statusOf(ticket.status);
  const stuckBefore = now.getTime() - STALE_SENDING_MS;

  const items = shown.map((item): ThreadItemView => {
    const kind: ThreadItemKind =
      item.kind === "message" || item.kind === "reply" || item.kind === "note"
        ? item.kind
        : "event";
    const emailed = kind === "reply" || item.eventKind === "confirmation";
    return {
      id: item.id,
      kind,
      at: item.createdAt,
      author: { key: item.authorId, name: item.authorName },
      blocks:
        kind === "event"
          ? []
          : kind === "message"
            ? plainTextBlocks(item.body)
            : parseMarkup(item.body),
      text: item.body,
      event:
        kind === "event"
          ? { kind: item.eventKind ?? "said", from: item.eventFrom, to: item.eventTo ?? item.body }
          : null,
      edited: item.editedAt === null ? null : { at: item.editedAt, byName: item.editedByName },
      delivery:
        emailed && item.delivery !== null ? { state: item.delivery, at: item.deliveryAt } : null,
      recipient: emailed && item.toAddress !== null ? maskAddress(item.toAddress) : null,
      fromAddress: kind === "message" ? item.fromAddress : null,
      attachments: item.attachments.map(attachmentMeta),
      receivedFiles: filesOf(item.receivedFiles),
      canChange: !spam && kind === "note" && mayChangeNote(actor, item),
      canRetry:
        !spam &&
        kind === "reply" &&
        (item.delivery === "failed" ||
          (item.delivery === "sending" &&
            (item.deliveryAt ?? item.createdAt).getTime() < stuckBefore)),
    };
  });

  const supporting = new Map<string, { key: string | null; name: string }>();
  for (const item of shown) {
    if (item.kind !== "reply" && item.kind !== "note") continue;
    const id = item.authorId ?? `name:${item.authorName}`;
    if (!supporting.has(id)) supporting.set(id, { key: item.authorId, name: item.authorName });
  }

  const automatic = ticket.assignedById === ROUTING_ID;
  return {
    id: ticket.id,
    number: ticket.number,
    label: ticketLabel(ticket),
    href: ticketHref(ticket),
    spam: ticket.spamAt === null ? null : { at: ticket.spamAt, byName: ticket.spamBy },
    subject: ticket.subject,
    status,
    statusLabel: STATUS_LABEL[status],
    source: ticket.channel,
    sourceLabel: channelLabel(ticket.channel),
    locale: ticket.locale,
    customer: {
      name: ticket.requesterName,
      contact: ticket.requesterEmail,
      memberId: ticket.memberId,
      addressMatch: await addressMatch(ticket),
    },
    createdAt: ticket.createdAt,
    lastMessageAt: lastMessageAt(ticket),
    waitingSince: spam || status === "closed" ? null : ticket.lastCustomerAt,
    escalated:
      status === "escalated" && ticket.escalatedAt !== null
        ? { at: ticket.escalatedAt, byName: ticket.escalatedBy }
        : null,
    closed:
      status === "closed" && ticket.closedAt !== null
        ? { at: ticket.closedAt, byName: ticket.closedBy }
        : null,
    assignee:
      ticket.assigneeId === null
        ? null
        : { key: ticket.assigneeId, name: ticket.assigneeName ?? "An admin" },
    assignment:
      ticket.assigneeId === null || ticket.assignedAt === null
        ? null
        : {
            byName: automatic ? null : ticket.assignedByName,
            automatic,
            byYou: !automatic && ticket.assignedById === actor.id,
            at: ticket.assignedAt,
          },
    assignedToYou: ticket.assigneeId === actor.id,
    items,
    olderLeftOut: Math.max(0, ticket._count.items - shown.length),
    supportingAdmins: [...supporting.values()],
  };
}
