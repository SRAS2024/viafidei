import type { FinanceAuditEvent, Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "@/lib/db/client";
import { pageWindow, type PageWindow } from "@/lib/support/pagination";

/**
 * The finance audit log: what an admin did with money, or asked to. Rows are only ever added
 * (the database refuses anything else, migration 0204). Unlike the site's general audit trail,
 * a row that cannot be written stops what it was about to record.
 */

export const FINANCE_ACTIONS = {
  "refund.code_sent": "Refund code emailed",
  "refund.code_refused": "Refund code refused",
  "refund.asked": "Refund asked for",
  "refund.done": "Refund accepted by Stripe",
  "refund.failed": "Refund not made",
  "refund.unknown": "No answer from Stripe yet",
  "export.donations": "Donations downloaded",
  "export.report": "Report downloaded",
} as const;

export type FinanceAction = keyof typeof FINANCE_ACTIONS;

export function isFinanceAction(value: unknown): value is FinanceAction {
  return typeof value === "string" && Object.hasOwn(FINANCE_ACTIONS, value);
}

export function actionLabel(action: string): string {
  return isFinanceAction(action) ? FINANCE_ACTIONS[action] : action;
}

/** Who did it. The site itself, when its ten-minute check with Stripe settles a refund. */
export type FinanceActor = { id: string | null; name: string };
export const THE_SITE: FinanceActor = { id: null, name: "The site" };

export type FinanceEvent = {
  action: FinanceAction;
  donationId?: string;
  refundId?: string;
  stripeRefundId?: string | null;
  amountCents?: number;
  reason?: string | null;
  detail?: Prisma.InputJsonObject;
};

export async function recordFinance(
  db: Pick<PrismaClient, "financeAuditEvent">,
  actor: FinanceActor,
  event: FinanceEvent,
): Promise<void> {
  await db.financeAuditEvent.create({
    data: { ...event, adminId: actor.id, adminName: actor.name },
  });
}

export const AUDIT_PER_PAGE = 50;

export async function listFinanceAudit(
  action: FinanceAction | null,
  page: number,
): Promise<{ events: FinanceAuditEvent[]; pages: PageWindow }> {
  const where = action ? { action } : {};
  const pages = pageWindow(page, await prisma.financeAuditEvent.count({ where }), AUDIT_PER_PAGE);
  const events = await prisma.financeAuditEvent.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: pages.offset,
    take: pages.perPage,
  });
  return { events, pages };
}
