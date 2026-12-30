import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket } from "@/lib/support/http";
import { replyDone, retryReply } from "@/lib/support/outgoing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string; itemId: string }> };

/** Send a reply that could not be emailed again: the same words and files, once. */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const result = await retryReply(call.actor, ticket.id, (await params).itemId);
    if (!result.ok) return call.failed(result.error);
    const { itemId, delivery, recipient, status, statusChanged } = result;
    await call.record("support.reply.retry", ticket.id, {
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
