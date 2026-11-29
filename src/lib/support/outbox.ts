import crypto from "node:crypto";
import { isIP } from "node:net";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { recordError } from "@/lib/data/error-log";
import { logger } from "@/lib/observability";
import { decryptAtRest, encryptAtRest } from "@/lib/security/crypto";
import { postToDesk, readDeskConfig, type DeskAnswer, type DeskConfig } from "./desk";
import type { SupportChannel } from "./fields";

/**
 * Every support request is written here BEFORE it is sent, then sent at once; when the
 * desk accepts it the row is deleted. So a person is told "received" only once their
 * request is stored, and a desk that is down, or not yet set up, loses nothing: the
 * rows are sent again by drainSupportOutbox, which the server runs every minute
 * (see ./outbox-timer) and the cleanup cron also runs.
 *
 * Retries keep the row's id (the webhook-id) and its body byte for byte, so the desk
 * files a request once however many times it arrives. A row that has not gone through
 * after MAX_AGE_MS is given up, deleted and reported in the error log, so no message
 * stays here indefinitely.
 */

export const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
const LEASE_MS = 2 * 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const DRAIN_BATCH = 20;

export type TicketInput = {
  name: string;
  email: string;
  subject: string;
  message: string;
  locale: string;
  userId: string | null;
  visitorIp: string | null;
  /** The visitor's browser or app as it named itself, for the desk's abuse checks. */
  userAgent?: string | null;
  channel: SupportChannel;
};

/** Help refuses an address that is not one; an unusable value goes as null. */
function deskIp(ip: string | null): string | null {
  return ip && ip.length <= 45 && isIP(ip) !== 0 ? ip : null;
}

function deskUserAgent(userAgent: string | null | undefined): string | null {
  const value = userAgent?.trim();
  return value ? value.slice(0, 512) : null;
}

/**
 * The ticket body exactly as the desk receives it. Help's schema is strict (an unknown
 * key is refused), so these keys and no others: see the contract in docs/support.md,
 * pinned by tests/support/contract.test.ts here and by the same JSON in Help's
 * tests/support-viafidei-contract.test.ts. Change both together.
 */
export function ticketBody(input: TicketInput): string {
  return JSON.stringify({
    v: 1,
    channel: input.channel,
    name: input.name,
    email: input.email,
    subject: input.subject,
    message: input.message,
    locale: input.locale,
    member: input.userId ? { id: input.userId } : null,
    client: { ip: deskIp(input.visitorIp), userAgent: deskUserAgent(input.userAgent) },
  });
}

/** The erase body exactly as the desk receives it (strict, like the ticket body). */
export function eraseBody(userId: string): string {
  return JSON.stringify({ v: 1, member: { id: userId } });
}

/** Wait before the attempt after `attempts` failures: 1, 2, 4 … minutes, at most an hour. */
export function backoffMs(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, 60_000 * 2 ** Math.max(0, attempts - 1));
}

type OutboxKind = "ticket" | "erase";

async function store(kind: OutboxKind, id: string, body: string, userId: string | null) {
  await prisma.supportOutbox.create({
    data: {
      id,
      kind,
      payload: encryptAtRest(body),
      userId,
      // Held for the attempt about to be made, so the minute's drain leaves it alone.
      lockedUntil: new Date(Date.now() + LEASE_MS),
    },
  });
}

async function forget(id: string): Promise<void> {
  await prisma.supportOutbox.deleteMany({ where: { id } });
}

async function postpone(id: string, attempts: number, outcome: string): Promise<void> {
  await prisma.supportOutbox.updateMany({
    where: { id },
    data: {
      attempts,
      lastOutcome: outcome.slice(0, 64),
      nextAttemptAt: new Date(Date.now() + backoffMs(attempts)),
      lockedUntil: null,
    },
  });
}

/** What happened to one request handed in by a person. */
export type SubmitResult =
  | { outcome: "filed"; number: string | null }
  | { outcome: "queued" }
  | { outcome: "invalid"; field: string | null }
  | { outcome: "rate" }
  | { outcome: "server" };

/**
 * Stores the request, then sends it. "queued" means it is stored and will reach the
 * desk later; the person is told it was received. "server" means it could not even be
 * stored, so the person is asked to send it again.
 */
