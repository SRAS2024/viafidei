import { presentUser } from "@/lib/api-v1/account";
import { requireAgreedAuth } from "@/lib/api-v1/agreement";
import { ok, requireAuth, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { photoOrigin, photoRefusal, photoUrlFor, readPhotoUpload } from "@/lib/api-v1/photo";
import { writeAudit } from "@/lib/audit";
import { setProfileAvatar, setProfileAvatarFromDataUrl } from "@/lib/data/profile";
import { processProfilePhoto } from "@/lib/media/profile-photo";
import { getUserAgent } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The member's profile photo from the apps (docs/api-v1.md §7.7), kept exactly as the
 * website's own `POST /api/profile/avatar` keeps it: the same limit (shared, per account),
 * the same storage, the photo it replaces deleted at once, and the same audit records
 * (`profile.avatar.set` / `profile.avatar.clear`).
 */
export const PUT = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = await requireAgreedAuth(ctx);
  await takeOrRefuse(`avatar:${user.id}`, "mediaUpload", { ip: ctx.ip, userId: user.id });
  const bytes = await readPhotoUpload(ctx);
  const processed = await processProfilePhoto(bytes);
  if (!processed.ok) throw photoRefusal(processed.reason);
  const { photo } = processed;
  const { profile } = await setProfileAvatarFromDataUrl(user.id, photo);
  await writeAudit({
    action: "profile.avatar.set",
    entityType: "Profile",
    entityId: user.id,
    actorUsername: user.email,
    ipAddress: ctx.ip,
    userAgent: getUserAgent(ctx.req),
    newValue: {
      mediaAssetId: profile.avatarMediaId,
      mimeType: photo.mimeType,
      bytes: photo.byteLength,
      sentAs: photo.sourceType,
      via: `app:${session.platform}`,
    },
  });
  return ok({ user: presentUser(user, await photoUrlFor(user.id, photoOrigin(ctx.req))) });
});

/** Remove the photo. Like deleting the account, this works before the Agreement is accepted. */
export const DELETE = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  await takeOrRefuse(`avatar:${user.id}`, "mediaUpload", { ip: ctx.ip, userId: user.id });
  await setProfileAvatar(user.id, null);
  await writeAudit({
    action: "profile.avatar.clear",
    entityType: "Profile",
    entityId: user.id,
    actorUsername: user.email,
    ipAddress: ctx.ip,
    userAgent: getUserAgent(ctx.req),
    newValue: { via: `app:${session.platform}` },
  });
  return ok({ user: presentUser(user, null) });
});
