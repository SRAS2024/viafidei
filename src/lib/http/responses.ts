import { NextResponse } from "next/server";
import { REQUEST_ID_HEADER } from "@/lib/observability";

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid"
  | "too_large"
  | "rate_limited"
  | "server_error";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  invalid: 400,
  too_large: 413,
  rate_limited: 429,
  server_error: 500,
};

export function jsonOk<T extends Record<string, unknown>>(data?: T): NextResponse {
  return NextResponse.json({ ok: true, ...(data ?? {}) }, { status: 200 });
}

/** Whole seconds until a moment, never less than one: what a Retry-After header holds. */
export function secondsUntil(moment: number, now: number = Date.now()): number {
  return Math.max(1, Math.ceil((moment - now) / 1000));
}

type ErrorOptions = { message?: string; details?: unknown; status?: number; requestId?: string };

/**
 * A change that was made on an older version than the one there is (src/lib/data/versions.ts).
 * `details` holds that one, as its GET gives it, so that the form can show it.
 */
export const changedElsewhere = (present: { entry: object } | { goal: object }): NextResponse =>
  errorAnswer("conflict", { message: "changed_elsewhere", details: present });

/** A 429 is answered by tooManyRequests(), which says when to come back. */
export function jsonError(
  code: Exclude<ApiErrorCode, "rate_limited">,
  options: ErrorOptions = {},
): NextResponse {
  return errorAnswer(code, options);
}

/**
 * 429 for a limit that is full, always with when to come back: the Retry-After header, and
 * `details.retryAfterSeconds` for a page's own script. `until` is the limit as rateLimit()
 * answered it, or the seconds themselves.
 */
export function tooManyRequests(
  until: { resetAt: number } | { retryAfterSeconds: number },
  options: Omit<ErrorOptions, "details" | "status"> = {},
): NextResponse {
  const retryAfterSeconds =
    "resetAt" in until ? secondsUntil(until.resetAt) : until.retryAfterSeconds;
  const res = errorAnswer("rate_limited", { ...options, details: { retryAfterSeconds } });
  res.headers.set("Retry-After", String(retryAfterSeconds));
  return res;
}

function errorAnswer(code: ApiErrorCode, options: ErrorOptions): NextResponse {
  const status = options.status ?? STATUS_BY_CODE[code];
  const body: Record<string, unknown> = { ok: false, error: code };
  if (options.message) body.message = options.message;
  if (options.details !== undefined) body.details = options.details;
  // Surface the request id in the body so a user reporting an error can
  // hand the operator a value that connects directly to the structured
  // log line for the failed request. Mirror it onto the response header
  // too so curl / browser network panels show the same id without needing
  // to parse the body. Safe to expose: the id is generated per request
  // and carries no PII.
  if (options.requestId) body.requestId = options.requestId;
  const init: { status: number; headers?: Record<string, string> } = { status };
  if (options.requestId) {
    init.headers = { [REQUEST_ID_HEADER]: options.requestId };
  }
  return NextResponse.json(body, init);
}
