import { countMemberSignIns } from "../accounts/sign-ins";
import { readExecutionStatus, type ExecutionState } from "../admin-worker/execution-host";
import { prisma } from "../db/client";
import { type GiftTotals, thisMonth, totalsIn } from "../finance/totals";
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
};

export async function readAccountCounts(now: Date = new Date()): Promise<AccountCounts> {
  const from = new Date(now.getTime() - WEEK_MS);
  const [total, newThisWeek, websiteSignIns, appSignIns] = await Promise.all([
    withinTime("accounts.total", prisma.user.count()),
    withinTime("accounts.new", prisma.user.count({ where: { createdAt: { gte: from } } })),
    withinTime(
      "accounts.website_sign_ins",
      countMemberSignIns({ kind: "sign-in", door: "website", from }),
    ),
    withinTime("accounts.app_sign_ins", countMemberSignIns({ kind: "sign-in", door: "app", from })),
  ]);
  return { total, newThisWeek, websiteSignIns, appSignIns };
}

/** Gifts that went through since the first of this month, as Finances counts them. */
export function readMonthGifts(now: Date = new Date()): Promise<GiftTotals | null> {
  return withinTime("donations.month", totalsIn(thisMonth(now)));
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
