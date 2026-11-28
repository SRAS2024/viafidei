import { appleAppSiteAssociation } from "@/lib/app-links";

export const dynamic = "force-dynamic";

/**
 * Apple's universal-links file: JSON, at exactly this path, no redirect, no extension
 * (src/lib/app-links.ts says which paths open in the app).
 */
export function GET(): Response {
  return new Response(JSON.stringify(appleAppSiteAssociation()), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=3600",
    },
  });
}
