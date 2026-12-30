import { type NextRequest } from "next/server";

import {
  answerDone,
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { liftMemberHold } from "@/lib/accounts/holds";
import { memberActor, readNote } from "@/lib/accounts/member-actions";
import { field, openAdminForm } from "@/lib/admin/form-routes";
import { redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

/** Lifts a hold, from the account's page or from Held accounts, and goes back to either. */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "moderation.lift");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { userId } = await params;
  const fromList = field(form, "from") === "held";
  const held = (query: string) => redirectTo(req, `/admin/accounts/held?${query}`);

  const read = readNote(form.get("note"));
  if (!read.ok) {
    return fromList
      ? held(`problem=${read.code}&account=${encodeURIComponent(userId)}`)
      : answerProblem(req, userId, read.code, "lift");
  }
  const outcome = await liftMemberHold({ userId, note: read.note, by: memberActor(admin) });
  if (outcome !== "lifted") {
    return fromList ? held(`problem=${outcome}`) : answerProblem(req, userId, outcome);
  }
  await auditMemberAction(req, admin, { action: "admin.member.hold_lifted", userId });
  return fromList ? held("done=lifted") : answerDone(req, userId, "lifted");
}
