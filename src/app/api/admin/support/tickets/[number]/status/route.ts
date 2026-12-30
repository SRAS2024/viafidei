import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket } from "@/lib/support/http";
import { isTicketStatus, STATUS_LABEL } from "@/lib/support/status";
import { changeStatus } from "@/lib/support/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/** Set the status: `{ status: "active" | "escalated" | "closed" }`. */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const to = (await call.fields())?.["status"];
    if (!isTicketStatus(to)) return call.failed("invalid");
    const result = await changeStatus(call.actor, ticket.id, to);
    if (!result.ok) return call.failed(result.error);
    if (!result.changed) return call.done("unchanged", { data: { status: to } });
    await call.record("support.status", ticket.id, {
      ticket: ticket.code,
      from: result.from,
      to: result.to,
    });
    return call.done("status", {
      message: `Status changed to ${STATUS_LABEL[to]}.`,
      data: { status: to },
    });
  });
}
