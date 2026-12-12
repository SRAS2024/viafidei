import { NextResponse, type NextRequest } from "next/server";
import { isSupportedLocale, type Locale } from "@/lib/i18n/locales";
import { negotiateLocale } from "@/lib/i18n/negotiate";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { getClientIp, getClientIpOrNull } from "@/lib/security/request";
import type { SupportChannel } from "@/lib/support/fields";
import { headersFor, processSupportRequest, statusFor } from "@/lib/support/handle";
import { memberFromBearer } from "@/lib/support/member";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Support requests from the iOS and Android apps.
 *
 *   POST /api/v1/support
 *   Content-Type: application/json
 *   Authorization: Bearer <app token>      (optional: a signed-in member)
 *   { "name", "email", "subject", "message", "locale"?, "channel": "ios" | "android",
 *     "clientId"? }
 *
 * A signed-in member's name, address and language come from the account and the typed
 * ones are ignored. Without a token, or with one that is not (or no longer) valid, the
 * request is a visitor's, under a visitor's limits, and the reply goes to the address
 * typed. Cookies are never read here, so no other site can send a request in a
 * member's name.
 *
 * `clientId` is the app's own id for this request. Sent again with the same words, because the
 * first answer was lost, it is the same request: one at the desk, with the number it had.
 *
 * Answers (JSON, docs/api-v1.md §7.13): 201 { ok: true, outcome: "filed", number, label? } · 202
 * { ok: true, outcome: "queued" } (stored; reaches the desk shortly) · 400 { ok: false,
 * outcome: "invalid", field } · 413 { ok: false, outcome: "too_large" } · 429 { ok: false,
 * outcome: "rate" | "busy" } with Retry-After · 503 { ok: false, outcome: "server" }.
 */

const MAX_BODY_BYTES = 32 * 1024;

/** An app's own id for a request. One that is not of this shape is left out, never refused. */
const CLIENT_ID = /^[A-Za-z0-9_-]{16,64}$/;

/** Whether the app that asks says it is 1.4 or later (`ViaFidei/1.4.0 (ios; 18.1)`). */
function readsLabels(userAgent: string | null): boolean {
  const match = /^ViaFidei\/(\d{1,4})\.(\d{1,4})/.exec(userAgent ?? "");
  if (!match) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major > 1 || (major === 1 && minor >= 4);
}

/**
 * The request's number ("V3") for the app that asks. The apps before 1.4 tell the member a
 * JSON number and nothing else: sent as text, they would show none. They, and whatever does
 * not say which app it is, get the number without its letter, and the label beside it.
 */
function forApps(number: string, userAgent: string | null): Record<string, number | string> {
  if (/^\d{1,15}$/.test(number)) return { number: Number(number) };
  const digits = /^[A-Z](\d{1,9})$/.exec(number)?.[1];
  if (digits === undefined || readsLabels(userAgent)) return { number };
  return { number: Number(digits), label: number };
}

function json(
  body: Record<string, unknown>,
  status: number,
  headers: Record<string, string> = { "Cache-Control": "no-store" },
) {
  return NextResponse.json(body, { status, headers });
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;

  // A token that resolves to a member sends as that member. Any other request, a token
  // that is not (or no longer) valid included, is a visitor's, under a visitor's limits:
  // a support request must never fail because an app was signed in, and the reply goes
  // to the address typed, so nothing is sent as somebody else.
  const auth = req.headers.get("authorization");
  const match = auth ? /^Bearer\s+(\S{16,512})$/i.exec(auth.trim()) : null;
  const member = match ? await memberFromBearer(match[1]!) : null;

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
      userAgent: req.headers.get("user-agent"),
      channel,
      locale,
      clientId:
        typeof body.clientId === "string" && CLIENT_ID.test(body.clientId) ? body.clientId : null,
      requestId,
    });
    const ok = result.outcome === "filed" || result.outcome === "queued";
    return json(
      {
        ok,
        outcome: result.outcome,
        ...(result.number ? forApps(result.number, req.headers.get("user-agent")) : {}),
        ...(result.field ? { field: result.field } : {}),
      },
      statusFor(result.outcome),
      headersFor(result),
    );
  } catch (error) {
    logger.error("support.request.failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return json({ ok: false, outcome: "server" }, 503);
  }
}
