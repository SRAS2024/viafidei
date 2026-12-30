import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { recordError } from "@/lib/data/error-log";
import { sendCriticalFailureAlert } from "@/lib/email/admin-send";
import { logger } from "@/lib/observability";
import { decryptAtRest, encryptAtRest } from "@/lib/security/crypto";
import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { isDeskOpen } from "./desk";
import type { SupportChannel } from "./fields";
import { announce, fileRequest, type SupportRequest } from "./intake";

/**
 * A support request goes straight into the desk (./intake.ts). When it cannot be filed at that
 * moment, because the desk is not open yet (./desk.ts) or the filing failed, it waits here,
 * encrypted, and the person is told it was received; the server files what waits every minute
 * (./outbox-timer) and the cleanup cron does too. A request keeps its id, so it is filed once
 * however often it is tried.
 *
 * What cannot be read any more, or could not be filed for 30 days, is removed, recorded in the
 * error log and emailed to the administrator (at most RATE_POLICIES.supportLostAlerts a day),
 * so no message stays here indefinitely and none is lost unseen.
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
  channel: SupportChannel;
  /**
   * The id to keep and file it under, when its sender can hand the same request in again
   * (supportRequestId); without one it gets an id of its own.
   */
  id?: string | null;
};

/**
 * The id of a request an app may send a second time because the first answer never reached
 * it. The app gives each request a `clientId` of its own and repeats it with the same words;
 * the id made from them is then the same, so a request still waiting here is not kept twice,
 * and one already filed is answered with the number it was given the first time. Every word is in it: the same `clientId` with changed words is a new request, never
 * one that is silently dropped. Keyed, so nobody can work out the id of another person's.
 */
export function supportRequestId(input: {
  clientId: string;
  channel: SupportChannel;
  name: string;
  email: string;
  subject: string;
  message: string;
}): string {
  const bytes = crypto
    .createHmac("sha256", getPurposeKey("security-fingerprint"))
    .update(
      JSON.stringify([
        "support-request",
        input.clientId,
        input.channel,
        input.email.trim().toLowerCase(),
        input.name,
        input.subject,
        input.message,
      ]),
    )
    .digest()
    .subarray(0, 16);
  // Written as a UUID (version 8, the one for ids made in a way of one's own).
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** A waiting request as it is stored, the same words a release before 2026-12-29 wrote. */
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
  });
}

/** A stored request read back, or null when it is not one. */
export function readTicketBody(body: string): Omit<SupportRequest, "id" | "sentAt"> | null {
  let json: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed === null || typeof parsed !== "object") return null;
    json = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const { channel, name, email, subject, message, locale, member } = json;
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof subject !== "string" ||
    typeof message !== "string"
  ) {
    return null;
  }
  const memberId = (member as { id?: unknown } | null | undefined)?.id;
  return {
    name,
    email,
    subject,
    message,
    locale: typeof locale === "string" ? locale : "en",
    memberId: typeof memberId === "string" ? memberId : null,
    channel: channel === "ios" || channel === "android" ? channel : "site",
  };
}

/** Wait before the attempt after `attempts` failures: 1, 2, 4 … minutes, at most an hour. */
export function backoffMs(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, 60_000 * 2 ** Math.max(0, attempts - 1));
}

/** What happened to one request handed in by a person. */
export type SubmitResult =
  | { outcome: "filed"; number: string | null }
  | { outcome: "queued" }
  | { outcome: "server" };

/** Its name and code alone: a database error's text can quote what somebody wrote. */
const errorText = (error: unknown) =>
  error instanceof Error
    ? [error.name, (error as { code?: unknown }).code].filter(Boolean).join(" ")
    : "unknown";

/**
 * Keeps a request for later. The member's row is held while it is written, as in fileRequest,
 * so a deletion of the account at that moment never leaves it behind.
 */
