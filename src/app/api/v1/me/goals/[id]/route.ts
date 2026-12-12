import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { GOAL_PATCH, goalRefusal, presentGoal } from "@/lib/api-v1/goals";
import { ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { changedElsewhere } from "@/lib/api-v1/ids";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { deleteGoal, getGoal, updateGoal } from "@/lib/data/goals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { id: string };

/** One goal; another member's id is as unknown as one that was never made. */
export const GET = v1RouteWith<Params>(
  { policy: "apiRead", cache: "none" },
  async (ctx, { id }) => {
    const { user } = requireAuth(ctx);
    const found = await getGoal(user.id, id);
    if (!found.ok) throw goalRefusal(found.reason);
    return ok({ goal: presentGoal(found.goal) });
  },
);

/**
 * Change the title, the description and/or the due date; null clears the last two. With
 * `baseUpdatedAt`, a change made on an older version than the one there is answers 409 with
 * that one.
 */
export const PATCH = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, { id }) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  const { baseUpdatedAt, ...patch } = await readJsonCapped(ctx, GOAL_PATCH);
  const result = await updateGoal(user.id, id, patch, baseUpdatedAt);
  if (!result.ok) {
    throw result.reason === "changed_elsewhere"
      ? changedElsewhere({ goal: presentGoal(result.goal) })
      : goalRefusal(result.reason);
  }
  return ok({ goal: presentGoal(result.goal) });
});

/**
 * Delete a goal and its steps; its milestone and journal entries stay. Idempotent: an
 * unknown or another member's id deletes nothing, and says 204.
 */
export const DELETE = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, { id }) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  await deleteGoal(user.id, id);
  return ok(null, { status: 204 });
});
