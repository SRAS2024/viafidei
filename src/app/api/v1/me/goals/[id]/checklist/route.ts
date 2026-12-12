import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { goalRefusal, presentGoal, presentStep, STEP_CREATE } from "@/lib/api-v1/goals";
import { ok, v1RouteWith } from "@/lib/api-v1/http";
import { couldBeId } from "@/lib/api-v1/ids";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { addChecklistItem } from "@/lib/data/goals";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** A new step at the end of the checklist. Sent again with the same `id`, it answers 200. */
export const POST = v1RouteWith<{ id: string }>(
  { policy: null, cache: "none" },
  async (ctx, { id }) => {
    const { user } = await requireAgreedAuth(ctx);
    await takeOrRefuse(`goals:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
    const input = await readJsonCapped(ctx, STEP_CREATE);
    if (!couldBeId(id)) throw goalRefusal("not_found");
    const result = await addChecklistItem(user.id, id, input.label, input.id);
    if (!result.ok) throw goalRefusal(result.reason);
    return ok(
      { item: presentStep(result.item), goal: presentGoal(result.goal) },
      { status: result.created ? 201 : 200 },
    );
  },
);
