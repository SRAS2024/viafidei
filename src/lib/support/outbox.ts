import crypto from "node:crypto";
import { isIP } from "node:net";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { recordError } from "@/lib/data/error-log";
import { sendCriticalFailureAlert } from "@/lib/email/admin-send";
import { logger } from "@/lib/observability";
import { decryptAtRest, encryptAtRest } from "@/lib/security/crypto";
import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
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
 * files a request once however many times it arrives. A request that has not gone
 * through after MAX_AGE_MS is given up, deleted, recorded in the error log and emailed to
 * the administrator (a Critical Failure email, at most RATE_POLICIES.supportLostAlerts a
 * day), so no message stays here indefinitely and none is lost unseen. An erase is never
 * given up (it holds only an account id, and the Agreement promises it): see
 * queueSupportErase; one that is stuck is emailed to the administrator once per member.
 */

export const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
/**
 * A second erase follows the first this much later, to catch a request that was already
 * on its way to the desk when the account was deleted (it could be filed after the first).
 */
export const ERASE_FOLLOW_UP_MS = 10 * 60_000;
/** An erase still not delivered this long after the deletion is reported (once). */
export const ERASE_OVERDUE_MS = 24 * 60 * 60_000;
/** Marks an erase row whose problem has been reported, so it is reported only once. */
const REPORTED = "reported:";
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
  /**
   * The id to keep and deliver it under, when its sender can hand the same request in again
   * (supportRequestId); without one it gets an id of its own.
   */
  id?: string | null;
};

/**
 * The id of a request an app may send a second time because the first answer never reached
 * it. The app gives each request a `clientId` of its own and repeats it with the same words;
 * the id made from them is then the same, so a request still waiting here is not kept twice,
 * and the desk, which tells a request by its id, answers with the number it gave the first
 * time. Every word is in it: the same `clientId` with changed words is a new request, never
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
  // Written as a UUID (version 8, the one for ids made in a way of one's own), which is what
  // the desk's contract says a request's id is.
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
  | { outcome: "rate"; retryAfterSeconds?: number }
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
  const id = input.id ?? crypto.randomUUID();
  const body = ticketBody(input);
  try {
    await store("ticket", id, body, input.userId);
  } catch (error) {
    if (input.id && isUniqueViolation(error)) {
      // The same request, handed in before, is still here: on its way to the desk, or waiting
      // for it. It is kept once, and this answer says so.
      logger.info("support.request.again", { id });
      return { outcome: "queued" };
    }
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
        ? { outcome: "rate", retryAfterSeconds: answer.retryAfterSeconds }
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
 * Queues the erase of a member's support conversations at the desk, INSIDE the account
 * deletion's own transaction (eraseAccountRecords in src/lib/auth/account.ts), so it
 * commits with the deletion or not at all: a restart right after the deletion, or a
 * failed insert after it, used to lose the erase while the member was told their
 * conversations were gone. Their requests still waiting here are withdrawn, so none
 * reaches the desk after the erase. Two erases are queued: one sent at once after the
 * commit (sendQueuedSupportErase), and one ERASE_FOLLOW_UP_MS later by the drain, for a
 * request that was already on its way. Returns the id of the first.
 */
export async function queueSupportErase(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date = new Date(),
): Promise<string> {
  const id = crypto.randomUUID();
  await tx.supportOutbox.deleteMany({ where: { userId, kind: "ticket" } });
  await tx.supportOutbox.create({
    data: {
      id,
      kind: "erase",
      payload: encryptAtRest(eraseBody(userId)),
      userId,
      // Held for the attempt made right after the commit, so the drain leaves it alone.
      lockedUntil: new Date(now.getTime() + LEASE_MS),
    },
  });
  await tx.supportOutbox.create({
    data: {
      id: crypto.randomUUID(),
      kind: "erase",
      payload: encryptAtRest(eraseBody(userId)),
      userId,
      nextAttemptAt: new Date(now.getTime() + ERASE_FOLLOW_UP_MS),
    },
  });
  return id;
}

/**
 * Sends an erase queued by queueSupportErase, once the deletion has committed. When the
 * desk cannot be reached it waits in the outbox and the drain retries it. Never throws.
 */
export async function sendQueuedSupportErase(
  id: string,
  userId: string,
  options: { config?: DeskConfig | null; fetchImpl?: typeof fetch } = {},
): Promise<{ outcome: "erased" | "queued"; erased?: number }> {
  const config = options.config === undefined ? readDeskConfig() : options.config;
  if (!config) {
    await postpone(id, 0, "not_configured").catch(() => {});
    return { outcome: "queued" };
  }
  const answer = await postToDesk(config, "erase", id, eraseBody(userId), options.fetchImpl);
  if (answer.kind === "accepted") {
    await forget(id).catch(() => {});
    return { outcome: "erased", erased: answer.erased };
  }
  await postpone(id, 1, answer.kind === "later" ? answer.reason : answer.kind).catch(() => {});
  return { outcome: "queued" };
}

/**
 * Erases a member's support conversations at the desk outside an account deletion's
 * transaction: queues the erase in a transaction of its own, then sends it. Never
 * throws; "failed" means it could not even be queued, which is recorded.
 */
