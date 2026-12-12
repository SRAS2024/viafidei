import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { ok, parseWith, queryObject, requireAuth, v1Route } from "@/lib/api-v1/http";
import { readJsonCapped } from "@/lib/api-v1/journal";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { MILESTONE_CREATE, MILESTONES_QUERY, presentMilestone } from "@/lib/api-v1/milestones";
import { createMilestone, pageOfMilestones } from "@/lib/data/milestones";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The member's milestones: sacraments, spiritual, then personal, the newest of each first. */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const query = parseWith(MILESTONES_QUERY, queryObject(ctx.url));
  const { milestones, total } = await pageOfMilestones(user.id, {
    take: query.pageSize,
    skip: (query.page - 1) * query.pageSize,
  });
  return ok({
    items: milestones.map(presentMilestone),
    page: {
      number: query.page,
      size: query.pageSize,
      total,
      count: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  });
});

/**
 * Record a milestone; one already recorded answers 200 with what is there. Shares the
 * website's `milestones:<id>` write limit.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`milestones:${user.id}`, "goalWrite", { ip: ctx.ip, userId: user.id });
  const input = await readJsonCapped(ctx, MILESTONE_CREATE);
  const result = await createMilestone({ userId: user.id, ...input });
  return ok({ milestone: presentMilestone(result.milestone) }, { status: result.ok ? 201 : 200 });
});
