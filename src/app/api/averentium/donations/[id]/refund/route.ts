import { NextResponse, type NextRequest } from "next/server";
import { logger } from "@/lib/observability";
import { authorizeConsole } from "@/lib/give/console-auth";
import { parseRefundBody, refundDonation } from "@/lib/give/console";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BYTES = 2_048;

/**
 * The Averentium Console refunds a gift, whole or in part (signed; contract in
 * docs/give.md). Idempotent on the body's requestKey: the same key answers the same refund.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return NextResponse.json(
      { error: "invalid", field: "body" },
      { status: 400, headers: NO_STORE },
    );
  }
  if (raw.length > MAX_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 413, headers: NO_STORE });
  }
  const verdict = await authorizeConsole(req.headers, raw);
  if (!verdict.ok) {
    logger.warn("averentium.refund.refused", { reason: verdict.reason });
    return NextResponse.json(
      {
        error:
          verdict.status === 404
            ? "not_found"
            : verdict.status === 409
              ? "replayed"
              : "unauthorized",
      },
      { status: verdict.status, headers: NO_STORE },
    );
  }
  const body = parseRefundBody(raw);
  if ("invalid" in body) {
    return NextResponse.json(
      { error: "invalid", field: body.invalid },
      { status: 400, headers: NO_STORE },
    );
  }
  if (body.donationId !== id) {
    return NextResponse.json(
      { error: "invalid", field: "donationId" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const result = await refundDonation(body);
    logger.info("averentium.refund.answered", { status: result.status });
    return NextResponse.json(result.body, { status: result.status, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
