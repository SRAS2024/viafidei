import type { Prisma, PrismaClient } from "@prisma/client";
import { DESK_NAME } from "./actor";
import { requestClaimId } from "./intake";
import { ticketLabel } from "./labels";
import { takeSpamNumber, takeTicketNumber } from "./numbers";

/**
 * Copies Via Fidei's tickets out of the Averentium Console's database into this one, and opens
 * the desk (./desk.ts). Used once, by scripts/support/import-console-tickets.ts.
 *
 * A ticket keeps its id, number, times and whole conversation, and each email its Message-ID,
 * so an answer to one sent before the copy still joins its ticket. The count goes on from the
 * console's. The console's database is only read.
 *
 * Safe to run again: what is here already is left alone, except that anything that has arrived
 * in the console since (an answer to an old email, before its mail room was switched) is added.
 * A ticket of a member whose account has been deleted here is never copied.
 */

type SourceTicket = {
  id: string;
  number: number | null;
  status: string;
  channel: string;
  subject: string;
  requesterName: string;
  requesterEmail: string;
  locale: string;
  memberId: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastCustomerAt: Date;
  lastReplyAt: Date | null;
  closedAt: Date | null;
  spamAt: Date | null;
  spamNumber: number | null;
};

type SourceItem = {
  id: string;
  ticketId: string;
  kind: string;
  eventKind: string | null;
  authorName: string;
  body: string;
  messageId: string | null;
  references: string | null;
  sentMessageId: string | null;
  toAddress: string | null;
  delivery: string | null;
  deliveryAt: Date | null;
  resendId: string | null;
  createdAt: Date;
};

type SourceBlock = {
  ticketId: string;
  kind: string;
  value: string;
  blockedAt: Date;
  blockedBy: string;
};
type SourceClaim = { id: string; receivedAt: Date; processedAt: Date; outcome: string | null };

export type ConsoleData = {
  tickets: SourceTicket[];
  items: SourceItem[];
  blocks: SourceBlock[];
  freed: Array<{ number: number; freedAt: Date }>;
  claims: SourceClaim[];
  /** The last number the console gave out. */
  lastNumber: number;
};

/** Reads everything in one snapshot, and changes nothing there. */
export async function readConsole(source: PrismaClient): Promise<ConsoleData> {
  return source.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const tickets = await tx.$queryRaw<SourceTicket[]>`
        SELECT "id", "number", "status", "channel", "subject",
          "requester_name" AS "requesterName", "requester_email" AS "requesterEmail", "locale",
          "external_account_id" AS "memberId", "created_at" AS "createdAt",
          "updated_at" AS "updatedAt", "last_customer_at" AS "lastCustomerAt",
          "last_reply_at" AS "lastReplyAt", "closed_at" AS "closedAt",
          "spam_at" AS "spamAt", "spam_number" AS "spamNumber"
        FROM "support_tickets" WHERE "product" = 'viafidei' ORDER BY "created_at", "id"`;
      const items = await tx.$queryRaw<SourceItem[]>`
        SELECT i."id", i."ticket_id" AS "ticketId", i."kind", i."event_kind" AS "eventKind",
          i."author_name" AS "authorName", i."body", i."message_id" AS "messageId",
          i."references", i."sent_message_id" AS "sentMessageId", i."to_address" AS "toAddress",
          i."delivery", i."delivery_at" AS "deliveryAt", i."resend_id" AS "resendId",
          i."created_at" AS "createdAt"
        FROM "support_items" i JOIN "support_tickets" t ON t."id" = i."ticket_id"
        WHERE t."product" = 'viafidei' ORDER BY i."created_at", i."id"`;
      const blocks = await tx.$queryRaw<SourceBlock[]>`
        SELECT "ticket_id" AS "ticketId", "kind", "value", "blocked_at" AS "blockedAt",
          "blocked_by" AS "blockedBy"
        FROM "blocked_contacts" WHERE "product" = 'viafidei'`;
      const freed = await tx.$queryRaw<ConsoleData["freed"]>`
        SELECT "number", "freed_at" AS "freedAt"
        FROM "freed_ticket_numbers" WHERE "product" = 'viafidei'`;
      const claims = await tx.$queryRaw<SourceClaim[]>`
        SELECT "id", "received_at" AS "receivedAt", "processed_at" AS "processedAt", "outcome"
        FROM "webhook_claims" WHERE "id" LIKE 'viafidei:%' AND "processed_at" IS NOT NULL`;
      const sequence = await tx.$queryRaw<Array<{ last: number }>>`
        SELECT (CASE WHEN "is_called" THEN "last_value" ELSE 0 END)::int AS "last"
        FROM "support_tickets_number_seq"`;
      return { tickets, items, blocks, freed, claims, lastNumber: sequence[0]?.last ?? 0 };
    },
    { isolationLevel: "RepeatableRead", maxWait: 20_000, timeout: 60_000 },
  );
}

