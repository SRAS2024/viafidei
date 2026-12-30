import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import {
  attachmentResponse,
  readAttachment,
  removeDraftAttachment,
} from "@/lib/support/attachments";
import { answerSupport } from "@/lib/support/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** A file an admin attached: pictures open, everything else downloads. There is no other address for it. */
export async function GET(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.read" });
  if (!gate.ok) return gate.response;
  return answerSupport(req, gate.admin, async (call) => {
    const { id } = await params;
    const file = await readAttachment(call.actor, id);
    if (file === null) return call.failed("item_not_found");
    await call.record("support.attachment.read", file.ticketId, { attachmentId: id });
    return attachmentResponse(file, file.data);
  });
}

/** Take a file off this admin's own draft. One that was sent cannot be taken back. */
export async function DELETE(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerSupport(req, gate.admin, async (call) => {
    if (!(await call.under("supportWrite"))) return call.failed("rate");
    const removed = await removeDraftAttachment(call.actor, (await params).id);
    return removed.ok ? call.done("attachment_removed") : call.failed(removed.error);
  });
}
