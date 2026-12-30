import { handleInboundEmail } from "@/lib/support/inbound";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * An email for Via Fidei's support, from Averentium's mail room: signed, server to server, no
 * cookie read (docs/support-inbound.md). 404 until MAILROOM_SECRET is set.
 */
export function POST(request: Request): Promise<Response> {
  return handleInboundEmail(request);
}
