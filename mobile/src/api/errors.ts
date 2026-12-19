import { asksAgain } from "./again";
import type { ApiErrorCode } from "./types";

/** One thing in a request that the server could not take: which field, and why (for a log). */
export type ApiIssue = { path: string; message?: string };

/** A 400's `issues` (docs/api-v1.md §1.5) as they came: only what has the shape of one. */
function issuesOf(value: unknown): ApiIssue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((issue: unknown) => {
    const { path, message } = (issue ?? {}) as { path?: unknown; message?: unknown };
    if (typeof path !== "string") return [];
    return [{ path, ...(typeof message === "string" ? { message } : {}) }];
  });
}

/** Every failure the app shows, with the server's code (§1.5) or "offline". */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly reason?: string;
  readonly retryAfter?: number;
  /** A wrong email code: the tries the account's live codes still allow (§7.6). */
  readonly triesLeft?: number;
  /** What a 400 found wrong in the request, field by field; empty when it named nothing. */
  readonly issues: readonly ApiIssue[];
  /**
   * The server certainly did not do what was asked: the member's login could not be renewed
   * first, so the request never went out. Without this, a request that got no answer may have
   * been done all the same.
   */
  readonly notSent: boolean;

  constructor(
    code: ApiErrorCode,
    status: number,
    opts: {
      reason?: string;
      retryAfter?: number;
      message?: string;
      triesLeft?: number;
      /** The answer's own `issues`, unread. */
      issues?: unknown;
      notSent?: boolean;
    } = {},
  ) {
    super(opts.message ?? code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.reason = opts.reason;
    this.retryAfter = opts.retryAfter;
    this.triesLeft = opts.triesLeft;
    this.issues = issuesOf(opts.issues);
    this.notSent = opts.notSent ?? false;
  }
}

const BY_STATUS: Record<number, ApiErrorCode> = {
  400: "invalid_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  410: "withdrawn",
  422: "unprocessable",
  429: "rate_limited",
  500: "server_error",
  503: "unavailable",
};

export function codeForStatus(status: number): ApiErrorCode {
  return BY_STATUS[status] ?? (status >= 500 ? "server_error" : "invalid_request");
}

/** The reason of an "unavailable" that the host gave in the API's place (hostRefused). */
export const HOST_REFUSED = "host";

/** What a refusal came with: enough to tell the API's own answer from the host's. */
export type RefusalSeen = {
  status: number;
  headers: Pick<Headers, "get">;
  /** The answer's JSON; undefined where it had none (an HTML page). */
  json: unknown;
};

/** The API's own refusal: `{ error: { code, … } }` (docs/api-v1.md §1.5). */
const fromTheApi = (json: unknown): boolean => {
  const error = (json as { error?: unknown } | null | undefined)?.error;
  return Boolean(error) && typeof error === "object";
};

/**
 * Pure and tested (1.5): the answer came from what stands in front of Via Fidei, not from it,
 * and says nothing of what was asked for. While the website is down, Railway's edge answers every
 * request itself: `404 Application not found`, with `x-railway-fallback`. Taken for "not found",
 * it made saved pages say they had moved, and dropped what was kept of them (December 2026). Such
 * an answer is "unavailable": asked again, and the phone's copy is shown meanwhile.
 *
 * A 404 or 410 says that something is not there only when the API says it, with its own
 * `{ error: { … } }`; or when it is the website's own "not found" page (HTML, with the website's
 * `x-request-id`), the answer of an older website that has no such address at all.
 *
 * Only a 404 or 410 is the host's in this sense, with `x-railway-fallback` or without the API's
 * body. Railway puts the same header on a 502 ("Application failed to respond"), which may come
 * after the website has had the request, and done it: that is the website's own failure, as in
 * 1.4 (a write is not sent again by itself, and may have been done).
 */
export function hostRefused({ status, headers, json }: RefusalSeen): boolean {
  if (status !== 404 && status !== 410) return false;
  const fallback = headers.get("x-railway-fallback");
  if (fallback !== null && fallback.trim().toLowerCase() !== "false") return true;
  if (fromTheApi(json)) return false;
  const html = /\btext\/html\b/i.test(headers.get("Content-Type") ?? "");
  return !(html && headers.get("x-request-id") !== null);
}

/** The error that stands for a host's refusal: nothing was done, and it is asked again later. */
export const hostRefusal = (): ApiError =>
  new ApiError("unavailable", 503, { reason: HOST_REFUSED, notSent: true });

/**
 * Round 4: why a change was never sent, when this phone asked the system just before and found
 * itself offline (an account change, the photo, Log out of every device). It is told in the
 * offline words whatever else is known. A change that never went out because no answer came to
 * renew the login is the website's not answering, while the phone is online.
 */
export const PHONE_OFFLINE = "phone_offline";

/** The error for a change this phone found itself offline to send (PHONE_OFFLINE). */
export const phoneOffline = (): ApiError =>
  new ApiError("offline", 0, { reason: PHONE_OFFLINE, notSent: true });

/**
 * Pure and tested: the server holds this write until the member accepts the current Terms &
 * Conditions (403 `agreement_required`, docs/api-v1.md §7.5).
 */
export function isAgreementHold(e: unknown): boolean {
  return e instanceof ApiError && e.status === 403 && e.reason === "agreement_required";
}

/**
 * Pure and tested: the first field of a form that a 400 names, or null when it names none of
 * them. `fields`, in the order of the page: the field's name in the request, and what the form
 * makes of it.
 */
export function refusedField<F>(e: unknown, fields: Readonly<Record<string, F>>): F | null {
  if (!(e instanceof ApiError)) return null;
  const named = new Set(e.issues.map((issue) => issue.path));
  const at = Object.keys(fields).find((path) => named.has(path));
  return at === undefined ? null : fields[at]!;
}

/**
 * Why the website's answer could not be had. "busy": too many requests; "soon": the same, and a
 * page asks again by itself in a moment (again.ts).
 */
export type Problem = "offline" | "busy" | "soon" | "server";

/** Pure and tested: the problem behind a failure; null when the website answered: it has none. */
export function problemIn(e: ApiError): Problem | null {
  if (e.code === "offline") return "offline";
  if (e.status === 429) return asksAgain(e) ? "soon" : "busy";
  return e.status === 404 || e.status === 410 ? null : "server";
}

/** Why something asked for the member did not work, in the few ways the pages tell apart. */
export type CallFailure =
  /** No answer came: no internet, or an answer lost on the way (the server may have done it). */
  | "offline"
  /** An older server: it has nothing of the kind for the app yet. */
  | "unavailable"
  /** What was asked about is no longer there. */
  | "missing"
  | "rate_limited"
  | "invalid"
  /** The current Terms & Conditions are waiting to be accepted. */
  | "agreement"
  | "server";

/** Pure and tested: the failure of a call; `notFound` is what a 404 means at that address. */
export function failureOf<N extends "unavailable" | "missing">(
  e: unknown,
  notFound: N,
): Exclude<CallFailure, "unavailable" | "missing"> | N {
  if (!(e instanceof ApiError)) return "server";
  if (e.code === "offline") return "offline";
  if (isAgreementHold(e)) return "agreement";
  switch (e.status) {
    case 404:
      return notFound;
    case 429:
      return "rate_limited";
    case 400:
    case 413:
      return "invalid";
    default:
      return "server";
  }
}