export async function submitSupportRequest(
  input: TicketInput,
  options: { config?: DeskConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<SubmitResult> {
  const id = crypto.randomUUID();
  const body = ticketBody(input);
  try {
    await store("ticket", id, body, input.userId);
  } catch (error) {
    logger.error("support.outbox.store_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { outcome: "server" };
  }

  const config = options.config === undefined ? readDeskConfig() : options.config;
  if (!config) {
    await postpone(id, 0, "not_configured").catch(() => {});
    logger.warn("support.request.queued", { id, reason: "not_configured" });
    return { outcome: "queued" };
  }

  const answer = await postToDesk(config, "ticket", id, body, options.fetchImpl);
  try {
    if (answer.kind === "accepted") {
      await forget(id);
      logger.info("support.request.filed", { id, number: answer.number });
      return { outcome: "filed", number: answer.number };
    }
    if (answer.kind === "invalid" || answer.kind === "rate") {
      // The person is still on the page and is told; nothing is kept.
      await forget(id);
      logger.warn("support.request.refused", { id, reason: answer.kind });
      return answer.kind === "rate"
        ? { outcome: "rate" }
        : { outcome: "invalid", field: answer.field };
    }
    await postpone(id, 1, answer.reason);
  } catch (error) {
    logger.error("support.outbox.update_failed", {
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  logger.warn("support.request.queued", {
    id,
    reason: answer.kind === "later" ? answer.reason : "",
  });
  return { outcome: "queued" };
}

/**
 * Erases a member's support conversations at the desk, for account deletion. Their
 * requests still waiting here are withdrawn first, so none reaches the desk after the
 * erase. When the desk cannot be reached the erase waits here and is retried like a
 * request. Never throws: account deletion must go on whatever the desk says.
 */
export async function eraseSupportConversations(
  userId: string,
  options: { config?: DeskConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<{ outcome: "erased" | "queued" | "failed"; erased?: number }> {
  const id = crypto.randomUUID();
  const body = eraseBody(userId);
  try {
    await prisma.supportOutbox.deleteMany({ where: { userId, kind: "ticket" } });
    await store("erase", id, body, userId);
  } catch (error) {
    logger.error("support.erase.store_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    await recordError({
      source: "api",
      kind: "support_erase_not_stored",
      message: "A member's support conversations could not be queued for erasure.",
      severity: "error",
      context: { userId },
    });
    return { outcome: "failed" };
  }
  const config = options.config === undefined ? readDeskConfig() : options.config;
  if (!config) {
    await postpone(id, 0, "not_configured").catch(() => {});
    return { outcome: "queued" };
  }
  const answer = await postToDesk(config, "erase", id, body, options.fetchImpl);
  if (answer.kind === "accepted") {
    await forget(id).catch(() => {});
    return { outcome: "erased", erased: answer.erased };
  }
  await postpone(id, 1, answer.kind === "later" ? answer.reason : answer.kind).catch(() => {});
  return { outcome: "queued" };
}

type OutboxRow = {
  id: string;
  kind: string;
  payload: string;
  attempts: number;
  createdAt: Date;
};

/**
 * Takes up to `limit` rows that are due and not being sent elsewhere. The columns hold
 * UTC wall-clock times (Prisma writes DateTime that way) and Prisma binds a Date as
 * timestamptz, which Postgres would compare and store in the session's time zone, so
 * every bound time is turned into UTC wall-clock time first (as in pray-along/store).
 * Without that a server whose database session is not on UTC never sends a due row.
 */
async function claimDue(now: Date, limit: number): Promise<OutboxRow[]> {
  const until = new Date(now.getTime() + LEASE_MS);
  const utc = (at: Date) => Prisma.sql`(${at}::timestamptz AT TIME ZONE 'UTC')`;
  return prisma.$queryRaw<OutboxRow[]>(Prisma.sql`
    UPDATE "SupportOutbox" SET "lockedUntil" = ${utc(until)}
    WHERE "id" IN (
      SELECT "id" FROM "SupportOutbox"
      WHERE "nextAttemptAt" <= ${utc(now)}
        AND ("lockedUntil" IS NULL OR "lockedUntil" < ${utc(now)})
      ORDER BY "createdAt"
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "kind", "payload", "attempts", "createdAt"
  `);
}

export type DrainReport = {
  sent: number;
  waiting: number;
  dropped: number;
  skipped?: "not_configured";
};

/** Sends what is waiting. Safe to run from several places at once. */
export async function drainSupportOutbox(
  options: { config?: DeskConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<DrainReport> {
  const report: DrainReport = { sent: 0, waiting: 0, dropped: 0 };
  const config = options.config === undefined ? readDeskConfig() : options.config;
  if (!config) return { ...report, skipped: "not_configured" };
  const now = options.now ?? new Date();
  const rows = await claimDue(now, DRAIN_BATCH);
  // Oldest first, so an erase queued after a member's request is sent after it.
  rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const row of rows) {
    let body: string;
    try {
      body = decryptAtRest(row.payload);
    } catch {
      // Unreadable (the server's secret changed): it can never be sent.
      await giveUp(row, "unreadable");
      report.dropped += 1;
      continue;
    }
    const target = row.kind === "erase" ? "erase" : "ticket";
    const answer: DeskAnswer = await postToDesk(config, target, row.id, body, options.fetchImpl);
    if (answer.kind === "accepted") {
      await forget(row.id);
      logger.info("support.outbox.sent", { id: row.id, kind: target, number: answer.number });
      report.sent += 1;
    } else if (answer.kind === "invalid") {
      // The desk will never take it; nobody is on the page to fix it.
      await giveUp(row, `invalid:${answer.field ?? ""}`);
      report.dropped += 1;
    } else if (now.getTime() - row.createdAt.getTime() > MAX_AGE_MS) {
      await giveUp(row, "too_old");
      report.dropped += 1;
    } else {
      await postpone(row.id, row.attempts + 1, answer.kind === "rate" ? "rate" : answer.reason);
      report.waiting += 1;
    }
  }
  return report;
}

async function giveUp(row: OutboxRow, reason: string): Promise<void> {
  await forget(row.id);
  logger.error("support.outbox.given_up", { id: row.id, kind: row.kind, reason });
  await recordError({
    source: "scheduler",
    kind: "support_request_not_delivered",
    message:
      row.kind === "erase"
        ? "A request to erase a member's support conversations never reached the support desk."
        : "A support request never reached the support desk and was removed.",
    severity: "error",
    context: { id: row.id, kind: row.kind, reason, attempts: row.attempts },
  });
}

/** How many are waiting, for the cleanup route's report. */
export async function countSupportOutbox(): Promise<number> {
  return prisma.supportOutbox.count();
}
