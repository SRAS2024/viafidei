import { NextResponse, type NextRequest } from "next/server";
import { logger } from "@/lib/observability";
import { authorizeConsole } from "@/lib/give/console-auth";
import { listDonations, parseListQuery } from "@/lib/give/console";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The Averentium Console's list of gifts (signed; contract in docs/give.md): newest first,
 * a cursor for the next page, and the totals of the whole date range.
 */
export async function GET(req: NextRequest) {
  const target = `${req.nextUrl.pathname}${req.nextUrl.search}`;
  const verdict = await authorizeConsole(req.headers, target);
  if (!verdict.ok) {
    logger.warn("averentium.donations.refused", { reason: verdict.reason });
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
  const query = parseListQuery(req.nextUrl.searchParams);
  if ("invalid" in query) {
    return NextResponse.json(
      { error: "invalid", field: query.invalid },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const page = await listDonations(query);
    return NextResponse.json({ v: 1, ...page }, { status: 200, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}
