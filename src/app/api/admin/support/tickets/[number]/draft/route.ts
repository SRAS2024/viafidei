import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { isDraftKind } from "@/lib/support/attachments";
import { discardDraft, saveDraft } from "@/lib/support/drafts";
import { answerTicket } from "@/lib/support/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/**
 * This admin's own unsent reply or note: `{ kind: "reply" | "note", action: "save", body }`, or
 * `{ kind, action: "discard" }`, which takes its files with it.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportDraft", async (call, ticket) => {
    const fields = await call.fields();
    const kind = fields?.["kind"];
    if (!isDraftKind(kind)) return call.failed("invalid");
    if (fields?.["action"] === "discard") {
      await discardDraft(call.actor, ticket.id, kind);
      return call.done("draft_discarded");
    }
    if (fields?.["action"] !== "save") return call.failed("invalid");
    const saved = await saveDraft(call.actor, ticket.id, kind, fields["body"] ?? "");
    if (!saved.ok) return call.failed(saved.error);
    return call.done("draft_saved", { data: { draft: saved.draft } });
  });
}
