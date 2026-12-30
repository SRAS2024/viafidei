import { Prisma, type SupportTicket } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { SupportActor } from "./actor";
import { parseTicketRef, ticketHref, ticketLabel } from "./labels";
import { SUPPORT_LIST_INFO, type SupportList } from "./list-names";
import { cleanText } from "./markup";
import { PAGE_SIZE, pageWindow, type PageWindow } from "./pagination";
import { channelLabel, OPEN_STATUSES, STATUS_LABEL, statusOf, type TicketStatus } from "./status";
import { lastMessageAt } from "./thread";
import { ticketWhere } from "./tickets";

/**
 * Support's lists, the same for every admin:
 *
 * - Queue: every Active ticket, whoever has it, oldest waiting first; no pages.
 * - Mine: every open ticket (Active or Escalated) assigned to me, oldest waiting first; no pages.
 * - Escalated: every Escalated ticket, oldest waiting first; 20 a page.
 * - Closed: most recently closed first; 20 a page.
 * - History: every ticket but the ones in Spam, newest first; 20 a page.
 * - Spam: the latest moved first.
 *
 * A list with no pages still stops at `UNPAGED_LIMIT` rows, so no request can be made to read
 * the whole table; `truncated` says when it did.
 */

export { SUPPORT_LISTS, SUPPORT_LIST_INFO, isSupportList, type SupportList } from "./list-names";

export const UNPAGED_LIMIT = 1000;
export const SPAM_LIMIT = 200;
export const SEARCH_LIMIT = 50;
/** The length of a row's preview, in characters. */
export const PREVIEW_LENGTH = 160;

export interface TicketRow {
  id: string;
  /** "#V12", or "#S2" in Spam. */
  label: string;
  href: string;
  subject: string;
  /** The start of the newest message or reply, on one line. */
  preview: string;
  customerName: string;
  contact: string;
  /** Filed by a signed-in member. */
  member: boolean;
  source: string;
  sourceLabel: string;
  status: TicketStatus;
  /** "Active", "Escalated", "Closed", or "Spam" for one in Spam. */
  statusLabel: string;
  assignee: { key: string; name: string } | null;
  lastActivityAt: Date;
  /** When the person last wrote, while the ticket is open; null when it is closed. */
  waitingSince: Date | null;
  createdAt: Date;
  closedAt: Date | null;
  spamAt: Date | null;
}

export interface TicketListPage {
  list: SupportList;
  rows: TicketRow[];
  /** The page buttons, for a list with pages; null otherwise. */
  window: PageWindow | null;
  total: number;
  truncated: boolean;
}

