import type { ApiErrorCode } from "./types";

/** Every failure the app shows, with the server's code (§1.5) or "offline". */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly reason?: string;
  readonly retryAfter?: number;
  /** A wrong email code: the tries the account's live codes still allow (§7.6). */
  readonly triesLeft?: number;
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

/** The translation key the app shows for an error (messages from the server are for logs only). */
export function errorMessageKey(
  code: ApiErrorCode,
): "error.generic" | "error.rateLimited" | "error.withdrawn" | "offline.nothingSaved" {
  switch (code) {
    case "offline":
      return "offline.nothingSaved";
    case "rate_limited":
      return "error.rateLimited";
    case "withdrawn":
      return "error.withdrawn";
    default:
      return "error.generic";
  }
}
