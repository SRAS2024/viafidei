import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import { deleteJournalEntry } from "@/lib/data/journal";
import { readFormBody } from "@/lib/http";
import { redirectTo } from "@/lib/security/request";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return redirectTo(req, "/login");

  const result = await deleteJournalEntry(id, user.id);
  if (!result.ok) {
    logger.warn("journal.delete.denied", {
      reason: result.reason,
      userId: user.id,
      entryId: id,
      requestId: req.headers.get(REQUEST_ID_HEADER) ?? undefined,
    });
  }
  // Back to the page of entries it was on.
  const posted = await readFormBody(req);
  const next = posted.ok ? safeNextPath(posted.form.get("next")) : null;
  return redirectTo(req, next ?? "/profile/journal");
}
