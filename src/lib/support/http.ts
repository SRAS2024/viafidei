import type { NextRequest } from "next/server";
import { writeAudit } from "@/lib/audit";
import type { AdminPrincipal } from "@/lib/auth/admin";
import { isFormPost } from "@/lib/http";
import { readCappedBody } from "@/lib/http/capped-body";
import { logger } from "@/lib/observability";
import { rateLimit, RATE_POLICIES, type RatePolicyName } from "@/lib/security/rate-limit";
import { getClientIpOrNull, getUserAgent } from "@/lib/security/request";
import { supportActor, type SupportActor } from "./actor";
import { ticketCode, ticketHref } from "./labels";
import { SUPPORT_HOME } from "./list-names";
import {
  SUPPORT_DONE,
  SUPPORT_ERRORS,
  SUPPORT_ERROR_STATUS,
  type SupportDone,
  type SupportError,
} from "./outcomes";
import { findTicket } from "./tickets";

/**
 * What every /api/admin/support route shares once `gateAdminApiCall` has let the admin in: one
 * dialect of answer, the limits, the audit row, and finding the ticket a path names.
 *
 * The answer is JSON, `{ ok: true, done, message, …data }` or `{ ok: false, code, error }` with
 * the status in `SUPPORT_ERROR_STATUS` (`error` is the finished sentence). A plain form posted
 * without JavaScript is sent back to its page with `?done=<code>` or `?error=<code>`, which the
 * page turns into its status or alert line; one that says `Accept: application/json`, as a
 * `fetch` of an upload does, gets the JSON. Nothing a request carried is ever echoed back.
 */

/** The longest body a reply, a note or a draft can arrive in (20,000 characters of markup in UTF-8, and the rest of the JSON). */
export const TEXT_BODY_BYTES = 128 * 1024;

type SupportPolicy = Extract<RatePolicyName, `support${string}`>;
export type Fields = Record<string, string>;

export class SupportCall {
  readonly actor: SupportActor;
  /** Where a plain form is sent back to. */
  back: string = SUPPORT_HOME;

  constructor(
    readonly req: NextRequest,
    admin: AdminPrincipal,
  ) {
    this.actor = supportActor(admin);
  }

  private get redirects(): boolean {
    if (!isFormPost(this.req)) return false;
    return !(this.req.headers.get("accept") ?? "").toLowerCase().includes("application/json");
  }

  private sendBack(path: string): Response {
    // A path, never an address: behind the proxy the server's own origin is not the site's.
    return new Response(null, {
      status: 303,
      headers: { Location: path, "Cache-Control": "no-store" },
    });
  }

  done(
    code: SupportDone,
    options: { message?: string; back?: string; data?: Record<string, unknown> } = {},
  ): Response {
    if (this.redirects) return this.sendBack(withCode(options.back ?? this.back, "done", code));
    return Response.json(
      { ok: true, done: code, message: options.message ?? SUPPORT_DONE[code], ...options.data },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  failed(code: SupportError, data: Record<string, unknown> = {}): Response {
    if (this.redirects) return this.sendBack(withCode(this.back, "error", code));
    return Response.json(
      { ok: false, code, error: SUPPORT_ERRORS[code], ...data },
      { status: SUPPORT_ERROR_STATUS[code], headers: { "Cache-Control": "no-store" } },
    );
  }

  /** Counts one use; true while under the limit. */
  async under(policy: SupportPolicy): Promise<boolean> {
    const taken = await rateLimit(`${policy}:${this.actor.id}`, RATE_POLICIES[policy]);
    return taken.ok;
  }

  /** The body's fields as text, from JSON or a plain form; null when it is neither, or too long. */
  async fields(): Promise<Fields | null> {
    const raw = await readCappedBody(this.req, TEXT_BODY_BYTES).catch(() => null);
    if (raw === null) return null;
    if (isFormPost(this.req)) {
      const form = await formFrom(this.req, raw);
      if (form === null) return null;
      return Object.fromEntries(
        [...form].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
      );
    }
    try {
      const json: unknown = JSON.parse(raw.toString("utf8"));
      if (json === null || typeof json !== "object" || Array.isArray(json)) return null;
      return Object.fromEntries(
        Object.entries(json).flatMap(([name, value]) =>
          typeof value === "string"
            ? [[name, value]]
            : typeof value === "boolean"
              ? [[name, String(value)]]
              : [],
        ),
      );
    } catch {
      return null;
    }
  }

  /** What was done, and to which ticket: never what anybody wrote. */
  async record(action: string, ticketId: string, details: Record<string, unknown>): Promise<void> {
    await writeAudit({
      action,
      entityType: "SupportTicket",
      entityId: ticketId,
      actorUsername: this.actor.handle,
      ipAddress: getClientIpOrNull(this.req),
      userAgent: getUserAgent(this.req),
      newValue: details as never,
    });
  }
}

export async function formFrom(req: Request, raw: Buffer): Promise<FormData | null> {
  try {
    return await new Response(new Uint8Array(raw), {
      headers: { "content-type": req.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return null;
  }
}

function withCode(path: string, key: "done" | "error", code: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(code)}`;
}

/** One request, whatever goes wrong in it answered and logged. */
export async function answerSupport(
  req: NextRequest,
  admin: AdminPrincipal,
  run: (call: SupportCall) => Promise<Response>,
): Promise<Response> {
  const call = new SupportCall(req, admin);
  try {
    return await run(call);
  } catch (error) {
    // Its name alone: a database error's text can quote what somebody wrote.
    logger.error("support.admin.failed", {
      path: req.nextUrl.pathname,
      error: error instanceof Error ? error.name : "unknown",
    });
    return call.failed("failed");
  }
}

/** The ticket a path names, as a route needs it. */
export type NamedTicket = { id: string; code: string; spam: boolean };

/**
 * One request about the ticket its path names, by label ("V12", "S2") or by id, which is what
 * the console's own pages send. `limit` is counted first.
 */
export function answerTicket(
  req: NextRequest,
  admin: AdminPrincipal,
  params: Promise<{ number: string }>,
  limit: SupportPolicy,
  run: (call: SupportCall, ticket: NamedTicket) => Promise<Response>,
): Promise<Response> {
  return answerSupport(req, admin, async (call) => {
    if (!(await call.under(limit))) return call.failed("rate");
    const row = await findTicket((await params).number);
    if (row === null) return call.failed("not_found");
    call.back = ticketHref(row);
    return run(call, { id: row.id, code: ticketCode(row), spam: row.spamAt !== null });
  });
}

/** The key the console made for one press of a button (a uuid), so a press sent twice counts once. */
export function requestKey(
  req: NextRequest,
  fields: Fields,
): { ok: true; key?: string } | { ok: false } {
  const given = fields["requestKey"] ?? req.headers.get("idempotency-key");
  if (given === null || given === undefined || given === "") return { ok: true };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuid.test(given) ? { ok: true, key: given.toLowerCase() } : { ok: false };
}
