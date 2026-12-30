import { type NextRequest } from "next/server";

import {
  answerDone,
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { noteOnMember } from "@/lib/accounts/holds";
import { memberActor, readNote } from "@/lib/accounts/member-actions";
import { openAdminForm } from "@/lib/admin/form-routes";

export const runtime = "nodejs";

/** Adds a note to an account. Only admins read it, and it goes when the account is deleted. */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "accounts.suspend");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { userId } = await params;
  const read = readNote(form.get("note"));
  if (!read.ok) return answerProblem(req, userId, read.code, "note");
  const outcome = await noteOnMember({ userId, note: read.note, by: memberActor(admin) });
  if (outcome === "missing") return answerProblem(req, userId, outcome);
  await auditMemberAction(req, admin, { action: "admin.member.noted", userId });
  return answerDone(req, userId, "noted");
}
