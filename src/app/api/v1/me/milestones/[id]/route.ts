import { ok, requireAuth, v1RouteWith } from "@/lib/api-v1/http";
import { couldBeId } from "@/lib/api-v1/ids";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { deleteMilestone } from "@/lib/data/milestones";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Remove a milestone; the goal it came from stays finished. Idempotent: an unknown or
 * another member's id removes nothing, and says 204.
 */
export const DELETE = v1RouteWith<{ id: string }>(
  { policy: null, cache: "none" },
  async (ctx, { id }) => {
    const { user } = requireAuth(ctx);
    await takeOrRefuse(`milestones:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
    if (couldBeId(id)) await deleteMilestone(user.id, id);
    return ok(null, { status: 204 });
  },
);
