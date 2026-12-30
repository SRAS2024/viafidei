import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket, type Fields, type NamedTicket, type SupportCall } from "@/lib/support/http";
import { deleteNote, editNote } from "@/lib/support/notes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string; itemId: string }> };

/** Edit a note: `{ body, was }`, `was` being the text the page showed. Its author or the Super Admin. */
export async function PATCH(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const fields = await call.fields();
    if (fields === null) return call.failed("invalid");
    return edit(call, ticket, (await params).itemId, fields);
  });
}

/** Delete a note. It leaves the conversation and stays on record. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) =>
    remove(call, ticket, (await params).itemId),
  );
}

/** The same two for a plain form: `action=edit` with `body` and `was`, or `action=delete`. */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const { itemId } = await params;
    const fields = await call.fields();
    if (fields?.["action"] === "edit") return edit(call, ticket, itemId, fields);
    if (fields?.["action"] === "delete") return remove(call, ticket, itemId);
    return call.failed("invalid");
  });
}

async function edit(call: SupportCall, ticket: NamedTicket, itemId: string, fields: Fields) {
  const { body, was } = fields;
  const result = await editNote(call.actor, ticket.id, itemId, body, { was });
  if (!result.ok) return call.failed(result.error);
  await call.record("support.note.edit", ticket.id, { ticket: ticket.code, itemId });
  return call.done("note_edited", { data: { itemId } });
}

async function remove(call: SupportCall, ticket: NamedTicket, itemId: string) {
  const result = await deleteNote(call.actor, ticket.id, itemId);
  if (!result.ok) return call.failed(result.error);
  await call.record("support.note.delete", ticket.id, { ticket: ticket.code, itemId });
  return call.done("note_deleted", { data: { itemId } });
}
