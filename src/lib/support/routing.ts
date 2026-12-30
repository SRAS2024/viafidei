import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { logger } from "@/lib/observability";
import {
  activeSupportAdmin,
  activeSupportAdmins,
  DESK_NAME,
  ROUTING_ID,
  type SupportActor,
  type SupportAdmin,
} from "./actor";
import { ticketHref, ticketLabel } from "./labels";
import { refusal, type SupportRefusal } from "./outcomes";
import { OPEN_STATUSES, inSpam } from "./status";

/**
 * Who works a ticket: assignment by hand, the Availability switch, and
 * auto-routing.
 *
 * Routing (the owner's rule): a new ticket, and a ticket a customer's reply
 * reopens, goes to an available admin (Availability On) who is an active
 * admin, the one with the fewest open tickets (Active or Escalated) assigned
 * to them, and never to anybody who already has `ROUTING_CAP` — so routing
 * alone never puts more than ten in anybody's Mine. A tie goes to whoever
 * was assigned something least recently. Nobody available, or everybody at
 * ten: the ticket stays unassigned, in the Queue. Assigning by hand has no
 * cap (it is the one way Mine goes past ten).
 *
 * Every count-then-assign runs inside one transaction holding a
 * transaction-scoped advisory lock (`inAssignmentLock`), so two tickets
 * arriving at the same moment cannot both read "nine" for the same admin
 * and both be given to them; manual assignment takes the same lock, so its
 * count and routing's agree.
 */

export const ROUTING_CAP = 10;

export { OPEN_STATUSES } from "./status";

/** 'SUPT': the two-key advisory lock space, apart from every single-key lock. */
const LOCK_NAMESPACE = 0x53555054;
const LOCK_ASSIGNMENT = 1;

export type SupportTx = Prisma.TransactionClient;

