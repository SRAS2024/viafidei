import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket } from "@/lib/support/http";
import { assignTicket } from "@/lib/support/routing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/** Give the ticket to an admin by id, `{ assignee: "<id>" }`, or to nobody, `{ assignee: "" }`. */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const id = (await call.fields())?.["assignee"];
    if (id === undefined) return call.failed("invalid");
    const result = await assignTicket(call.actor, ticket.id, id === "" ? null : id);
    if (!result.ok) return call.failed(result.error);
    const { assignee } = result;
    if (!result.changed) return call.done("unchanged", { data: { assignee } });
    await call.record("support.assign", ticket.id, { ticket: ticket.code, assignee });
    return assignee === null
      ? call.done("unassigned", { data: { assignee } })
      : call.done("assigned", {
          message: `Assigned to ${assignee.id === call.actor.id ? "you" : assignee.name}.`,
          data: { assignee },
        });
  });
}
