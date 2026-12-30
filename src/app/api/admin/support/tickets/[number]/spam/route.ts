import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { answerTicket } from "@/lib/support/http";
import { ticketHref } from "@/lib/support/labels";
import { moveToSpam, takeOutOfSpam } from "@/lib/support/spam";
import { movedToSpam, takenOutOfSpam } from "@/lib/support/spam-words";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/**
 * Move the ticket to Spam and block its sender, `{ action: "spam" }`, or take it out again,
 * `{ action: "unspam" }`. Its label changes either way: the answer has the new one, its page,
 * and the sentence that says who is blocked now.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportWrite", async (call, ticket) => {
    const action = (await call.fields())?.["action"];
    if (action !== "spam" && action !== "unspam") return call.failed("invalid");
    const result =
      action === "spam"
        ? await moveToSpam(call.actor, ticket.id)
        : await takeOutOfSpam(call.actor, ticket.id);
    if (!result.ok) return call.failed(result.error);
    const { changed, from, label, who, stillBlocked } = result;
    const href = ticketHref(result.ticket);
    if (changed) {
      await call.record(
        action === "spam" ? "support.spam.move" : "support.spam.release",
        ticket.id,
        {
          from,
          to: label,
        },
      );
    }
    return call.done(action, {
      back: href,
      message:
        action === "spam" ? movedToSpam(label, who) : takenOutOfSpam(label, who, stillBlocked),
      data: { label, href, changed },
    });
  });
}
