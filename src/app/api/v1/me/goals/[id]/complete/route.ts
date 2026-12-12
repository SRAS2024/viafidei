import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { goalRefusal, presentGoal } from "@/lib/api-v1/goals";
import { ok, v1RouteWith } from "@/lib/api-v1/http";
import { couldBeId } from "@/lib/api-v1/ids";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { presentMilestone } from "@/lib/api-v1/milestones";
import { completeGoal } from "@/lib/data/goals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Finish a goal, and answer with the milestone it earned. Finishing it again changes
 * nothing: the same date and milestone, or null for a milestone the member has removed.
 */
export const POST = v1RouteWith<{ id: string }>(
  { policy: null, cache: "none" },
  async (ctx, { id }) => {
    const { user } = await requireAgreedAuth(ctx);
    await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
    if (!couldBeId(id)) throw goalRefusal("not_found");
    const result = await completeGoal(user.id, id);
    if (!result.ok) throw goalRefusal(result.reason);
    return ok({
      goal: presentGoal(result.goal),
      milestone: result.milestone && presentMilestone(result.milestone),
    });
  },
);
