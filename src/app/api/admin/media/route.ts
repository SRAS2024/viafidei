import { type NextRequest } from "next/server";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, getUserAgent } from "@/lib/security/request";
import { gateAdminApiCall } from "@/lib/security/admin-gate";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { wholeNumberParam } from "@/lib/http/query";
import { createMediaAsset, listRecentMedia } from "@/lib/data/media";
import type { MediaKind } from "@prisma/client";

const KINDS: MediaKind[] = [
  "PHOTO",
  "ICON",
  "PAINTING",
  "ILLUSTRATION",
  "STATUE",
  "BOOK_COVER",
  "FAVICON",
  "OTHER",
];

const createSchema = z.object({
  url: z.string().url().max(2000),
  altText: z.string().max(500).nullish(),
  kind: z.enum(KINDS as [MediaKind, ...MediaKind[]]).optional(),
  sourceUrl: z.string().url().max(2000).nullish(),
  sourceHost: z.string().max(255).nullish(),
  licenseInfo: z.string().max(500).nullish(),
  attribution: z.string().max(500).nullish(),
  checksum: z.string().max(128).nullish(),
});

export async function GET(req: NextRequest) {
  // Gated like every other admin handler. A GET skips the CSRF stage on its
  // own (evaluateCsrf passes safe methods), but it must still enforce
  // banned devices and a completed-2FA session — which requireAdmin() alone
  // does not do.
  const gate = await gateAdminApiCall(req);
  if (!gate.ok) return gate.response;
  const url = new URL(req.url);
  const take = wholeNumberParam(url.searchParams.get("take"), { fallback: 60, min: 1, max: 200 });
  const items = await listRecentMedia(take);
  return jsonOk({ items });
}

export async function POST(req: NextRequest) {
  const gate = await gateAdminApiCall(req);
  if (!gate.ok) return gate.response;
  const { admin } = gate;

  const limit = await rateLimit(`admin-media:${admin.username}`, RATE_POLICIES.mediaUpload);
  if (!limit.ok) return tooManyRequests(limit);

  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = createSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  const result = await createMediaAsset(parsed.data);
  await writeAudit({
    action: result.created ? "admin.media.create" : "admin.media.dedupe",
    entityType: "MediaAsset",
    entityId: result.asset.id,
    actorUsername: admin.username,
    ipAddress: getClientIpOrNull(req),
    userAgent: getUserAgent(req),
    newValue: result.asset as never,
  });
  return jsonOk({ asset: result.asset, created: result.created });
}