export async function inAssignmentLock<T>(run: (tx: SupportTx) => Promise<T>): Promise<T> {
  return await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, ${LOCK_ASSIGNMENT}::int)`;
      return await run(tx);
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

export interface RoutingCandidate {
  id: string;
  name: string;
  /** Open tickets assigned to them, not counting the ticket being routed. */
  open: number;
  lastAssignedAt: Date | null;
}

/**
 * The pure rule: the candidate to give a ticket to, or null — the eligible
 * candidate (under the cap) with the fewest open tickets, a tie going to
 * whoever was assigned something least recently. `prefer` (a reopened
 * ticket's current assignee) only settles a tie: they keep the ticket when
 * they are eligible and have no more open tickets than anybody else, and
 * otherwise it goes to the one with the fewest, as a new ticket would.
 */
export function chooseAssignee(
  candidates: readonly RoutingCandidate[],
  prefer: string | null = null,
  cap: number = ROUTING_CAP,
): RoutingCandidate | null {
  const eligible = candidates.filter((candidate) => candidate.open < cap);
  const sorted = [...eligible].sort((a, b) => {
    if (a.open !== b.open) return a.open - b.open;
    const at = a.lastAssignedAt?.getTime() ?? null;
    const bt = b.lastAssignedAt?.getTime() ?? null;
    if (at !== bt) {
      if (at === null) return -1;
      if (bt === null) return 1;
      return at - bt;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const best = sorted[0] ?? null;
  if (best !== null && prefer !== null) {
    const kept = eligible.find((candidate) => candidate.id === prefer);
    if (kept !== undefined && kept.open === best.open) return kept;
  }
  return best;
}

/** Open tickets per admin key, leaving out `excluding`. */
async function openCounts(
  tx: SupportTx,
  keys: readonly string[],
  excluding: string | null,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (keys.length === 0) return counts;
  const groups = await tx.supportTicket.groupBy({
    by: ["assigneeId"],
    where: {
      assigneeId: { in: [...keys] },
      status: { in: [...OPEN_STATUSES] },
      ...(excluding === null ? {} : { id: { not: excluding } }),
    },
    _count: { _all: true },
  });
  for (const group of groups) {
    if (group.assigneeId !== null) counts.set(group.assigneeId, group._count._all);
  }
  return counts;
}

/** The available, active admins, with what routing weighs. */
async function candidatesFor(tx: SupportTx, excluding: string | null): Promise<RoutingCandidate[]> {
  const admins = await activeSupportAdmins(tx);
  const rows = await tx.supportAvailability.findMany({
    where: { adminId: { in: admins.map((admin) => admin.id) } },
    select: { adminId: true, available: true, lastAssignedAt: true },
  });
  const settings = new Map(rows.map((row) => [row.adminId, row] as const));
  // Nobody has a row until they first change it or are first given a ticket: no row is On.
  const available = admins.filter((admin) => settings.get(admin.id)?.available ?? true);
  const counts = await openCounts(
    tx,
    available.map((admin) => admin.id),
    excluding,
  );
  return available.map((admin) => ({
    id: admin.id,
    name: admin.name,
    open: counts.get(admin.id) ?? 0,
    lastAssignedAt: settings.get(admin.id)?.lastAssignedAt ?? null,
  }));
}

/** Stamp when an admin was last given a ticket (routing's tie-break), creating their row when they have none. */
async function stampAssigned(tx: SupportTx, key: string, now: Date): Promise<void> {
  await tx.supportAvailability.upsert({
    where: { adminId: key },
    create: { adminId: key, lastAssignedAt: now },
    update: { lastAssignedAt: now },
  });
}

export interface RoutingOutcome {
  /** Who has the ticket now, or null (unassigned, in the Queue). */
  assignee: SupportAdmin | null;
  changed: boolean;
}

/**
 * Route one ticket: a new one, or one a customer's reply just reopened. A
 * closed ticket is left alone. It goes to the available, active admin with
 * the fewest open tickets, under the cap — a reopened ticket as a new one
 * would, so it is not left with an admin who has more than somebody else;
 * its current assignee keeps it only when they tie for the fewest — or to
 * nobody, back in the Queue. The change, if any, is an event in the
 * conversation, by the desk.
 */
export async function routeTicket(
  ticketId: string,
  now: Date = new Date(),
): Promise<RoutingOutcome> {
  return await inAssignmentLock(async (tx) => {
    const ticket = await tx.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, status: true, assigneeId: true, assigneeName: true, spamAt: true },
    });
    if (ticket === null || ticket.status === "closed" || inSpam(ticket))
      return { assignee: null, changed: false };

    const candidates = await candidatesFor(tx, ticket.id);
    const chosen = chooseAssignee(candidates, ticket.assigneeId);
    const current = ticket.assigneeId;
    if ((chosen?.id ?? null) === current) {
      return {
        assignee: chosen === null ? null : { id: chosen.id, name: chosen.name },
        changed: false,
      };
    }

    await tx.supportTicket.update({
      where: { id: ticket.id },
      data:
        chosen === null
          ? {
              assigneeId: null,
              assigneeName: null,
              assignedAt: now,
              assignedById: ROUTING_ID,
              assignedByName: DESK_NAME,
            }
          : {
              assigneeId: chosen.id,
              assigneeName: chosen.name,
              assignedAt: now,
              assignedById: ROUTING_ID,
              assignedByName: DESK_NAME,
            },
    });
    if (chosen !== null) await stampAssigned(tx, chosen.id, now);
    await tx.supportItem.create({
      data: {
        ticketId: ticket.id,
        kind: "event",
        authorId: null,
        authorName: DESK_NAME,
        eventKind: chosen === null ? "unassigned" : "assigned",
        eventFrom: ticket.assigneeName,
        eventTo: chosen?.name ?? null,
        createdAt: now,
      },
    });
    return {
      assignee: chosen === null ? null : { id: chosen.id, name: chosen.name },
      changed: true,
    };
  });
}

/** Routing, never in the way: a ticket that could not be routed stays in the Queue, and the reason is logged. */
export async function routeQuietly(
  ticketId: string,
  now: Date = new Date(),
): Promise<RoutingOutcome> {
  try {
    return await routeTicket(ticketId, now);
  } catch (error) {
    logger.error("support.route.failed", {
      ticketId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { assignee: null, changed: false };
  }
}

/**
 * Hand on the open tickets of an admin who can no longer work them — deleted
 * or disabled on Admin Users. Each Active or Escalated ticket still assigned
 * to them is routed again (`routeQuietly`): to the available admin with the
 * fewest open tickets, never past ten, or to nobody, back in the Queue. The
 * change is an event in each ticket's conversation, by the desk; the names
 * already written on its history (who replied, noted, escalated, assigned)
 * stay as they were. Returns how many tickets moved. Never throws past a
 * single ticket: one that cannot be routed stays where it is and is logged.
 */
export async function rerouteTicketsOf(adminId: string, now: Date = new Date()): Promise<number> {
  // Read under the lock: a ticket being given to them at this moment is
  // either given already, and read here, or asked about after they may have none.
  const open = await inAssignmentLock((tx) =>
    tx.supportTicket.findMany({
      where: { assigneeId: adminId, status: { in: [...OPEN_STATUSES] } },
      select: { id: true },
      orderBy: { lastCustomerAt: "asc" },
      take: 1000,
    }),
  );
  let moved = 0;
  for (const ticket of open) {
    const outcome = await routeQuietly(ticket.id, now);
    if (outcome.changed) moved += 1;
  }
  return moved;
}

export type AssignResult =
  | { ok: true; assignee: SupportAdmin | null; changed: boolean; number: number | null }
  | SupportRefusal;

/**
 * Assign a ticket by hand, to an active admin by key, or to nobody (`null`:
 * "Unassigned"). No cap. Recorded on the ticket (by whom, when), as an event
 * in its conversation, and by the route in the audit trail.
 */
export async function assignTicket(
  actor: SupportActor,
  ticketId: string,
  assigneeKey: string | null,
  now: Date = new Date(),
): Promise<AssignResult> {
  return await inAssignmentLock(async (tx) => {
    const ticket = await tx.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, number: true, assigneeId: true, assigneeName: true, spamAt: true },
    });
    if (ticket === null) return refusal("not_found");
    if (inSpam(ticket)) return refusal("in_spam");

    let assignee: SupportAdmin | null = null;
    if (assigneeKey !== null) {
      assignee = await activeSupportAdmin(tx, assigneeKey);
      if (assignee === null) return refusal("not_active_admin");
    }
    if ((assignee?.id ?? null) === ticket.assigneeId) {
      return { ok: true, assignee, changed: false, number: ticket.number };
    }

    await tx.supportTicket.update({
      where: { id: ticket.id },
      data: {
        assigneeId: assignee?.id ?? null,
        assigneeName: assignee?.name ?? null,
        assignedAt: now,
        assignedById: actor.id,
        assignedByName: actor.name,
      },
    });
    if (assignee !== null) await stampAssigned(tx, assignee.id, now);
    await tx.supportItem.create({
      data: {
        ticketId: ticket.id,
        kind: "event",
        authorId: actor.id,
        authorName: actor.name,
        eventKind: assignee === null ? "unassigned" : "assigned",
        eventFrom: ticket.assigneeName,
        eventTo: assignee?.name ?? null,
        createdAt: now,
      },
    });
    return { ok: true, assignee, changed: true, number: ticket.number };
  });
}

/** Whether an admin's Availability is on. No row is On. */
export async function availabilityOf(key: string): Promise<boolean> {
  const row = await prisma.supportAvailability.findUnique({
    where: { adminId: key },
    select: { available: true },
  });
  return row?.available ?? true;
}

/** Turn an admin's own Availability on or off. Returns the new value. */
export async function setAvailability(actor: SupportActor, available: boolean): Promise<boolean> {
  const row = await prisma.supportAvailability.upsert({
    where: { adminId: actor.id },
    create: { adminId: actor.id, available },
    update: { available },
    select: { available: true },
  });
  return row.available;
}

export interface AssignmentNotice {
  ticketId: string;
  /** "#V12". */
  label: string;
  href: string;
  subject: string;
  /** Who assigned it: an admin's name, or null when routing did (`automatic`). */
  assignedByName: string | null;
  automatic: boolean;
  assignedAt: Date;
}

/**
 * The most recent assignment to an admin by somebody else (another admin,
 * or routing), for the notice in Mine ("Assigned to you by Jane Doe, Oct
 * 26, 3:14 PM"), among the tickets that are still theirs; null when they
 * have none. A ticket an admin took for themselves is not news to them, so
 * it is not the notice.
 */
export async function latestAssignmentTo(key: string): Promise<AssignmentNotice | null> {
  const row = await prisma.supportTicket.findFirst({
    where: { assigneeId: key, assignedAt: { not: null }, NOT: { assignedById: key } },
    orderBy: { assignedAt: "desc" },
    select: {
      id: true,
      number: true,
      spamNumber: true,
      subject: true,
      assignedById: true,
      assignedByName: true,
      assignedAt: true,
    },
  });
  if (row === null || row.assignedAt === null) return null;
  const automatic = row.assignedById === ROUTING_ID;
  return {
    ticketId: row.id,
    label: ticketLabel(row),
    href: ticketHref(row),
    subject: row.subject,
    assignedByName: automatic ? null : row.assignedByName,
    automatic,
    assignedAt: row.assignedAt,
  };
}
