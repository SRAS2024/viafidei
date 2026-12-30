import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import type { SupportActor } from "./actor";
import { cleanText, isBlankMarkup, MAX_MARKUP_LENGTH } from "./markup";
import { refusal, type SupportRefusal } from "./outcomes";
import { lockTicket } from "./ticket-lock";

/**
 * Internal notes: written in the ticket's conversation, never emailed, never shown to the
 * person, and never changing the ticket's status.
 *
 * A note is edited or deleted by its author or by the Super Admin, nobody else. Neither takes
 * anything off the record: a deleted note leaves the conversation and stays in the table with
 * who deleted it and when, and an edited note's earlier text is kept as a revision, written in
 * the same transaction as the edit.
 */

/** The text of a note or a reply, checked. */
export function checkedBody(body: unknown): { ok: true; source: string } | SupportRefusal {
  if (typeof body !== "string") return refusal("invalid");
  const source = cleanText(body).trim().toWellFormed();
  if (source.length > MAX_MARKUP_LENGTH) return refusal("too_long");
  if (isBlankMarkup(source)) return refusal("empty");
  return { ok: true, source };
}

export type NoteResult = { ok: true; itemId: string } | SupportRefusal;

/** The files of an admin's draft go onto what it became, and the draft goes. */
export async function moveDraftFiles(
  tx: Prisma.TransactionClient,
  actor: SupportActor,
  ticketId: string,
  kind: "reply" | "note",
  itemId: string,
): Promise<void> {
  const draft = await tx.supportDraft.findUnique({
    where: { ticketId_adminId_kind: { ticketId, adminId: actor.id, kind } },
    select: { id: true },
  });
  if (draft === null) return;
  await tx.supportAttachment.updateMany({
    where: { draftId: draft.id },
    data: { draftId: null, itemId },
  });
  await tx.supportDraft.delete({ where: { id: draft.id } });
}

/**
 * Add a note, with the files on the admin's note draft. `key` (a uuid the console made for this
 * press) becomes the note's id, so the same press sent twice adds one note; when the words have
 * changed in between, it is told that the earlier ones were added, and these were not.
 */
export async function addNote(
  actor: SupportActor,
  ticketId: string,
  body: unknown,
  options: { key?: string; now?: Date } = {},
): Promise<NoteResult> {
  const checked = checkedBody(body);
  if (!checked.ok) return checked;
  const now = options.now ?? new Date();
  return prisma.$transaction(async (tx): Promise<NoteResult> => {
    const ticket = await lockTicket(tx, ticketId);
    if (ticket === null) return refusal("not_found");
    if (options.key !== undefined) {
      const earlier = await tx.supportItem.findUnique({ where: { id: options.key } });
      if (earlier !== null) {
        if (earlier.ticketId !== ticketId || earlier.kind !== "note") return refusal("invalid");
        if (earlier.body !== checked.source) return refusal("sent_before");
        return { ok: true, itemId: earlier.id };
      }
    }
    if (ticket.spamAt !== null) return refusal("in_spam");
    const item = await tx.supportItem.create({
      data: {
        ...(options.key === undefined ? {} : { id: options.key }),
        ticketId,
        kind: "note",
        authorId: actor.id,
        authorName: actor.name,
        body: checked.source,
        createdAt: now,
      },
      select: { id: true },
    });
    await moveDraftFiles(tx, actor, ticketId, "note", item.id);
    await tx.supportTicket.update({ where: { id: ticketId }, data: { updatedAt: now } });
    return { ok: true, itemId: item.id };
  });
}

/** Whether the actor may edit or delete this note: its author, or the Super Admin. */
export function mayChangeNote(
  actor: Pick<SupportActor, "id" | "superAdmin">,
  note: { authorId: string | null },
): boolean {
  return actor.superAdmin || (note.authorId !== null && note.authorId === actor.id);
}

/** The note, held until the transaction ends, or why it may not be changed. */
async function noteToChange(
  tx: Prisma.TransactionClient,
  actor: SupportActor,
  ticketId: string,
  itemId: string,
) {
  const ticket = await lockTicket(tx, ticketId);
  if (ticket === null) return refusal("not_found");
  if (ticket.spamAt !== null) return refusal("in_spam");
  const note = await tx.supportItem.findFirst({ where: { id: itemId, ticketId } });
  if (note === null || note.deletedAt !== null) return refusal("item_not_found");
  if (note.kind !== "note") return refusal("not_a_note");
  if (!mayChangeNote(actor, note)) return refusal("not_yours");
  return { ok: true as const, note };
}

/**
 * Edit a note's text. `was`, when the console sends the text it showed, is compared first, so
 * an edit made from an old page never writes over a newer one.
 */
export async function editNote(
  actor: SupportActor,
  ticketId: string,
  itemId: string,
  body: unknown,
  options: { was?: string; now?: Date } = {},
): Promise<NoteResult> {
  const checked = checkedBody(body);
  if (!checked.ok) return checked;
  const now = options.now ?? new Date();
  return prisma.$transaction(async (tx): Promise<NoteResult> => {
    const found = await noteToChange(tx, actor, ticketId, itemId);
    if (!found.ok) return found;
    const { note } = found;
    if (note.body === checked.source) return { ok: true, itemId };
    if (options.was !== undefined && cleanText(options.was).trim() !== note.body) {
      return refusal("changed");
    }
    await tx.supportItemRevision.create({
      data: {
        itemId,
        body: note.body,
        editedAt: now,
        editedById: actor.id,
        editedByName: actor.name,
      },
    });
    await tx.supportItem.update({
      where: { id: itemId },
      data: { body: checked.source, editedAt: now, editedByName: actor.name },
    });
    return { ok: true, itemId };
  });
}

/** Delete a note: it leaves the conversation, and stays on record. */
export async function deleteNote(
  actor: SupportActor,
  ticketId: string,
  itemId: string,
  now: Date = new Date(),
): Promise<NoteResult> {
  return prisma.$transaction(async (tx): Promise<NoteResult> => {
    const found = await noteToChange(tx, actor, ticketId, itemId);
    if (!found.ok) return found;
    await tx.supportItem.update({
      where: { id: itemId },
      data: { deletedAt: now, deletedByName: actor.name },
    });
    return { ok: true, itemId };
  });
}
