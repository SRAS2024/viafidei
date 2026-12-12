import { type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, getUserAgent } from "@/lib/security/request";
import { jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { memberRoute } from "@/lib/http/member-route";
import {
  getProfileForUser,
  setProfileAvatar,
  setProfileAvatarFromDataUrl,
} from "@/lib/data/profile";
import { getMediaAsset } from "@/lib/data/media";
import { isMemberPhoto } from "@/lib/media/member-photo";
import { writeAudit } from "@/lib/audit";
import { validateAvatarDataUrl, MAX_AVATAR_DATA_URL_BYTES } from "@/lib/media/avatar-data-url";
import { agreementWriteRefusal } from "@/lib/legal/web-gate";

/**
 * Two ways to set the avatar:
 *   - `dataUrl`: client-optimized image (the auto-save path used by the
 *     profile UI). The route validates and persists it as a MediaAsset.
 *   - `mediaAssetId`: link to an already-stored image from the site's library.
 *     Another member's uploaded photo can never be chosen this way: it is not
 *     theirs to show, and showing it would keep it alive after its owner
 *     removed it.
 * Either way, the member's previous photo is deleted once nothing shows it
 * (setProfileAvatar), and so is the one DELETE removes.
 */
const schema = z
  .object({
    mediaAssetId: z.string().min(1).max(64).optional(),
    dataUrl: z.string().min(32).optional(),
  })
  .refine((value) => Boolean(value.mediaAssetId || value.dataUrl), {
    message: "mediaAssetId or dataUrl is required",
  });

export const POST = memberRoute(async (req: NextRequest) => {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`avatar:${user.id}`, RATE_POLICIES.mediaUpload, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);
  const needsAgreement = await agreementWriteRefusal(req, user.id);
  if (needsAgreement) return needsAgreement;

  // The data URL path can carry a compressed image up to ~350 KB; the JSON
  // body limit needs headroom for the base64 envelope and field names.
  const body = await readJsonBody(req, { limitBytes: MAX_AVATAR_DATA_URL_BYTES * 2 + 4 * 1024 });
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return jsonError("invalid", { details: parsed.error.flatten() });

  let profile;
  let auditNew: Record<string, unknown> = {};

  if (parsed.data.dataUrl) {
    const validation = validateAvatarDataUrl(parsed.data.dataUrl);
    if (!validation.ok) {
      return jsonError(validation.reason === "too_large" ? "too_large" : "invalid", {
        message: validation.reason,
      });
    }
    const result = await setProfileAvatarFromDataUrl(user.id, validation);
    profile = result.profile;
    auditNew = {
      mediaAssetId: result.profile.avatarMediaId,
      mimeType: validation.mimeType,
      bytes: validation.byteLength,
    };
  } else if (parsed.data.mediaAssetId) {
    const asset = await getMediaAsset(parsed.data.mediaAssetId);
    if (!asset) return jsonError("not_found");
    if (isMemberPhoto(asset)) {
      const current = await getProfileForUser(user.id);
      if (current?.avatarMediaId !== asset.id) return jsonError("invalid");
    }
    profile = await setProfileAvatar(user.id, parsed.data.mediaAssetId);
    auditNew = { mediaAssetId: parsed.data.mediaAssetId };
  } else {
    return jsonError("invalid");
  }

  await writeAudit({
    action: "profile.avatar.set",
    entityType: "Profile",
    entityId: user.id,
    actorUsername: user.email,
    ipAddress: getClientIpOrNull(req),
    userAgent: getUserAgent(req),
    newValue: auditNew,
  });
  return jsonOk({ profile });
});

export const DELETE = memberRoute(async (req: NextRequest) => {
  const user = await requireUser();
  if (!user) return jsonError("unauthorized");

  const limit = await rateLimit(`avatar:${user.id}`, RATE_POLICIES.mediaUpload, {
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const profile = await setProfileAvatar(user.id, null);
  await writeAudit({
    action: "profile.avatar.clear",
    entityType: "Profile",
    entityId: user.id,
    actorUsername: user.email,
    ipAddress: getClientIpOrNull(req),
    userAgent: getUserAgent(req),
  });
  return jsonOk({ profile });
});
