import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { evaluateCsrf } from "@/lib/security/csrf";
import { getEdgeClientIp, getUserAgent } from "@/lib/security/request";
import type { GiveOutcome } from "@/lib/give/config";
import { checkGiveForm, issueGiveFormToken } from "@/lib/give/form-guard";
import { startGift } from "@/lib/give/intent";
import { GIVE_BODY_MAX_BYTES, giveStatusFor, parseGiveBody } from "@/lib/give/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEVICE_COOKIE = "vf_dev_id";

/** An hour whichever limit refused, so that the wait does not tell which one it was. */
const RETRY_AFTER_SECONDS = "3600";

/**
 * Starts (and confirms) one gift from the Give page's script: JSON in, JSON out. Guards,
 * in order: this site's own origin, the size, the form's note / proof / trap, the strict
 * body, then the card-testing guard and Stripe (@/lib/give/intent). Every answer that is
 * not a success carries a fresh form note, so the donor's next press is a new copy of the
 * form; none says why a gift was refused beyond the generic outcome.
 */
function answer(outcome: GiveOutcome, extra: Record<string, unknown> = {}): Response {
  const ok = outcome === "succeeded" || outcome === "processing" || outcome === "requires_action";
  const body: Record<string, unknown> = { ok, outcome, ...extra };
  if (!ok) body.formToken = issueGiveFormToken();
  const status = giveStatusFor(outcome);
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(status === 429 ? { "Retry-After": RETRY_AFTER_SECONDS } : {}),
    },
  });
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  if (!evaluateCsrf(req).ok) return answer("retry");
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > GIVE_BODY_MAX_BYTES) return answer("invalid");
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return answer("retry");
  }
  if (raw.length > GIVE_BODY_MAX_BYTES) return answer("invalid");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return answer("invalid");
  }
  const body = parseGiveBody(json);
  if ("invalid" in body) {
    logger.info("give.intent.refused", { requestId, reason: `invalid_${body.invalid}` });
    return answer("invalid");
  }
  const form = checkGiveForm({ token: body.formToken, trap: body.trap, proof: body.formProof });
  if (!form.ok) {
    logger.info("give.intent.refused", { requestId, reason: form.reason });
    return answer("retry");
  }
  const result = await startGift({
    giftCents: body.giftCents,
    coverFee: body.coverFee,
    email: body.email,
    locale: await getLocale(),
    paymentMethodId: body.paymentMethodId,
    radarSession: body.radarSession,
    formNonce: form.nonce,
    client: {
      // The address Railway's edge saw, never a client-written X-Forwarded-For entry.
      ip: getEdgeClientIp(req),
      userAgent: getUserAgent(req),
      deviceCredential: req.cookies.get(DEVICE_COOKIE)?.value ?? null,
    },
  });
  logger.info("give.intent.answered", {
    requestId,
    outcome: result.outcome,
    reason: result.reason,
  });
  const extra: Record<string, unknown> = {};
  if (result.donationId) extra.donationId = result.donationId;
  if (result.clientSecret) extra.clientSecret = result.clientSecret;
  return answer(result.outcome, extra);
}
