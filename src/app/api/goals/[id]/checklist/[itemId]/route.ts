import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { memberRoute } from "@/lib/http/member-route";
import { stepLabel } from "@/lib/data/goal-fields";
import { deleteChecklistItem, updateChecklistItem } from "@/lib/data/goals";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

type Params = { params: Promise<{ id: string; itemId: string }> };

const patchSchema = z
  .object({
    label: stepLabel.optional(),
    isCompleted: z.boolean().optional(),
  })
  .refine((v) => v.label !== undefined || v.isCompleted !== undefined, { message: "no-fields" });

export const PATCH = memberRoute(async (req: NextRequest, { params }: Params) => {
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

  const { id, itemId } = await params;
  const result = await updateChecklistItem(user.id, id, itemId, parsed.data);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ item: result.item });
});

export const DELETE = memberRoute(async (_req: NextRequest, { params }: Params) => {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`goals:${user.id}`, RATE_POLICIES.goalWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const { id, itemId } = await params;
  const result = await deleteChecklistItem(user.id, id, itemId);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ deleted: true });
});
