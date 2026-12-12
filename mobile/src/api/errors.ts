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
