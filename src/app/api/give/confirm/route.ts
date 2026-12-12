import { NextResponse, type NextRequest } from "next/server";
import { evaluateCsrf } from "@/lib/security/csrf";
import { rateLimit } from "@/lib/security/rate-limit";
import { getEdgeClientIp } from "@/lib/security/request";
import { issueGiveFormToken } from "@/lib/give/form-guard";
import { refreshGift } from "@/lib/give/intent";
import { giveStatusFor } from "@/lib/give/request";
import { secondsUntil } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * After the card's bank asked for 3-D Secure: the page says which gift, and the server
 * asks Stripe how it stands. The page is told succeeded, processing, or one generic
 * "declined" (a step left unfinished included), never Stripe's reason.
 */
export async function POST(req: NextRequest) {
  if (!evaluateCsrf(req).ok) {
    return NextResponse.json({ ok: false, outcome: "retry" }, { status: 400 });
  }
  // A person confirms a gift or two; this keeps a script from using the route to make
  // Via Fidei ask Stripe over and over.
  const allowed = await rateLimit(`give-confirm:${getEdgeClientIp(req)}`, {
    windowMs: 60_000,
    max: 20,
  });
  if (!allowed.ok) {
    return NextResponse.json(
      { ok: false, outcome: "rate", formToken: issueGiveFormToken() },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(secondsUntil(allowed.resetAt)),
        },
      },
    );
  }
  let donationId: unknown;
  try {
    donationId = ((await req.json()) as { donationId?: unknown }).donationId;
  } catch {
    donationId = null;
  }
  if (typeof donationId !== "string" || !/^[0-9a-f-]{36}$/.test(donationId)) {
    return NextResponse.json(
      { ok: false, outcome: "invalid", formToken: issueGiveFormToken() },
      { status: 400 },
    );
  }
  const gift = await refreshGift(donationId);
  const outcome =
    gift?.status === "succeeded"
      ? "succeeded"
      : gift?.status === "processing"
        ? "processing"
        : "declined";
  const ok = outcome !== "declined";
  return NextResponse.json(
    ok ? { ok, outcome, donationId } : { ok, outcome, formToken: issueGiveFormToken() },
    { status: giveStatusFor(outcome), headers: { "Cache-Control": "no-store" } },
  );
}
