import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { GOAL_PATCH, goalRefusal, presentGoal } from "@/lib/api-v1/goals";
import { ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { couldBeId } from "@/lib/api-v1/ids";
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
    if (!couldBeId(id)) throw goalRefusal("not_found");
    const found = await getGoal(user.id, id);
    if (!found.ok) throw goalRefusal(found.reason);
    return ok({ goal: presentGoal(found.goal) });
  },
);

/** Change the title, the description and/or the due date; null clears the last two. */
export const PATCH = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, { id }) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  const input = await readJsonCapped(ctx, GOAL_PATCH);
  if (!couldBeId(id)) throw goalRefusal("not_found");
  const result = await updateGoal(user.id, id, input);
  if (!result.ok) throw goalRefusal(result.reason);
  return ok({ goal: presentGoal(result.goal) });
});

/**
 * Delete a goal and its steps; its milestone and journal entries stay. Idempotent: an
 * unknown or another member's id deletes nothing, and says 204.
 */
export const DELETE = v1RouteWith<Params>({ policy: null, cache: "none" }, async (ctx, { id }) => {
  const { user } = requireAuth(ctx);
  await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  if (couldBeId(id)) await deleteGoal(user.id, id);
  return ok(null, { status: 204 });
});
