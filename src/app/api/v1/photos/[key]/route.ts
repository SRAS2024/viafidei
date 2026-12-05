import { matchesIfNoneMatch, notFound, raw, v1RouteWith } from "@/lib/api-v1/http";
import { assetIdFromPhotoKey, memberPhotoBytes } from "@/lib/api-v1/photo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * A member's profile photo at the address `user.photoUrl` gives (docs/api-v1.md §7.7). It
 * needs no token, so an app's image view can load it; the signed address is the key, and
 * it is given only to the member. A photo no profile shows any more is gone here too.
 */
export const GET = v1RouteWith<{ key: string }>(
  { policy: "apiRead", cache: "none" },
  async (ctx, { key }) => {
    const assetId = assetIdFromPhotoKey(key);
    const photo = assetId ? await memberPhotoBytes(assetId) : null;
    if (!photo) throw notFound("No photo has this address.");
    const headers: Record<string, string> = {
      "content-type": photo.mimeType,
      // One address names one photo for good; only the member's own device keeps it.
      "cache-control": "private, max-age=31536000, immutable",
      etag: photo.etag,
      "content-disposition": "inline",
      "cross-origin-resource-policy": "same-origin",
      "content-security-policy": "default-src 'none'; sandbox",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, noimageindex",
    };
    if (matchesIfNoneMatch(ctx.req.headers.get("if-none-match"), photo.etag)) {
      return raw(new Response(null, { status: 304, headers }));
    }
    return raw(
      new Response(ctx.req.method === "HEAD" ? null : new Uint8Array(photo.bytes), {
        status: 200,
        headers: { ...headers, "content-length": String(photo.bytes.byteLength) },
      }),
    );
  },
);
