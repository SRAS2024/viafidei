import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, tooManyRequests } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { memberRoute } from "@/lib/http/member-route";
import { completeGoal } from "@/lib/data/goals";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

type Params = { params: Promise<{ id: string }> };

export const POST = memberRoute(async (req: NextRequest, { params }: Params) => {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  const result = await completeGoal(user.id, id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ goal: result.goal, milestone: result.milestone });
});
