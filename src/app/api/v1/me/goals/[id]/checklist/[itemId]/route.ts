import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { goalRefusal, presentGoal, presentStep, STEP_PATCH } from "@/lib/api-v1/goals";
import { ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { couldBeId } from "@/lib/api-v1/ids";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { deleteChecklistItem, updateChecklistItem } from "@/lib/data/goals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { id: string; itemId: string };

const NO_STEP = "No step of a goal of yours has this id.";

/** Tick, untick or reword a step. */
export const PATCH = v1RouteWith<Params>(
  { policy: null, cache: "none" },
  async (ctx, { id, itemId }) => {
    const { user } = await requireAgreedAuth(ctx);
    await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
    const input = await readJsonCapped(ctx, STEP_PATCH);
    if (!couldBeId(id) || !couldBeId(itemId)) throw goalRefusal("not_found", NO_STEP);
    const result = await updateChecklistItem(user.id, id, itemId, input);
    if (!result.ok) throw goalRefusal(result.reason, NO_STEP);
    return ok({ item: presentStep(result.item), goal: presentGoal(result.goal) });
  },
);

/** Remove a step (idempotent: an unknown one removes nothing, and says 204). */
export const DELETE = v1RouteWith<Params>(
  { policy: null, cache: "none" },
  async (ctx, { id, itemId }) => {
    const { user } = requireAuth(ctx);
    await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
    if (couldBeId(id) && couldBeId(itemId)) await deleteChecklistItem(user.id, id, itemId);
    return ok(null, { status: 204 });
  },
);
