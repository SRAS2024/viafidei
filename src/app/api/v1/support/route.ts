import { NextResponse, type NextRequest } from "next/server";
import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { negotiateLocale } from "@/lib/i18n/negotiate";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { getClientIp, getClientIpOrNull } from "@/lib/security/request";
import type { SupportChannel } from "@/lib/support/fields";
import { processSupportRequest, statusFor } from "@/lib/support/handle";
import { memberFromBearer } from "@/lib/support/member";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Support requests from the iOS and Android apps.
 *
 *   POST /api/v1/support
 *   Content-Type: application/json
 *   Authorization: Bearer <app token>      (optional: a signed-in member)
 *   { "name", "email", "subject", "message", "locale"?, "channel": "ios" | "android" }
 *
 * A signed-in member's name, address and language come from the account and the typed
 * ones are ignored. Without a token the request is a visitor's, under a visitor's
 * limits. A token that is not (or no longer) valid is refused with 401, so the app can
 * sign in again rather than send as somebody else. Cookies are never read here, so no
 * other site can send a request in a member's name.
 *
 * Answers (JSON): 201 { ok: true, outcome: "filed", number } · 202 { ok: true,
 * outcome: "queued" } (stored; reaches the desk shortly) · 400 { ok: false, outcome:
 * "invalid", field } · 401 { ok: false, outcome: "unauthorized" } · 413 · 429 { ok:
 * false, outcome: "rate" | "busy" } · 503 { ok: false, outcome: "server" }.
 */

const MAX_BODY_BYTES = 32 * 1024;

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;

  const auth = req.headers.get("authorization");
  let member = null;
  if (auth) {
    const match = /^Bearer\s+(\S{16,512})$/i.exec(auth.trim());
    member = match ? await memberFromBearer(match[1]!) : null;
    if (!member) return json({ ok: false, outcome: "unauthorized" }, 401);
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return json({ ok: false, outcome: "invalid" }, 400);
  }
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    return json({ ok: false, outcome: "too_large" }, 413);
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("shape");
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, outcome: "invalid" }, 400);
  }

  const channel: SupportChannel = body.channel === "android" ? "android" : "ios";
  const locale: Locale =
    typeof body.locale === "string" && isSupportedLocale(body.locale)
      ? body.locale
      : negotiateLocale(req.headers.get("accept-language"));

  try {
    const result = await processSupportRequest({
      raw: { name: body.name, email: body.email, subject: body.subject, message: body.message },
      member,
      ip: getClientIp(req),
      visitorIp: getClientIpOrNull(req),
      channel,
      locale,
      requestId,
    });
    const ok = result.outcome === "filed" || result.outcome === "queued";
    return json(
      {
        ok,
        outcome: result.outcome,
        ...(result.number ? { number: result.number } : {}),
        ...(result.field ? { field: result.field } : {}),
      },
      statusFor(result.outcome),
    );
  } catch (error) {
    logger.error("support.request.failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return json({ ok: false, outcome: "server" }, 503);
  }
}
