import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { GOAL_CREATE, goalRefusal, GOALS_QUERY, presentGoal } from "@/lib/api-v1/goals";
import { ok, parseWith, queryObject, requireAuth, v1Route } from "@/lib/api-v1/http";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { presentMilestone } from "@/lib/api-v1/milestones";
import { completeGoal, createGoal, pageOfGoals } from "@/lib/data/goals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The member's goals, the same as on the website: `current` (active and archived, what was
 * changed last first) or `completed` (the latest finished first), with how many there are
 * of each kind.
 */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(GOALS_QUERY, queryObject(ctx.url));
  const { goals, counts, total } = await pageOfGoals(user.id, query.list, {
    take: query.pageSize,
    skip: (query.page - 1) * query.pageSize,
  });
  return ok({
    items: goals.map(presentGoal),
    page: {
      number: query.page,
      size: query.pageSize,
      total,
      count: Math.max(1, Math.ceil(total / query.pageSize)),
    },
    counts,
  });
});

/**
 * A new goal, or with `completed` one the member had already finished. Sent again with the
 * same `id`, it answers 200 with that goal as it stands, and finishes it if the first try
 * stopped before that. Shares the website's `goals:<id>` write limit, as every change to a
 * goal does.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  const { completed, ...input } = await readJsonCapped(ctx, GOAL_CREATE);
  const made = await createGoal({ userId: user.id, ...input });
  if (!made.ok) throw goalRefusal(made.reason);
  const status = made.created ? 201 : 200;
  // Finishing a goal that is finished changes nothing, and reads the milestone it earned.
  if (completed || made.goal.status === "COMPLETED") {
    const done = await completeGoal(user.id, made.goal.id);
    if (!done.ok) throw goalRefusal(done.reason);
    const milestone = done.milestone && presentMilestone(done.milestone);
    return ok({ goal: presentGoal(done.goal), milestone }, { status });
  }
  return ok({ goal: presentGoal(made.goal), milestone: null }, { status });
});
