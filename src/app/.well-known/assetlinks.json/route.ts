import { androidAssetLinks } from "@/lib/app-links";

export const dynamic = "force-dynamic";

/**
 * Android's Digital Asset Links file for App Links. An empty list until the app's
 * signing fingerprints are configured (src/lib/app-links.ts).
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
