import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, readJsonBody } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { goalDescription, goalTitle } from "@/lib/data/goal-fields";
import { deleteGoal, getGoal, updateGoal } from "@/lib/data/goals";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

// The status is not changed here: set directly, a goal would be finished without its date
// and its milestone. Finishing, archiving and restoring each have their own route.
const patchSchema = z
  .object({
    title: goalTitle.optional(),
    description: goalDescription.optional(),
    dueDate: z.string().datetime().nullish(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined || v.dueDate !== undefined, {
    message: "no-fields",
  });

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");
  const result = await getGoal(user.id, id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ goal: result.goal });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return jsonError("rate_limited");
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = patchSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const result = await updateGoal(user.id, id, {
    title: parsed.data.title,
    description: parsed.data.description,
    dueDate:
      parsed.data.dueDate === undefined
        ? undefined
        : parsed.data.dueDate
          ? new Date(parsed.data.dueDate)
          : null,
  });
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ goal: result.goal });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return jsonError("rate_limited");

  const result = await deleteGoal(user.id, id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ deleted: true });
}
