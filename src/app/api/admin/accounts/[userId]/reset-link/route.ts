import { type NextRequest } from "next/server";

import {
  answerDone,
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { memberActor } from "@/lib/accounts/member-actions";
import { sendMemberResetLink } from "@/lib/accounts/reset-link";
import { openAdminForm } from "@/lib/admin/form-routes";

export const runtime = "nodejs";

/** Emails the member a password reset link. The admin never sees it. */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "accounts.reset_link.send");
  if (!opened.ok) return opened.response;
  const { userId } = await params;
  const outcome = await sendMemberResetLink({ userId, by: memberActor(opened.call.admin) });
  if (outcome !== "sent") return answerProblem(req, userId, outcome, "reset");
  await auditMemberAction(req, opened.call.admin, {
    action: "admin.member.reset_link_sent",
    userId,
  });
  return answerDone(req, userId, "reset");
}
