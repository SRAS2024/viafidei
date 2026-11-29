import type { ApiErrorCode } from "./types";

/** Every failure the app shows, with the server's code (§1.5) or "offline". */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly reason?: string;
  readonly retryAfter?: number;

  constructor(
    code: ApiErrorCode,
    status: number,
    opts: { reason?: string; retryAfter?: number; message?: string } = {},
  ) {
    super(opts.message ?? code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.reason = opts.reason;
    this.retryAfter = opts.retryAfter;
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
