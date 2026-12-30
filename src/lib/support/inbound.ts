import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { readCappedBody } from "@/lib/http/capped-body";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { logger } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { OWN_ADDRESSES } from "./addresses";
import { claimDelivery, finishClaim, releaseClaim } from "./claims";
import { isDeskOpen } from "./desk";
import {
  cleanSubject,
  messageIdOf,
  messageIdsOf,
  normaliseAddress,
  parseMailbox,
  subjectForNewTicket,
} from "./headers";
import { announce } from "./intake";
import { bodyText, isAutomatic, MAX_BODY_INPUT, stripQuoted } from "./mail";
import { cleanText } from "./markup";
import { routeQuietly } from "./routing";
import { signingKeyFrom, verifyDelivery } from "./signatures";
import { isBlocked } from "./spam";
import { addCustomerMessage, fileTicket, type ReceivedFile } from "./tickets";

/**
 * POST /api/support/inbound: an email for Via Fidei's support, handed over by Averentium's
 * mail room. The contract, with test vectors, is docs/support-inbound.md; change both sides
 * together.
 *
 * An answer to one of the desk's emails joins its ticket, by the Message-ID it names; anything
 * else becomes a new one. What a machine sent (an out-of-office note, a bounce, a newsletter),
 * what a sender in Spam writes, and more than a person writes in an hour are taken and dropped,
 * never refused, so the sender learns nothing and the mail room does not try again. No files
 * are kept, only their names.
 */

export const MAX_INBOUND_BYTES = 4 * 1024 * 1024;

const MAX_ADDRESSES = 200;
const MAX_FILES = 50;

const emailSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
    from: z.string(),
    to: z.array(z.string()),
    cc: z.array(z.string()),
    subject: z.string(),
    text: z.string(),
    html: z.string(),
    headers: z.record(z.string(), z.string()),
    messageId: z.string().nullable(),
    attachments: z.array(
      z.object({ name: z.string(), type: z.string(), size: z.number().nonnegative() }).strict(),
    ),
  })
  .strict();

const bodySchema = z.object({ v: z.literal(1), email: emailSchema }).strict();

export type InboundEmail = z.infer<typeof emailSchema>;

export type InboundOutcome =
  | "filed"
  | "answer_added"
  | "duplicate"
  | "automatic"
  | "own"
  | "no_sender"
  | "dropped_blocked"
  | "rate_sender"
  | "rate_all";

export function mailroomKeys(env: NodeJS.ProcessEnv = process.env): Buffer[] {
  return [env.MAILROOM_SECRET, env.MAILROOM_SECRET_PREVIOUS]
    .map((secret) => signingKeyFrom(secret))
    .filter((key): key is Buffer => key !== null);
}

function headerMap(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (/^[A-Za-z0-9-]{1,80}$/.test(name)) out[name.toLowerCase()] = value.slice(0, 20_000);
  }
  return out;
}

const oneLine = (value: string, max: number) =>
  cleanText(value).replace(/\s+/g, " ").trim().slice(0, max).toWellFormed();

function receivedFiles(email: InboundEmail): ReceivedFile[] {
  return email.attachments.slice(0, MAX_FILES).map((file) => ({
    name: oneLine(file.name, 200) || "A file with no name",
    type: oneLine(file.type, 100),
    size: Math.min(Math.round(file.size), Number.MAX_SAFE_INTEGER),
  }));
}

