import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { SupportActor } from "./actor";
import {
  ATTACHMENT_META_SELECT,
  attachmentMeta,
  type AttachmentMeta,
  type DraftKind,
} from "./attachments";
import { cleanText, MAX_MARKUP_LENGTH } from "./markup";
import { refusal, type SupportRefusal } from "./outcomes";
import { lockTicket } from "./ticket-lock";

/**
 * An admin's unsent reply or note on a ticket: one per ticket, admin and kind, and only ever
 * their own. Sending the reply, or adding the note, moves its files onto what was sent and
 * deletes the draft.
 */

export type DraftView = {
  id: string;
  kind: DraftKind;
  body: string;
  updatedAt: Date;
  attachments: AttachmentMeta[];
};

const DRAFT_SELECT = {
  id: true,
  body: true,
  updatedAt: true,
  attachments: { select: ATTACHMENT_META_SELECT, orderBy: { createdAt: "asc" } },
} satisfies Prisma.SupportDraftSelect;

type Row = Prisma.SupportDraftGetPayload<{ select: typeof DRAFT_SELECT }>;

const view = (kind: DraftKind, row: Row): DraftView => ({
  ...row,
  kind,
  attachments: row.attachments.map(attachmentMeta),
});

const keyOf = (actor: Pick<SupportActor, "id">, ticketId: string, kind: DraftKind) => ({
  ticketId_adminId_kind: { ticketId, adminId: actor.id, kind },
});

export async function loadDraft(
  actor: Pick<SupportActor, "id">,
  ticketId: string,
  kind: DraftKind,
): Promise<DraftView | null> {
  const row = await prisma.supportDraft.findUnique({
    where: keyOf(actor, ticketId, kind),
    select: DRAFT_SELECT,
  });
  return row === null ? null : view(kind, row);
}

export async function saveDraft(
  actor: SupportActor,
  ticketId: string,
  kind: DraftKind,
  body: unknown,
): Promise<{ ok: true; draft: DraftView } | SupportRefusal> {
  if (typeof body !== "string") return refusal("invalid");
  const clean = cleanText(body).toWellFormed();
  if (clean.length > MAX_MARKUP_LENGTH) return refusal("too_long");
  return prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    if (ticket.spamAt !== null) return refusal("in_spam");
    const row = await tx.supportDraft.upsert({
      where: keyOf(actor, ticketId, kind),
      create: { ticketId, adminId: actor.id, kind, body: clean },
      update: { body: clean },
      select: DRAFT_SELECT,
    });
    return { ok: true as const, draft: view(kind, row) };
  });
}

/** Throw a draft away, and the files on it. */
export async function discardDraft(
  actor: SupportActor,
  ticketId: string,
  kind: DraftKind,
): Promise<{ ok: true; discarded: boolean }> {
  const { count } = await prisma.supportDraft.deleteMany({
    where: { ticketId, adminId: actor.id, kind },
  });
  return { ok: true, discarded: count > 0 };
}
