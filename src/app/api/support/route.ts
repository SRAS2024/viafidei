import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "@/lib/i18n/server";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { evaluateCsrf } from "@/lib/security/csrf";
import { getClientIp, getClientIpOrNull, redirectTo } from "@/lib/security/request";
import {
  SUPPORT_FORM_PROOF_FIELD,
  SUPPORT_FORM_TOKEN_FIELD,
  SUPPORT_FORM_TRAP_FIELD,
  type SupportOutcome,
} from "@/lib/support/fields";
import { checkSupportForm, issueSupportFormToken } from "@/lib/support/form-guard";
import {
  headersFor,
  processSupportRequest,
  statusFor,
  type SupportAnswer,
} from "@/lib/support/handle";
import { memberFromSession } from "@/lib/support/member";

// Signing and encryption need node:crypto.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The Support page's form (app/support). The page's script posts it with
 * `Accept: application/json` and reads the answer in place, so nothing typed is lost; a
 * post without that header (a browser whose script never ran) is answered with a
 * redirect back to the page carrying the outcome.
 *
 * Guards, in order: the request must come from this site (Origin, else Referer), then
 * the form's own guards (@/lib/support/form-guard), then the fields and the allowances
 * (@/lib/support/handle).
 */

function wantsJson(req: NextRequest): boolean {
  return (req.headers.get("accept") ?? "").includes("application/json");
}

function answer(req: NextRequest, result: SupportAnswer): Response {
  if (wantsJson(req)) {
    const body: Record<string, unknown> = {
      ok: result.outcome === "filed" || result.outcome === "queued",
      outcome: result.outcome,
    };
    if (result.number) body.number = result.number;
    if (result.field) body.field = result.field;
    // Every answer but success carries a fresh note: the old one may already be spent
    // (the allowance takes it before the limits and the desk answer), so the reader's
    // next press, after fixing a field or waiting, is a new copy and never "retry".
    if (!body.ok) body.formToken = issueSupportFormToken();
    return NextResponse.json(body, {
      status: statusFor(result.outcome),
      headers: headersFor(result),
    });
  }
  const query = new URLSearchParams();
  if (result.outcome === "filed" || result.outcome === "queued") {
    query.set("sent", "1");
    if (result.number) query.set("n", result.number);
  } else {
    query.set("error", result.outcome);
    if (result.field) query.set("field", result.field);
  }
  return redirectTo(req, `/support?${query.toString()}`);
}

const refused = (outcome: SupportOutcome): SupportAnswer => ({ outcome });

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  const csrf = evaluateCsrf(req);
  if (!csrf.ok) {
    logger.warn("support.request.refused", { requestId, reason: `csrf_${csrf.reason}` });
    return answer(req, refused("retry"));
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return answer(req, refused("retry"));
  }

  const check = checkSupportForm({
    token: form.get(SUPPORT_FORM_TOKEN_FIELD),
    trap: form.get(SUPPORT_FORM_TRAP_FIELD),
    proof: form.get(SUPPORT_FORM_PROOF_FIELD),
  });
  if (!check.ok) {
    logger.warn("support.request.refused", { requestId, reason: check.reason });
    return answer(req, refused("retry"));
  }

  try {
    const result = await processSupportRequest({
      raw: {
        name: form.get("name"),
        email: form.get("email"),
        subject: form.get("subject"),
        message: form.get("message"),
      },
      member: await memberFromSession(),
      ip: getClientIp(req),
      visitorIp: getClientIpOrNull(req),
      userAgent: req.headers.get("user-agent"),
      channel: "site",
      locale: await getLocale(),
      formNonce: check.nonce,
      requestId,
    });
    return answer(req, result);
  } catch (error) {
    logger.error("support.request.failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return answer(req, refused("server"));
  }
}
