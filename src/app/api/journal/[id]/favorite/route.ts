import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { setJournalFavorite } from "@/lib/data/journal";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { memberRoute } from "@/lib/http/member-route";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

const schema = z.object({ isFavorite: z.boolean() });

type Params = { params: Promise<{ id: string }> };

export const POST = memberRoute(async (req: NextRequest, { params }: Params) => {
  const { id } = await params;
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`journal:${user.id}`, RATE_POLICIES.userWrite, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const result = await setJournalFavorite(id, user.id, parsed.data.isFavorite);
  if (!result.ok) return jsonError(result.reason);
  return jsonOk({ entry: result.entry });
});