export type ImportReport = {
  /** Via Fidei tickets in the console. */
  found: number;
  copied: number;
  /** Of those, the ones in Spam. */
  copiedInSpam: number;
  alreadyHere: number;
  /** Left where they are: the member's account has been deleted. */
  accountDeleted: number;
  /** Their number was another ticket's here already, so they got a new one. */
  renumbered: number;
  items: number;
  /** New messages for tickets that were here already. */
  lateItems: number;
  blocks: number;
  freedNumbers: number;
  requestsRemembered: number;
  deskOpened: boolean;
};

/** Everything the copy would do, from what is in both databases now. */
async function plan(db: PrismaClient | Prisma.TransactionClient, data: ConsoleData) {
  const ids = data.tickets.map((ticket) => ticket.id);
  const here = await db.supportTicket.findMany({
    where: { id: { in: ids } },
    select: { id: true, updatedAt: true },
  });
  const local = new Map(here.map((row) => [row.id, row.updatedAt] as const));
  const memberIds = data.tickets.flatMap((t) => (t.memberId === null ? [] : [t.memberId]));
  const members = await db.user.findMany({
    where: { id: { in: memberIds } },
    select: { id: true },
  });
  const known = new Set(members.map((member) => member.id));
  const gone = (t: SourceTicket) => t.memberId !== null && !known.has(t.memberId);

  const kept = data.tickets.filter((ticket) => !gone(ticket));
  const fresh = kept.filter((ticket) => !local.has(ticket.id));
  const numbers = fresh.flatMap((t) => (t.number === null ? [] : [t.number]));
  const spamNumbers = fresh.flatMap((t) => (t.spamNumber === null ? [] : [t.spamNumber]));
  const taken = await db.supportTicket.findMany({
    where: { OR: [{ number: { in: numbers } }, { spamNumber: { in: spamNumbers } }] },
    select: { number: true, spamNumber: true },
  });
  const takenNumbers = new Set(taken.map((row) => row.number));
  const takenSpam = new Set(taken.map((row) => row.spamNumber));
  const clashes = (t: SourceTicket) =>
    t.spamAt === null ? takenNumbers.has(t.number) : takenSpam.has(t.spamNumber);

  const keptIds = new Set(kept.map((ticket) => ticket.id));
  const itemsHere = await db.supportItem.findMany({
    where: { id: { in: data.items.map((item) => item.id) } },
    select: { id: true },
  });
  const itemIds = new Set(itemsHere.map((item) => item.id));
  const items = data.items.filter((item) => keptIds.has(item.ticketId) && !itemIds.has(item.id));
  const freshIds = new Set(fresh.map((ticket) => ticket.id));
  const claimsHere = await db.supportClaim.findMany({
    where: { id: { in: data.claims.map((claim) => claimIdOf(claim)) } },
    select: { id: true },
  });
  const claimIds = new Set(claimsHere.map((claim) => claim.id));
  const open = (await db.supportDesk.findUnique({ where: { id: "desk" } })) !== null;
  const numbersHere = await db.supportTicket.findMany({
    where: { number: { in: data.freed.map((row) => row.number) } },
    select: { number: true },
  });
  const inUse = new Set(numbersHere.map((row) => row.number));

  return {
    accountDeleted: data.tickets.length - kept.length,
    alreadyHere: kept.length - fresh.length,
    local,
    kept,
    fresh,
    freshIds,
    clashes,
    items,
    blocks: data.blocks.filter((block) => freshIds.has(block.ticketId)),
    claims: data.claims.filter((claim) => !claimIds.has(claimIdOf(claim))),
    open,
    // Only with the first copy: afterwards the free numbers are this desk's to give out.
    freed: open ? [] : data.freed.filter((row) => !inUse.has(row.number)),
  };
}

type Plan = Awaited<ReturnType<typeof plan>>;

const claimIdOf = (claim: SourceClaim) => requestClaimId(claim.id.slice("viafidei:".length));

function reportOf(data: ConsoleData, todo: Plan): ImportReport {
  return {
    found: data.tickets.length,
    copied: todo.fresh.length,
    copiedInSpam: todo.fresh.filter((ticket) => ticket.spamAt !== null).length,
    alreadyHere: todo.alreadyHere,
    accountDeleted: todo.accountDeleted,
    renumbered: todo.fresh.filter(todo.clashes).length,
    items: todo.items.filter((item) => todo.freshIds.has(item.ticketId)).length,
    lateItems: todo.items.filter((item) => !todo.freshIds.has(item.ticketId)).length,
    blocks: todo.blocks.length,
    freedNumbers: todo.freed.length,
    requestsRemembered: todo.claims.length,
    deskOpened: !todo.open,
  };
}

/** The console wrote what happened as a sentence; here it stays one ("said"). */
function itemData(item: SourceItem): Prisma.SupportItemCreateManyInput {
  const { eventKind, ...rest } = item;
  if (item.kind !== "event") return { ...rest, eventKind: null };
  if (eventKind === "confirmation") return { ...rest, eventKind };
  return { ...rest, eventKind: "said", eventTo: item.body };
}

