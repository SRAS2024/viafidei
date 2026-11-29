import { APPLE_PAY_DOMAIN_ASSOCIATION } from "@/lib/give/apple-pay-domain-association";

export const dynamic = "force-static";

/**
 * Apple Pay on the web: the file Apple reads to confirm Stripe may take Apple Pay for
 * this domain. Exactly the bytes Stripe publishes, as plain text with no trailing newline.
 */
export function GET(): Response {
  return new Response(APPLE_PAY_DOMAIN_ASSOCIATION, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}
