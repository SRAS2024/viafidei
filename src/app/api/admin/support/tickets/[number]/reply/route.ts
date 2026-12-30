import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket, requestKey } from "@/lib/support/http";
import { replyDone, sendReply } from "@/lib/support/outgoing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/**
 * Send a reply: `{ body, requestKey }`, `body` in the desk's markup, with the files on this
 * admin's reply draft. An Active ticket closes once the email has gone, an Escalated one stays.
 * `requestKey` is a new uuid for each press of Send, so a press that arrives twice emails once.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const fields = await call.fields();
    const press = fields === null ? null : requestKey(req, fields);
    if (fields === null || !press?.ok) return call.failed("invalid");
    const result = await sendReply(call.actor, ticket.id, fields["body"], { key: press.key });
    if (!result.ok) return call.failed(result.error);
    const { itemId, delivery, recipient, status, statusChanged } = result;
    await call.record("support.reply.send", ticket.id, {
      ticket: ticket.code,
      itemId,
      delivery,
      status,
    });
    return call.done(replyDone(result), {
      data: { itemId, delivery, recipient, status, statusChanged },
    });
  });
}
