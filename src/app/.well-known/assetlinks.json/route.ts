import { androidAssetLinks } from "@/lib/app-links";

export const dynamic = "force-dynamic";

/**
 * Android's Digital Asset Links file for App Links: JSON, at exactly this path, no redirect
 * (src/lib/app-links.ts names the app and the certificates it is signed with).
 */
export function GET(): Response {
  return new Response(JSON.stringify(androidAssetLinks()), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=3600",
    },
  });
}
