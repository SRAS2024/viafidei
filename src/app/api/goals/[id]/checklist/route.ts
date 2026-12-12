import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { goalRefused } from "@/lib/http/goal-routes";
import { memberRoute } from "@/lib/http/member-route";
import { clientId, stepLabel } from "@/lib/data/goal-fields";
import { addChecklistItem } from "@/lib/data/goals";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

type Params = { params: Promise<{ id: string }> };

const schema = z.object({ id: clientId.optional(), label: stepLabel });

export const POST = memberRoute(async (req: NextRequest, { params }: Params) => {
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
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const result = await addChecklistItem(user.id, id, parsed.data.label, parsed.data.id);
  if (!result.ok) return goalRefused(result.reason);
  return jsonOk({ item: result.item });
});
