import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth/safe-next";
import { deleteJournalEntry } from "@/lib/data/journal";
import { isFormPost, jsonError, jsonOk, readFormBody } from "@/lib/http";
import { redirectTo } from "@/lib/security/request";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";

/**
 * The journal's Delete button asks by fetch and says what came of it. A plain form post, which
 * is how a page opened before 12 December 2026 still asks, is sent back to its page of entries.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plainPost = isFormPost(req);
  const user = await requireUser();
  if (!user) return plainPost ? redirectTo(req, "/login") : jsonError("unauthorized");

  const result = await deleteJournalEntry(id, user.id);
  if (!result.ok) {
    logger.warn("journal.delete.denied", {
      reason: result.reason,
      userId: user.id,
      entryId: id,
      requestId: req.headers.get(REQUEST_ID_HEADER) ?? undefined,
    });
  }
  if (!plainPost) return result.ok ? jsonOk({ deleted: true }) : jsonError(result.reason);
  // Back to the page of entries it was on.
  const posted = await readFormBody(req);
  const next = posted.ok ? safeNextPath(posted.form.get("next")) : null;
  return redirectTo(req, next ?? "/profile/journal");
}
