import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { reportSuspiciousActivity } from "@/lib/security/security-events";
import { evaluateAdminTrust } from "@/lib/security/admin-trust";
import { recordTamperEvent } from "@/lib/security/tamper-counter";
import { getClientIp, getUserAgent } from "@/lib/security/request";
import { readJsonBody } from "@/lib/http/request-body";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Endpoint for the client-side tamper-detection script, which runs on the admin pages
 * only (SecurityTamperDetector in src/app/admin/layout.tsx). The browser pings here when
 * it spots one of the documented categories of unauthorised behavior.
 *
 * Only a signed-in administrator's browser (password and second factor, the session
 * still alive) may report. Anyone else gets 401 and nothing is recorded or sent: before
 * this rule, a script could post here with the site's Origin and have the site email
 * the administrator thousands of "Security Breach" alerts an hour carrying its own words,
 * spending the sending allowance that admin sign-in codes and reset links share.
 *
 * What a browser reports cannot be checked by the server, so it is never a Security
 * Breach and never carries a ban link (which here could only ban the administrator's own
 * device). The server classifies it:
 *
 *   * Just opening devtools (`client_devtools_open`) is benign — a single isolated event
 *     does not page the admin. SUSTAINED probing (more than 3 within a 10-minute window
 *     from the same IP + device) is Suspicious Activity.
 *
 *   * Reported manipulation (DOM tamper, state tamper, storage tamper, CSP violation,
 *     unauthorised action) is Suspicious Activity at once.
 *
 * Reports are deduplicated by kind (the page they name is the browser's word, so it is
 * not part of the key), and their emails share one site-wide hourly allowance
 * (RATE_POLICIES.clientSecurityAlerts); everything past it is still recorded.
 */
const MAX_DETAIL_ENTRIES = 8;

const PayloadSchema = z.object({
  // One of the documented categories. Anything else is rejected.
  kind: z.enum([
    "client_devtools_open",
    "client_dom_tamper",
    "client_state_tamper",
    "client_storage_tamper",
    "client_csp_violation",
    "client_unauthorized_action",
  ]),
  /** Short human-readable summary of what was observed. */
  summary: z.string().min(1).max(500),
  /** Browser route the event was observed on. Stripped to a path. */
  route: z.string().max(500).optional(),
  /** A few details the client provides — string values only, each cut to 300 characters. */
  detail: z
    .record(
      z.string().max(64),
      z.string().transform((value) => value.slice(0, 300)),
    )
    .refine((detail) => Object.keys(detail).length <= MAX_DETAIL_ENTRIES, {
      message: "too_many_details",
    })
    .optional(),
});

/** Reported manipulation: Suspicious Activity on the first report. */
const ACTIVE_TAMPER_KINDS = new Set([
  "client_dom_tamper",
  "client_state_tamper",
  "client_storage_tamper",
  "client_csp_violation",
  "client_unauthorized_action",
]);

/** The path part of what the browser named (no query or fragment), or nothing. */
function pathOnly(route: string | undefined): string | undefined {
  if (!route) return undefined;
  const path = (route.split(/[?#]/)[0] ?? "").trim();
  return path.startsWith("/") ? path.slice(0, 200) : undefined;
}

export async function POST(req: NextRequest) {
  // A signed-in administrator only; nobody else's report is read, recorded or mailed.
  // The detector reports on its own (every minute while devtools look open), so a report
  // is not the administrator's activity: it never keeps an idle session alive.
  const trust = await evaluateAdminTrust(req, { slideIdleWindow: false });
  if (!trust.trusted) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  // Cap the body (64 KiB default) before JSON parsing and schema validation, so an
  // oversized payload — e.g. a `detail` record with hundreds of thousands of entries —
  // cannot make the parser or zod allocate without bound (GHSA-mrhx-c7xc-m3w5 class).
  // Real reports from SecurityTamperDetector are well under 2 KiB.
  const body = await readJsonBody(req);
  if (!body.ok) {
    return body.reason === "too_large"
      ? NextResponse.json({ ok: false, error: "too_large" }, { status: 413 })
      : NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const parsed = PayloadSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 400 });
  }

  const ip = getClientIp(req);
  const userAgent = getUserAgent(req);
  const deviceCredential = req.cookies.get(DEVICE_CREDENTIAL_COOKIE)?.value ?? null;
  const reporter = trust.admin.adminSessionId ?? trust.admin.username;
  const limit = await rateLimit(`security-event:${reporter}`, RATE_POLICIES.adminWrite, {
    ipAddress: ip,
  });
  if (!limit.ok) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  const baseInput = {
    kind: parsed.data.kind,
    summary: parsed.data.summary,
    ipAddress: ip ?? undefined,
    userAgent: userAgent ?? undefined,
    route: pathOnly(parsed.data.route),
    deviceCredential: deviceCredential ?? undefined,
    attemptedAction: parsed.data.kind,
    adminAccount: true,
    detail: parsed.data.detail,
    source: "client" as const,
  };

  if (ACTIVE_TAMPER_KINDS.has(parsed.data.kind)) {
    await reportSuspiciousActivity({
      ...baseInput,
      recommendedAction:
        "This was reported by the administrator's own browser while signed in, and the server cannot confirm it. A browser extension, a translation tool or a screen reader add-on can cause it; if none of those explains it, sign out everywhere and change the administrator password.",
    });
    return NextResponse.json({ ok: true, classification: "Suspicious" });
  }

  // Devtools-open: only escalate on sustained probing.
  const tamper = recordTamperEvent({
    ipAddress: ip ?? null,
    deviceCredential: deviceCredential ?? null,
  });
  if (tamper.classification === "suspicious") {
    await reportSuspiciousActivity({
      ...baseInput,
      summary: `Sustained client tamper probing — ${tamper.count} events within ${Math.round(tamper.windowMs / 60000)} minutes (${parsed.data.summary})`,
      recommendedAction:
        "Investigate whether the device is running a legitimate admin tool or an attempted probe.",
    });
    return NextResponse.json({ ok: true, classification: "Suspicious" });
  }

  // Isolated benign event — log only, no admin alert.
  return NextResponse.json({ ok: true, classification: "benign" });
}