export async function eraseSupportConversations(
  userId: string,
  options: { config?: DeskConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<{ outcome: "erased" | "queued" | "failed"; erased?: number }> {
  let id: string;
  try {
    id = await prisma.$transaction((tx) => queueSupportErase(tx, userId, options.now));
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
  return sendQueuedSupportErase(id, userId, options);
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
    const erase = row.kind === "erase";
    let body: string;
    if (erase && row.userId) {
      // An erase's body is only the account id, so it is rebuilt rather than decrypted
      // (the same bytes): a changed server secret cannot strand it.
      body = eraseBody(row.userId);
    } else {
      try {
        body = decryptAtRest(row.payload);
      } catch {
        // Unreadable (the server's secret changed): it can never be sent.
        await giveUp(row, "unreadable");
        report.dropped += 1;
        continue;
      }
    }
    const target = erase ? "erase" : "ticket";
    const answer: DeskAnswer = await postToDesk(config, target, row.id, body, options.fetchImpl);
    if (answer.kind === "accepted") {
      await forget(row.id);
      logger.info("support.outbox.sent", { id: row.id, kind: target, number: answer.number });
      report.sent += 1;
    } else if (erase) {
      // Never given up, however long or whatever the desk says: reported once instead.
      const reason =
        answer.kind === "invalid"
          ? `invalid:${answer.field ?? ""}`
          : answer.kind === "rate"
            ? "rate"
            : answer.reason;
      await keepErase(row, now, reason);
      report.waiting += 1;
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

/**
 * Emails the administrator about a request that will not reach the desk (a Critical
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
 * Whether another of this member's erase rows has already been reported: a deletion
 * writes two (queueSupportErase), and the administrator is told about a member once.
 */
async function eraseAlreadyReported(userId: string, exceptId: string): Promise<boolean> {
  try {
    const reported = await prisma.supportOutbox.count({
      where: {
        kind: "erase",
        userId,
        id: { not: exceptId },
        lastOutcome: { startsWith: REPORTED },
      },
    });
    return reported > 0;
  } catch {
    return false;
  }
}

/**
 * An erase the desk did not take: tried again later, always. The first time it is a day
 * overdue, or the desk refuses it outright, the administrator is emailed (a Critical
 * Failure email, with the account id to erase by hand at the desk) and a critical error is
 * recorded; the row is then marked, so this happens once per member. An email that could
 * not be sent is tried again with the row's next attempt.
 */
async function keepErase(row: OutboxRow, now: Date, reason: string): Promise<void> {
  let reported = row.lastOutcome?.startsWith(REPORTED) ?? false;
  const overdue = now.getTime() - row.createdAt.getTime() > ERASE_OVERDUE_MS;
  const refused = reason.startsWith("invalid");
  if (!reported && (overdue || refused)) {
    if (row.userId && (await eraseAlreadyReported(row.userId, row.id))) {
      reported = true;
    } else {
      const message = refused
        ? "The support desk refuses a request to erase the support conversations of a deleted Via Fidei account (it answers that the request is invalid). Via Fidei keeps the request and sends it again at least once an hour, and never gives it up. Check the support desk's settings, or erase that account's conversations at the desk by hand."
        : "The support conversations of a deleted Via Fidei account have still not been erased at the support desk, a day after the deletion. Via Fidei keeps the request and sends it again at least once an hour, and never gives it up. If the desk stays unreachable, erase that account's conversations at the desk by hand.";
      logger.error("support.erase.overdue", { id: row.id, reason, attempts: row.attempts });
      await recordError({
        source: "scheduler",
        kind: "support_erase_overdue",
        message,
        severity: "critical",
        context: { id: row.id, reason, attempts: row.attempts },
      });
      reported = await emailAdministrator({
        kind: refused
          ? "The support desk refuses to erase a deleted account's conversations"
          : "A deleted account's support conversations are not yet erased",
        message,
        context: {
          "Deleted account id": row.userId ?? "unknown",
          "Deleted at": row.createdAt.toISOString(),
          "The desk's last answer": reason,
          "Attempts so far": String(row.attempts + 1),
        },
      });
    }
  }
  await postpone(row.id, row.attempts + 1, `${reported ? REPORTED : ""}${reason}`);
}

/** Why a request was given up, in words for the administrator. */
function givenUpWords(reason: string): string {
  if (reason === "too_old") return "it could not reach the support desk for 30 days";
  if (reason === "unreadable") {
    return "it could no longer be read after the server's secret key changed";
  }
  return "the support desk refused it as invalid";
}

/**
 * A request the desk will never take: deleted, recorded in the error log, and emailed to
 * the administrator. Its content is never copied anywhere. Emails about lost requests
 * share a daily allowance (RATE_POLICIES.supportLostAlerts), so a burst (a changed secret
 * strands every waiting request at once) cannot flood the inbox; an erase is always mailed.
 */
async function giveUp(row: OutboxRow, reason: string): Promise<void> {
  await forget(row.id);
  logger.error("support.outbox.given_up", { id: row.id, kind: row.kind, reason });
  const erase = row.kind === "erase";
  const message = erase
    ? `A request to erase a deleted account's support conversations never reached the support desk: ${givenUpWords(reason)}. Erase that account's conversations at the desk by hand.`
    : `A support request was removed without reaching the support desk: ${givenUpWords(reason)}. The person who sent it was told it was received, so they may still be waiting for an answer.`;
  await recordError({
    source: "scheduler",
    kind: "support_request_not_delivered",
    message,
    severity: "error",
    context: { id: row.id, kind: row.kind, reason, attempts: row.attempts },
  });
  if (erase) {
    await emailAdministrator({
      kind: "A support erase never reached the desk",
      message,
      context: {
        "Deleted account id": row.userId ?? "unknown",
        "Deleted at": row.createdAt.toISOString(),
        Reason: reason,
        Attempts: String(row.attempts),
      },
    });
    return;
  }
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
