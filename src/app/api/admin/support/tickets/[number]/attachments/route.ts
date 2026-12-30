import type { NextRequest } from "next/server";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { readCappedBody } from "@/lib/http/capped-body";
import { MAX_ATTACHMENTS, MAX_UPLOAD_REQUEST_BYTES } from "@/lib/support/attachment-rules";
import { addDraftAttachment, isDraftKind, type AttachmentMeta } from "@/lib/support/attachments";
import { answerTicket, formFrom } from "@/lib/support/http";
import type { SupportError } from "@/lib/support/outcomes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ number: string }> };

/**
 * Attach files to this admin's draft: a multipart form with `kind` ("reply" or "note") and one
 * or more `file`, at most 12 MB in one request, so the composer sends them one at a time. The
 * ones that could be attached are in the answer even when another was refused.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const gate = await gateAdminApiCall(req, { permission: "support.write" });
  if (!gate.ok) return gate.response;
  return answerTicket(req, gate.admin, params, "supportUpload", async (call, ticket) => {
    const raw = await readCappedBody(req, MAX_UPLOAD_REQUEST_BYTES);
    if (raw === null) return call.failed("upload_too_large");
    const form = await formFrom(req, raw);
    const kind = form?.get("kind");
    if (form === null || !isDraftKind(kind)) return call.failed("invalid");
    const files = form.getAll("file").filter((value): value is File => typeof value !== "string");
    if (files.length === 0) return call.failed("invalid");
    if (files.length > MAX_ATTACHMENTS) return call.failed("too_many_files");
    const attachments: AttachmentMeta[] = [];
    let refused: SupportError | null = null;
    for (const file of files) {
      const added = await addDraftAttachment(call.actor, ticket.id, kind, {
        name: file.name,
        bytes: Buffer.from(await file.arrayBuffer()),
      });
      if (added.ok) attachments.push(added.attachment);
      else refused ??= added.error;
    }
    return refused === null
      ? call.done("attached", { data: { attachments } })
      : call.failed(refused, { attachments });
  });
}
