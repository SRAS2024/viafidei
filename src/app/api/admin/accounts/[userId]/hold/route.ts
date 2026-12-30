import { type NextRequest } from "next/server";

import {
  answerDone,
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { holdMember } from "@/lib/accounts/holds";
import { isHoldReason, memberActor, readNote } from "@/lib/accounts/member-actions";
import { field, openAdminForm } from "@/lib/admin/form-routes";

export const runtime = "nodejs";

/** Puts an account on hold: signed out everywhere, and no sign-in until it is lifted. */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "accounts.suspend");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { userId } = await params;

  const reason = field(form, "reason");
  if (!isHoldReason(reason)) return answerProblem(req, userId, "reason", "hold");
  const read = readNote(form.get("note"));
  if (!read.ok) return answerProblem(req, userId, read.code, "hold");
  if (field(form, "confirm") !== "yes") return answerProblem(req, userId, "confirm", "hold");

  const outcome = await holdMember({
    userId,
    reason,
    note: read.note,
    by: memberActor(admin),
  });
  if (outcome !== "held") return answerProblem(req, userId, outcome);
  await auditMemberAction(req, admin, { action: "admin.member.held", userId, details: { reason } });
  return answerDone(req, userId, "held");
}
