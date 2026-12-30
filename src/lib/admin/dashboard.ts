import { countMemberSignIns } from "../accounts/sign-ins";
import { readExecutionStatus, type ExecutionState } from "../admin-worker/execution-host";
import { prisma } from "../db/client";
import { listDonations } from "../give/console";
import { withinTime } from "./counts";

/**
 * What the Dashboard counts. Every number is null when it could not be read in time, and the
 * page says "not available" rather than a zero that is not true.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export type AccountCounts = {
  total: number | null;
  newThisWeek: number | null;
  websiteSignIns: number | null;
  appSignIns: number | null;
  /** On hold now. */
  held: number | null;
};

/** Of accounts, members' alone, as All accounts lists them. */
export async function readAccountCounts(now: Date = new Date()): Promise<AccountCounts> {
  const from = new Date(now.getTime() - WEEK_MS);
  const role = "USER";
  const [total, newThisWeek, held, websiteSignIns, appSignIns] = await Promise.all([
    withinTime("accounts.total", prisma.user.count({ where: { role } })),
    withinTime("accounts.new", prisma.user.count({ where: { role, createdAt: { gte: from } } })),
    withinTime("accounts.held", prisma.user.count({ where: { role, heldAt: { not: null } } })),
    withinTime(
      "accounts.website_sign_ins",
      countMemberSignIns({ kind: "sign-in", door: "website", from }),
    ),
    withinTime("accounts.app_sign_ins", countMemberSignIns({ kind: "sign-in", door: "app", from })),
  ]);
  return { total, newThisWeek, websiteSignIns, appSignIns, held };
}

export type MonthGifts = { count: number; giftCents: number; refundedCents: number };

/** Gifts that went through since the first of this month (UTC, as the donations list counts). */
export async function readMonthGifts(now: Date = new Date()): Promise<MonthGifts | null> {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const found = await withinTime(
    "donations.month",
    listDonations({ from, to: null, cursor: null, limit: 1, status: null }),
  );
  if (!found) return null;
  const { succeeded, giftCents, refundedCents } = found.totals;
  return { count: succeeded, giftCents, refundedCents };
}

export type WorkerSummary = {
  state: ExecutionState | null;
  pending: number;
  running: number;
  failed: number;
  qaPending: number;
};

export async function readWorkerSummary(): Promise<WorkerSummary | null> {
  const counts = await withinTime(
    "worker.queue",
    Promise.all([
      prisma.workerBuildJob.count({ where: { status: "pending" } }),
      prisma.workerBuildJob.count({ where: { status: "running" } }),
      prisma.workerBuildJob.count({ where: { status: "failed" } }),
      prisma.checklistItem.count({ where: { approvalStatus: "QA_PENDING" } }),
    ]),
  );
  if (!counts) return null;
  const execution = await withinTime("worker.state", readExecutionStatus(prisma));
  const [pending, running, failed, qaPending] = counts;
  // An unreadable database is not the same as "off", so the state is left unknown.
  return { state: execution?.known ? execution.state : null, pending, running, failed, qaPending };
}

export const WORKER_STATE_WORDS: Record<ExecutionState, string> = {
  LOCAL_ACTIVE: "Running on the Mac",
  LOCAL_DISCONNECTED: "On, but the Mac is not connected",
  OFF: "Off",
  REMOTE_ACTIVE: "Running on a remote computer (manual override)",
};