async function keepForLater(
  id: string,
  input: TicketInput,
  reason: string,
): Promise<"kept" | "again" | "member_gone"> {
  try {
    return await prisma.$transaction(async (tx) => {
      if (input.userId !== null) {
        const member = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "User" WHERE "id" = ${input.userId} FOR KEY SHARE`;
        if (member.length === 0) return "member_gone" as const;
      }
      await tx.supportOutbox.create({
        data: {
          id,
          kind: "ticket",
          payload: encryptAtRest(ticketBody(input)),
          userId: input.userId,
          lastOutcome: reason,
        },
      });
      return "kept" as const;
    });
  } catch (error) {
    // The same request, handed in before, is still waiting. It is kept once.
    if (input.id && isUniqueViolation(error)) return "again";
    throw error;
  }
}

/**
 * Files the request, or keeps it to be filed shortly. "queued" means it is stored and will be a
 * ticket; the person is told it was received. "server" means it could not even be stored, so
 * the person is asked to send it again.
 */
export async function submitSupportRequest(input: TicketInput): Promise<SubmitResult> {
  const id = input.id ?? crypto.randomUUID();
  let reason = "not_open";
  try {
    const { userId, id: _own, ...fields } = input;
    const filed = await fileRequest({ ...fields, id, memberId: userId, sentAt: new Date() });
    if (filed.outcome === "member_gone") return { outcome: "server" };
    if (filed.outcome === "filed") {
      logger.info("support.request.filed", { id, number: filed.number });
      if (filed.ticket !== null) await announce(filed.ticket);
      return { outcome: "filed", number: filed.number };
    }
  } catch (error) {
    reason = "failed";
    logger.error("support.request.not_filed", { id, error: errorText(error) });
  }
  try {
    const kept = await keepForLater(id, input, reason);
    if (kept === "member_gone") return { outcome: "server" };
    logger.warn("support.request.queued", { id, reason, again: kept === "again" });
    return { outcome: "queued" };
  } catch (error) {
    logger.error("support.outbox.store_failed", { id, error: errorText(error) });
    return { outcome: "server" };
  }
}

type OutboxRow = {
  id: string;
  kind: string;
  payload: string;
  userId: string | null;
  attempts: number;
  lastOutcome: string | null;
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
    RETURNING "id", "kind", "payload", "userId", "attempts", "lastOutcome", "createdAt"
  `);
}

export type DrainReport = {
  sent: number;
  waiting: number;
  dropped: number;
  skipped?: "not_open";
};

async function forget(id: string): Promise<void> {
  await prisma.supportOutbox.deleteMany({ where: { id } });
}

/** Files what is waiting. Safe to run from several places at once. */
export async function drainSupportOutbox(options: { now?: Date } = {}): Promise<DrainReport> {
  const report: DrainReport = { sent: 0, waiting: 0, dropped: 0 };
  if (!(await isDeskOpen())) return { ...report, skipped: "not_open" };
  const now = options.now ?? new Date();
  const rows = await claimDue(now, DRAIN_BATCH);
  rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const row of rows) {
    if (row.kind === "erase") {
      // Written before 2026-12-29, for a member whose account was deleted then: their tickets
      // may have been copied here since.
      if (row.userId !== null) {
        await prisma.supportTicket.deleteMany({ where: { memberId: row.userId } });
      }
      await forget(row.id);
      report.sent += 1;
      continue;
    }
    let request: ReturnType<typeof readTicketBody> = null;
    try {
      request = readTicketBody(decryptAtRest(row.payload));
    } catch {
      // The server's secret changed.
    }
    if (request === null) {
      await giveUp(row, "unreadable");
      report.dropped += 1;
      continue;
    }
    try {
      const filed = await fileRequest({
        ...request,
        id: row.id,
        memberId: row.userId ?? request.memberId,
        sentAt: row.createdAt,
      });
      if (filed.outcome === "not_open") {
        await postpone(row, now, "not_open");
        report.waiting += 1;
        continue;
      }
      await forget(row.id);
      report.sent += 1;
      if (filed.outcome === "filed") {
        logger.info("support.outbox.filed", { id: row.id, number: filed.number });
        if (filed.ticket !== null) await announce(filed.ticket);
      }
    } catch (error) {
      logger.error("support.outbox.not_filed", { id: row.id, error: errorText(error) });
      if (now.getTime() - row.createdAt.getTime() > MAX_AGE_MS) {
        await giveUp(row, "too_old");
        report.dropped += 1;
      } else {
        await postpone(row, now, "failed");
        report.waiting += 1;
      }
    }
  }
  return report;
}

async function postpone(row: OutboxRow, now: Date, outcome: string): Promise<void> {
  const attempts = row.attempts + 1;
  await prisma.supportOutbox.updateMany({
    where: { id: row.id },
    data: {
      attempts,
      lastOutcome: outcome,
      nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)),
      lockedUntil: null,
    },
  });
}

/**
 * Emails the administrator about a request that will never be a ticket (a Critical
 * Failure email; nothing else sends one for these: the error log is read only in the
 * monthly report). Answers whether the email was handed over, or there is nowhere to send
 * it (no ADMIN_EMAIL or email service on this server): only a failed send is worth trying
 * again. Never throws.
 */
async function emailAdministrator(alert: {
  kind: string;
  message: string;
  context: Record<string, string>;
}): Promise<boolean> {
  try {
    const outcome = await sendCriticalFailureAlert(alert);
    return outcome.ok;
  } catch (error) {
    logger.error("support.outbox.alert_failed", {
      kind: alert.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * A request that will never be a ticket: deleted, recorded in the error log, and emailed to the
 * administrator. Its content is never copied anywhere. The emails share a daily allowance, so
 * a burst (a changed secret strands every waiting request at once) cannot flood the inbox.
 */
async function giveUp(row: OutboxRow, reason: "unreadable" | "too_old"): Promise<void> {
  await forget(row.id);
  logger.error("support.outbox.given_up", { id: row.id, reason });
  const why =
    reason === "too_old"
      ? "it could not be filed for 30 days"
      : "it could no longer be read after the server's secret key changed";
  const message = `A support request was removed without becoming a ticket: ${why}. The person who sent it was told it was received, so they may still be waiting for an answer.`;
  await recordError({
    source: "scheduler",
    kind: "support_request_not_delivered",
    message,
    severity: "error",
    context: { id: row.id, reason, attempts: row.attempts },
  });
  if (!(await mayEmailLostRequest())) return;
  await emailAdministrator({
    kind: "A support request was lost",
    message,
    context: {
      "Member account id": row.userId ?? "none (sent by a visitor)",
      "Sent at": row.createdAt.toISOString(),
      Reason: reason,
      Attempts: String(row.attempts),
      "Emails like this": `at most ${RATE_POLICIES.supportLostAlerts.max} a day; any more are in the error log`,
    },
  });
}

/** Takes one from the daily allowance of lost-request emails; when it cannot say, none. */
async function mayEmailLostRequest(): Promise<boolean> {
  try {
    const allowance = await rateLimit("support-alerts:lost", RATE_POLICIES.supportLostAlerts);
    if (allowance.ok) return true;
  } catch {
    // Fall through: recorded, not mailed.
  }
  logger.warn("support.outbox.lost_alert_withheld", {});
  return false;
}

/** How many are waiting, for the cleanup route's report. */
export async function countSupportOutbox(): Promise<number> {
  return prisma.supportOutbox.count();
}
