import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { changedElsewhere, jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { memberRoute } from "@/lib/http/member-route";
import { calendarDateTime } from "@/lib/data/calendar-date";
import { goalDescription, goalTitle } from "@/lib/data/goal-fields";
import { deleteGoal, getGoal, updateGoal } from "@/lib/data/goals";
import { versionTime } from "@/lib/data/versions";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

type Params = { params: Promise<{ id: string }> };

// The status is not changed here: set directly, a goal would be finished without its date
// and its milestone. Finishing, archiving and restoring each have their own route.
const patchSchema = z
  .object({
    title: goalTitle.optional(),
    description: goalDescription.optional(),
    dueDate: calendarDateTime.nullish(),
    /** The version that was open in the form: a newer one is never overwritten. */
    baseUpdatedAt: versionTime.optional(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined || v.dueDate !== undefined, {
    message: "no-fields",
  });

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");
  const result = await getGoal(user.id, id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ goal: result.goal });
}

export const PATCH = memberRoute(async (req: NextRequest, { params }: Params) => {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = patchSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const { baseUpdatedAt, ...patch } = parsed.data;
  const result = await updateGoal(user.id, id, patch, baseUpdatedAt);
  if (!result.ok) {
    return result.reason === "changed_elsewhere"
      ? changedElsewhere({ goal: result.goal })
      : goalRefused(result.reason);
  }
  return jsonOk({ goal: result.goal });
});

export const DELETE = memberRoute(async (_req: NextRequest, { params }: Params) => {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const result = await deleteGoal(user.id, id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ deleted: true });
});
