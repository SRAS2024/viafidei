import { prisma } from "../db/client";
import type { MediaKind } from "@prisma/client";
import { LIBRARY_MEDIA_ONLY } from "../media/member-photo";

/**
 * The newest images in the site's library, for /admin/media and GET /api/admin/media.
 * Members' profile photos are theirs, not site media, and are never listed: each is the
 * whole image written out as a data URL, which the admin page printed as text.
 */
export function listRecentMedia(take = 60) {
  return prisma.mediaAsset.findMany({
    where: LIBRARY_MEDIA_ONLY,
    orderBy: { createdAt: "desc" },
    take,
  });
}

export function getMediaAsset(id: string) {
  return prisma.mediaAsset.findUnique({ where: { id } });
}

export type CreateMediaInput = {
  url: string;
  altText?: string | null;
  kind?: MediaKind;
  sourceUrl?: string | null;
  sourceHost?: string | null;
  licenseInfo?: string | null;
  attribution?: string | null;
  checksum?: string | null;
  confidenceScore?: number | null;
};

export async function createMediaAsset(input: CreateMediaInput) {
  if (input.checksum) {
    const existing = await prisma.mediaAsset.findFirst({ where: { checksum: input.checksum } });
    if (existing) return { ok: true as const, created: false, asset: existing };
  }
  const asset = await prisma.mediaAsset.create({
    data: {
      url: input.url,
      altText: input.altText ?? null,
      kind: input.kind ?? "OTHER",
      sourceUrl: input.sourceUrl ?? null,
      sourceHost: input.sourceHost ?? null,
      licenseInfo: input.licenseInfo ?? null,
      attribution: input.attribution ?? null,
      checksum: input.checksum ?? null,
      confidenceScore: input.confidenceScore ?? null,
    },
  });
  return { ok: true as const, created: true, asset };
}

export async function deleteMediaAsset(id: string) {
  const existing = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!existing) return { ok: false as const, reason: "not_found" as const };
  await prisma.mediaAsset.delete({ where: { id } });
  return { ok: true as const };
}
