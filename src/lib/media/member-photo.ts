import type { Prisma } from "@prisma/client";

/**
 * Members' own profile photos. Each is a MediaAsset holding the whole image as a data URL,
 * marked by this attribution (the site's library images never carry it). The Agreement
 * keeps a profile photo "until you delete them or your account" (section 37), so a photo
 * goes as soon as nothing shows it: when it is replaced or removed
 * (src/lib/data/profile.ts), when the account is deleted (src/lib/auth/account.ts), and,
 * for photos left behind before that, in the daily retention sweep
 * (src/lib/data/retention.ts).
 *
 * A member photo is known by BOTH marks: the attribution and an image written out as a
 * data URL (MEMBER_PHOTO_URL_PREFIX). POST /api/admin/media takes any attribution, so
 * the words alone could mark a library image (a link to an image elsewhere) as a member's
 * photo: the sweep would delete it, and the admin media list would hide it. Only member
 * uploads are data URLs (validateAvatarDataUrl writes `data:image/<type>;base64,…`).
 */
export const MEMBER_PHOTO_ATTRIBUTION = "User upload";
export const MEMBER_PHOTO_URL_PREFIX = "data:image/";

/** Whether a stored image is a member's own upload rather than a library image. */
export function isMemberPhoto(asset: { attribution: string | null; url: string }): boolean {
  return (
    asset.attribution === MEMBER_PHOTO_ATTRIBUTION && asset.url.startsWith(MEMBER_PHOTO_URL_PREFIX)
  );
}

/** Members' photos only: a Prisma filter with both marks. */
export const MEMBER_PHOTOS_ONLY: Prisma.MediaAssetWhereInput = {
  attribution: MEMBER_PHOTO_ATTRIBUTION,
  url: { startsWith: MEMBER_PHOTO_URL_PREFIX },
};

/**
 * Library images only: a Prisma filter that leaves members' photos out. Spelled out as
 * an OR because SQL's `<>` and NOT drop a row whose attribution is NULL.
 */
export const LIBRARY_MEDIA_ONLY: Prisma.MediaAssetWhereInput = {
  OR: [
    { attribution: null },
    { attribution: { not: MEMBER_PHOTO_ATTRIBUTION } },
    { NOT: { url: { startsWith: MEMBER_PHOTO_URL_PREFIX } } },
  ],
};

/**
 * Delete a member's photo once nothing uses it: no profile shows it (two members who
 * uploaded the very same image share one row) and no page links it. A library image is
 * never touched, whatever uses it.
 */
export async function removeUnusedMemberPhoto(
  tx: Prisma.TransactionClient,
  assetId: string,
): Promise<void> {
  const shownBy = await tx.profile.count({ where: { avatarMediaId: assetId } });
  if (shownBy > 0) return;
  const linked = await tx.entityMediaLink.count({ where: { mediaAssetId: assetId } });
  if (linked > 0) return;
  await tx.mediaAsset.deleteMany({ where: { id: assetId, ...MEMBER_PHOTOS_ONLY } });
}