/** What would be copied. Changes nothing. */
export async function previewImport(db: PrismaClient, data: ConsoleData): Promise<ImportReport> {
  return reportOf(data, await plan(db, data));
}

/** Copies, and opens the desk, all or nothing. */
export async function applyImport(db: PrismaClient, data: ConsoleData): Promise<ImportReport> {
  return db.$transaction(
    async (tx) => {
      // One copy at a time.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('support-import', 0))`;
      const todo = await plan(tx, data);
      const report = reportOf(data, todo);

      // First, so that every number taken from here on is one the console never gave out.
      await tx.$executeRaw`
        SELECT setval('"SupportTicket_number_seq"', GREATEST(1,
          ${data.lastNumber}::int,
          (SELECT COALESCE(MAX("number"), 0) FROM "SupportTicket"),
          (SELECT CASE WHEN "is_called" THEN "last_value" ELSE 0 END FROM "SupportTicket_number_seq")
        ), GREATEST(${data.lastNumber}::int,
          (SELECT COALESCE(MAX("number"), 0) FROM "SupportTicket"),
          (SELECT CASE WHEN "is_called" THEN "last_value" ELSE 0 END FROM "SupportTicket_number_seq")
        ) > 0)`;
      const lastSpam = Math.max(0, ...data.tickets.map((ticket) => ticket.spamNumber ?? 0));
      await tx.$executeRaw`
        SELECT setval('"SupportTicket_spamNumber_seq"', GREATEST(1, ${lastSpam}::int,
          (SELECT CASE WHEN "is_called" THEN "last_value" ELSE 0 END FROM "SupportTicket_spamNumber_seq")
        ), GREATEST(${lastSpam}::int,
          (SELECT CASE WHEN "is_called" THEN "last_value" ELSE 0 END FROM "SupportTicket_spamNumber_seq")
        ) > 0)`;

      const newNumbers = new Map<number, number>();
      for (const ticket of todo.fresh) {
        const clash = todo.clashes(ticket);
        const numbers = !clash
          ? { number: ticket.number, spamNumber: ticket.spamNumber }
          : ticket.spamAt === null
            ? { number: await takeTicketNumber(tx), spamNumber: null }
            : { number: null, spamNumber: await takeSpamNumber(tx) };
        await tx.supportTicket.create({ data: { ...ticket, ...numbers } });
        if (!clash) continue;
        if (ticket.number !== null && numbers.number !== null) {
          newNumbers.set(ticket.number, numbers.number);
        }
        await tx.supportItem.create({
          data: {
            ticketId: ticket.id,
            kind: "event",
            eventKind: "said",
            eventTo: `gave the ticket the number ${ticketLabel(numbers)}; it was ${ticketLabel(ticket)} in the old console`,
            authorName: DESK_NAME,
          },
        });
      }
      await tx.supportItem.createMany({ data: todo.items.map(itemData), skipDuplicates: true });

      // Something happened to it in the console after the last copy.
      const late = new Set(
        todo.items.filter((item) => !todo.freshIds.has(item.ticketId)).map((item) => item.ticketId),
      );
      for (const ticket of todo.kept) {
        if (!late.has(ticket.id)) continue;
        const row = await tx.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } });
        const latest = <T extends Date | null>(a: T, b: T): T => (b && (!a || b > a) ? b : a);
        const newer = ticket.updatedAt > row.updatedAt && row.spamAt === null;
        await tx.supportTicket.update({
          where: { id: ticket.id },
          data: {
            lastCustomerAt: latest(row.lastCustomerAt, ticket.lastCustomerAt),
            lastReplyAt: latest(row.lastReplyAt, ticket.lastReplyAt),
            updatedAt: latest(row.updatedAt, ticket.updatedAt),
            ...(newer ? { status: ticket.status, closedAt: ticket.closedAt } : {}),
          },
        });
      }

      await tx.supportBlockedContact.createMany({ data: todo.blocks, skipDuplicates: true });
      await tx.supportFreedNumber.createMany({ data: todo.freed, skipDuplicates: true });
      await tx.supportClaim.createMany({
        data: todo.claims.map((claim) => {
          const filed = /^filed:(\d{1,9})$/.exec(claim.outcome ?? "");
          const number = filed === null ? null : Number(filed[1]);
          return {
            id: claimIdOf(claim),
            type: "request",
            receivedAt: claim.receivedAt,
            claimedAt: claim.receivedAt,
            processedAt: claim.processedAt,
            outcome: number === null ? claim.outcome : `filed:${newNumbers.get(number) ?? number}`,
          };
        }),
        skipDuplicates: true,
      });
      await tx.supportDesk.createMany({ data: [{ id: "desk" }], skipDuplicates: true });
      return report;
    },
    { maxWait: 20_000, timeout: 120_000 },
  );
}
