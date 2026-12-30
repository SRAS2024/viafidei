import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket, requestKey } from "@/lib/support/http";
import { addNote } from "@/lib/support/notes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/** Add an internal note: `{ body, requestKey }`, with the files on this admin's note draft. */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const fields = await call.fields();
    const press = fields === null ? null : requestKey(req, fields);
    if (fields === null || !press?.ok) return call.failed("invalid");
    const result = await addNote(call.actor, ticket.id, fields["body"], { key: press.key });
    if (!result.ok) return call.failed(result.error);
    const { itemId } = result;
    await call.record("support.note.add", ticket.id, { ticket: ticket.code, itemId });
    return call.done("noted", { data: { itemId } });
  });
}