/** The ticket one of these ids is an email of the desk's on, newest first. */
async function ticketAnswered(ids: readonly string[]) {
  if (ids.length === 0) return null;
  const item = await prisma.supportItem.findFirst({
    where: {
      AND: [
        { OR: [{ kind: "reply" }, { kind: "event", eventKind: "confirmation" }] },
        { OR: [{ messageId: { in: [...ids] } }, { sentMessageId: { in: [...ids] } }] },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { ticket: { select: { id: true, memberId: true } } },
  });
  return item?.ticket ?? null;
}

/**
 * The ticket whose number the subject carries ("Re: A question [#V12]"), for an answer that names
 * no email of the desk's because a mail service put a Message-ID of its own on it. Only when it
 * comes from the ticket's own address: a number is easy to guess, and may be another ticket's by
 * now (a move to Spam sets it free).
 */
async function ticketNamed(subject: string, address: string) {
  const match = /(?:^|[^\p{L}\p{N}])#V(\d{1,9})(?![\p{L}\p{N}])/iu.exec(subject.slice(0, 1_000));
  if (match === null) return null;
  const ticket = await prisma.supportTicket.findUnique({
    where: { number: Number(match[1]) },
    select: { id: true, memberId: true, requesterEmail: true },
  });
  return ticket !== null && normaliseAddress(ticket.requesterEmail) === address ? ticket : null;
}

/** The language of the member whose address it is, if one's: a new ticket's emails are written in it. */
async function localeOfAddress(address: string): Promise<string> {
  const member = await prisma.user.findFirst({
    where: { email: address },
    select: { language: true },
  });
  return isSupportedLocale(member?.language) ? member.language : "en";
}

/** Files one received email. Throws when it could not be, and then nothing of it was kept. */
export async function fileEmail(email: InboundEmail, now: Date): Promise<InboundOutcome> {
  const from = parseMailbox(email.from.slice(0, 2_000));
  if (from === null) return "no_sender";
  if (OWN_ADDRESSES.includes(from.address)) return "own";
  const headers = headerMap(email.headers);
  if (isAutomatic(headers, from.address)) return "automatic";

  const named = `${headers["references"] ?? ""} ${headers["in-reply-to"] ?? ""}`;
  const ticket =
    (await ticketAnswered(
      messageIdsOf(`${headers["in-reply-to"] ?? ""} ${headers["references"] ?? ""}`),
    )) ?? (await ticketNamed(email.subject, from.address));
  if (await isBlocked({ email: from.address, member: ticket?.memberId ?? null })) {
    return "dropped_blocked";
  }
  const sender = await rateLimit(
    `support-inbound:${from.address}`,
    RATE_POLICIES.supportInboundSender,
  );
  if (!sender.ok) return "rate_sender";

  const body =
    stripQuoted(
      bodyText({
        text: email.text.slice(0, MAX_BODY_INPUT),
        html: email.html.slice(0, MAX_BODY_INPUT),
      }),
    ).trim() || "(The email had no text.)";
  const messageId = messageIdOf(email.messageId ?? headers["message-id"] ?? null);
  const references = messageIdsOf(named).join(" ") || null;
  const files = receivedFiles(email);

  if (ticket !== null) {
    const added = await addCustomerMessage(ticket.id, {
      authorName: from.name || from.address,
      fromAddress: from.address,
      body,
      messageId,
      references,
      receivedFiles: files,
      now,
    });
    if (added.outcome === "duplicate") return "duplicate";
    if (added.outcome === "added") {
      // Dated after the change of status, so it is read after it.
      if (added.reopened) await routeQuietly(ticket.id, new Date(now.getTime() + 2));
      return "answer_added";
    }
    // Its ticket went in this very moment: a new one below.
  }

  const all = await rateLimit("support-inbound-all", RATE_POLICIES.supportInboundAll);
  if (!all.ok) return "rate_all";
  const locale = await localeOfAddress(from.address);
  const filed = await prisma.$transaction(async (tx) => {
    if (messageId !== null) {
      // One at a time for one Message-ID, so a second delivery finds the first.
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${`support-mail:${messageId}`}, 0))`;
      const seen = await tx.supportItem.findFirst({
        where: { messageId, kind: "message" },
        select: { id: true },
      });
      if (seen !== null) return null;
    }
    return fileTicket(tx, {
      channel: "email",
      subject: cleanSubject(subjectForNewTicket(email.subject)) || "(no subject)",
      requesterName: from.name || from.address,
      requesterEmail: from.address,
      body,
      locale,
      // A From header proves nothing, so an email is never a member's, whoever's address it has.
      memberId: null,
      messageId,
      references,
      receivedFiles: files,
      now,
    });
  });
  if (filed === null) return "duplicate";
  // No confirmation: the sender has their own email, and an answer to every stranger's would
  // make the desk write to whatever address a From header names.
  await announce(filed, { confirm: false });
  return "filed";
}

const answer = (status: number, body?: Record<string, unknown>): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(body === undefined ? {} : { "Content-Type": "application/json; charset=utf-8" }),
    },
  });

/** The whole endpoint. `keys` and `nowMs` are for the tests. */
export async function handleInboundEmail(
  request: Request,
  options: { keys?: readonly Buffer[]; nowMs?: number } = {},
): Promise<Response> {
  const keys = options.keys ?? mailroomKeys();
  if (keys.length === 0) return answer(404);
  const raw = await readCappedBody(request, MAX_INBOUND_BYTES).catch(() => Buffer.alloc(0));
  if (raw === null) return answer(413, { error: "too_large" });
  const nowMs = options.nowMs ?? Date.now();
  const verdict = verifyDelivery(keys, request.headers, raw, nowMs);
  if (!verdict.ok) {
    logger.warn("support.inbound.refused", { reason: verdict.reason });
    return answer(401, { error: "unauthorized" });
  }
  let json: unknown = null;
  try {
    json = JSON.parse(raw.toString("utf8"));
  } catch {
    // Refused below.
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    logger.warn("support.inbound.invalid", {
      field: parsed.error.issues[0]?.path.join(".") ?? "",
    });
    return answer(400, { error: "invalid" });
  }
  const email = parsed.data.email;
  email.to = email.to.slice(0, MAX_ADDRESSES);
  email.cc = email.cc.slice(0, MAX_ADDRESSES);

  const now = new Date(nowMs);
  const claimIds = [`mail:${verdict.id}`, `email:${email.id}`];
  const held: string[] = [];
  try {
    if (!(await isDeskOpen())) return answer(503, { error: "not_open" });
    for (const id of claimIds) {
      const claim = await claimDelivery(id, "email", now);
      if (claim === "claimed") {
        held.push(id);
        continue;
      }
      if (claim === "busy") {
        for (const mine of held) await releaseClaim(mine);
        return answer(409, { error: "busy" });
      }
      for (const mine of held) await finishClaim(mine, "duplicate", now);
      return answer(200, { ok: true, outcome: "duplicate" });
    }
    const outcome = await fileEmail(email, now);
    for (const id of held) await finishClaim(id, outcome, now);
    logger.info("support.inbound.filed", { outcome });
    return answer(200, { ok: true, outcome });
  } catch (error) {
    for (const id of held) await releaseClaim(id);
    // Its name alone: a database error's text can quote what somebody wrote.
    logger.error("support.inbound.failed", {
      error: error instanceof Error ? error.name : "unknown",
    });
    return answer(503, { error: "unavailable" });
  }
}