const ROW_INCLUDE = {
  items: {
    where: { kind: { in: ["message", "reply"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { body: true },
  },
} satisfies Prisma.SupportTicketInclude;

/** One line of text, at most `PREVIEW_LENGTH` characters. */
export function previewOf(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= PREVIEW_LENGTH
    ? line
    : `${line.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…`.toWellFormed();
}

function rowOf(row: SupportTicket & { items: Array<{ body: string }> }): TicketRow {
  const status = statusOf(row.status);
  const spam = row.spamAt !== null;
  return {
    id: row.id,
    label: ticketLabel(row),
    href: ticketHref(row),
    subject: row.subject,
    preview: previewOf(row.items[0]?.body ?? ""),
    customerName: row.requesterName.trim() || row.requesterEmail,
    contact: row.requesterEmail,
    member: row.memberId !== null,
    source: row.channel,
    sourceLabel: channelLabel(row.channel),
    status,
    statusLabel: spam ? "Spam" : STATUS_LABEL[status],
    assignee:
      row.assigneeId === null
        ? null
        : { key: row.assigneeId, name: row.assigneeName ?? "An admin" },
    lastActivityAt: lastMessageAt(row),
    waitingSince: spam || status === "closed" ? null : row.lastCustomerAt,
    createdAt: row.createdAt,
    closedAt: row.closedAt,
    spamAt: row.spamAt,
  };
}

type Me = Pick<SupportActor, "id">;

function whereFor(list: SupportList, actor: Me): Prisma.SupportTicketWhereInput {
  switch (list) {
    case "queue":
      return { status: "active", spamAt: null };
    case "mine":
      return { assigneeId: actor.id, status: { in: [...OPEN_STATUSES] }, spamAt: null };
    case "escalated":
      return { status: "escalated", spamAt: null };
    case "closed":
      return { status: "closed", spamAt: null };
    case "history":
      return { spamAt: null };
  }
}

function orderFor(list: SupportList): Prisma.SupportTicketOrderByWithRelationInput[] {
  switch (list) {
    case "queue":
    case "mine":
    case "escalated":
      return [{ lastCustomerAt: "asc" }, { number: "asc" }];
    case "closed":
      return [{ closedAt: { sort: "desc", nulls: "last" } }, { number: "desc" }];
    // Not by number: the next new ticket takes a number Spam gave back.
    case "history":
      return [{ createdAt: "desc" }, { number: "desc" }];
  }
}

/** One list, for one admin; `page` is read only by the lists with pages (and clamped). */
export async function listTickets(list: SupportList, actor: Me, page = 1): Promise<TicketListPage> {
  const where = whereFor(list, actor);
  const orderBy = orderFor(list);
  if (!SUPPORT_LIST_INFO[list].paginated) {
    const rows = await prisma.supportTicket.findMany({
      where,
      orderBy,
      take: UNPAGED_LIMIT + 1,
      include: ROW_INCLUDE,
    });
    const kept = rows.slice(0, UNPAGED_LIMIT);
    const truncated = rows.length > UNPAGED_LIMIT;
    return { list, rows: kept.map(rowOf), window: null, total: kept.length, truncated };
  }
  const total = await prisma.supportTicket.count({ where });
  const window = pageWindow(page, total, PAGE_SIZE);
  const rows = await prisma.supportTicket.findMany({
    where,
    orderBy,
    skip: window.offset,
    take: PAGE_SIZE,
    include: ROW_INCLUDE,
  });
  return { list, rows: rows.map(rowOf), window, total, truncated: false };
}

/** The tickets in Spam, the latest moved first. `more`: there are older ones. */
export async function listSpam(): Promise<{ rows: TicketRow[]; more: boolean }> {
  const rows = await prisma.supportTicket.findMany({
    where: { spamAt: { not: null } },
    orderBy: [{ spamAt: "desc" }, { spamNumber: "desc" }],
    take: SPAM_LIMIT + 1,
    include: ROW_INCLUDE,
  });
  return { rows: rows.slice(0, SPAM_LIMIT).map(rowOf), more: rows.length > SPAM_LIMIT };
}

/** How many tickets the Queue holds: the number beside Support in the console's sidebar. */
export function queueCount(): Promise<number> {
  return prisma.supportTicket.count({ where: { status: "active", spamAt: null } });
}

/** The counts of the Support sidebar (Queue, Mine, Escalated). */
export async function listCounts(
  actor: Me,
): Promise<{ queue: number; mine: number; escalated: number }> {
  const [queue, mine, escalated] = await Promise.all([
    queueCount(),
    prisma.supportTicket.count({ where: whereFor("mine", actor) }),
    prisma.supportTicket.count({ where: whereFor("escalated", actor) }),
  ]);
  return { queue, mine, escalated };
}

/** Every ticket a member filed, signed in, newest first, for their account's page; one in Spam is there as #S2. */
export async function ticketsForMember(
  memberId: string,
  options: { excluding?: string; limit?: number } = {},
): Promise<TicketRow[]> {
  const rows = await prisma.supportTicket.findMany({
    where: { memberId, ...(options.excluding ? { id: { not: options.excluding } } : {}) },
    orderBy: [{ lastCustomerAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(options.limit ?? 50, 1), 200),
    include: ROW_INCLUDE,
  });
  return rows.map(rowOf);
}

/** What was typed into the search, or null when it is too short or too long to look for. */
export function searchWords(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const words = cleanText(value).replace(/\s+/g, " ").trim().toWellFormed();
  if (words.length > 120) return null;
  return words.length >= 2 || parseTicketRef(words) !== null ? words : null;
}

/** Tickets by name, email address, subject or number, Spam included, the latest activity first. */
export async function searchTickets(words: string): Promise<{ rows: TicketRow[]; more: boolean }> {
  const ref = parseTicketRef(words);
  const contains = { contains: words, mode: "insensitive" } as const;
  const rows = await prisma.supportTicket.findMany({
    where: {
      OR: [
        ...(ref === null ? [] : [ticketWhere(ref) as Prisma.SupportTicketWhereInput]),
        { requesterName: contains },
        { requesterEmail: contains },
        { subject: contains },
      ],
    },
    orderBy: [{ lastCustomerAt: "desc" }, { id: "desc" }],
    take: SEARCH_LIMIT + 1,
    include: ROW_INCLUDE,
  });
  return { rows: rows.slice(0, SEARCH_LIMIT).map(rowOf), more: rows.length > SEARCH_LIMIT };
}
