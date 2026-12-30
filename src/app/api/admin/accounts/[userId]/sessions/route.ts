import { type NextRequest } from "next/server";

import {
  answerDone,
  answerProblem,
  auditMemberAction,
  type MemberRouteContext,
} from "@/lib/accounts/form-answers";
import { endMemberSession, signMemberOut, type MemberSessionRef } from "@/lib/accounts/holds";
import { memberActor, readNote } from "@/lib/accounts/member-actions";
import { field, openAdminForm } from "@/lib/admin/form-routes";

export const runtime = "nodejs";

/** Which session the button pressed names: "all", "website:<id>" or "app:<id>". */
function readSession(value: string): "all" | MemberSessionRef | null {
  if (value === "all") return "all";
  const [place, id, more] = value.split(":");
  if ((place !== "website" && place !== "app") || !id || id.length > 64 || more !== undefined) {
    return null;
  }
  return { place, id };
}

/** Ends one of a member's sign-ins, or all of them. The member can sign in again. */
export async function POST(req: NextRequest, { params }: MemberRouteContext) {
  const opened = await openAdminForm(req, "accounts.suspend");
  if (!opened.ok) return opened.response;
  const { admin, form } = opened.call;
  const { userId } = await params;

  const session = readSession(field(form, "session"));
  if (!session) return answerProblem(req, userId, "form", "sessions");
  const read = readNote(form.get("note"));
  if (!read.ok) return answerProblem(req, userId, read.code, "sessions");
  const change = { userId, note: read.note, by: memberActor(admin) };

  if (session === "all") {
    const outcome = await signMemberOut(change);
    if (outcome !== "signed_out") return answerProblem(req, userId, outcome);
    await auditMemberAction(req, admin, { action: "admin.member.signed_out", userId });
    return answerDone(req, userId, "signed_out");
  }
  const outcome = await endMemberSession({ ...change, session });
  if (outcome !== "ended") return answerProblem(req, userId, outcome);
  await auditMemberAction(req, admin, {
    action: "admin.member.session_ended",
    userId,
    details: { place: session.place },
  });
  return answerDone(req, userId, "session_ended");
}
