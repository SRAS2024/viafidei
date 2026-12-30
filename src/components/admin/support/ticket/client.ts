import { SUPPORT_ERRORS, statedRefusal } from "@/lib/support/outcomes";

import type { AttachmentProp } from "./types";

/**
 * The Support pages' transport to the desk's routes (`/api/admin/support/…`): same origin, the
 * admin session's cookie, and `Accept: application/json` on every request, so a route that also
 * takes a plain HTML form answers in JSON rather than with its redirect.
 *
 * Every answer is the route's own: `{ ok: true, done, message, …data }`, or
 * `{ ok: false, code, error }` where `error` is a finished sentence from a closed set
 * (`lib/support/outcomes.ts`) that never repeats anything a person typed. The page shows that
 * sentence as it is.
 */

export interface DeskReply {
  /** The request went through and the route said ok. */
  ok: boolean;
  status: number;
  data: Record<string, unknown> | null;
}

/**
 * The ticket's API path: `/api/admin/support/tickets/<id><rest>`. By its id,
 * never its number: a ticket moved to Spam gives its number to the next one,
 * and a page left open must not answer whoever wrote that one.
 */
export function ticketApi(ticketId: string, rest = ""): string {
  return `/api/admin/support/tickets/${encodeURIComponent(ticketId)}${rest}`;
}

function parsed(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** What a `keepalive` request may carry, under the browsers' 64 KB allowance for all of them at once. */
const KEEPALIVE_BYTES = 60_000;

/** A JSON request; null only when it never reached the server. */
export async function deskRequest(
  path: string,
  init: {
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
    keepalive?: boolean;
  } = {},
): Promise<DeskReply | null> {
  try {
    const body = init.body === undefined ? undefined : JSON.stringify(init.body);
    // A save sent as the page goes away: the browser finishes it after the
    // page is gone — for a body under its 64 KB keepalive allowance (a
    // larger one is sent the ordinary way rather than refused).
    const keepalive =
      init.keepalive === true && new TextEncoder().encode(body ?? "").length < KEEPALIVE_BYTES;
    const response = await fetch(path, {
      method: init.method ?? "POST",
      headers:
        init.body === undefined
          ? { accept: "application/json" }
          : { accept: "application/json", "content-type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body,
      ...(keepalive ? { keepalive: true } : {}),
    });
    const data = parsed(await response.text());
    return { ok: response.ok && data?.["ok"] !== false, status: response.status, data };
  } catch {
    return null;
  }
}

/**
 * One multipart upload (a file to the composer's draft), with progress from
 * 0 to 1 as it goes — `fetch` cannot report an upload's progress, an
 * `XMLHttpRequest` can. Null only when it never reached the server.
 */
export function deskUpload(
  path: string,
  form: FormData,
  onProgress: (fraction: number) => void,
): Promise<DeskReply | null> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", path);
    request.setRequestHeader("accept", "application/json");
    request.withCredentials = true;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress(Math.min(1, event.loaded / event.total));
    };
    request.onload = () => {
      const data = parsed(request.responseText);
      resolve({
        ok: request.status >= 200 && request.status < 300 && data?.["ok"] !== false,
        status: request.status,
        data,
      });
    };
    request.onerror = () => resolve(null);
    request.onabort = () => resolve(null);
    request.ontimeout = () => resolve(null);
    request.send(form);
  });
}

/** The sentence for a refusal: the route's own when it sent one, otherwise one for the status. */
export function failureSentence(reply: DeskReply | null): string {
  if (reply === null)
    return "No connection, so nothing was done. Check the connection and try again.";
  const stated = statedRefusal(reply.data);
  if (stated !== null) return stated;
  switch (reply.status) {
    case 401:
      return "Your admin session has ended. Sign in again.";
    case 403:
      return SUPPORT_ERRORS.forbidden;
    case 404:
      return SUPPORT_ERRORS.not_found;
    case 413:
      return SUPPORT_ERRORS.too_long;
    case 429:
      return SUPPORT_ERRORS.rate;
    case 503:
      return SUPPORT_ERRORS.unavailable;
    default:
      return SUPPORT_ERRORS.failed;
  }
}

/** A string field of a reply's data, or null. */
export function field(reply: DeskReply | null, name: string): string | null {
  const value = reply?.data?.[name];
  return typeof value === "string" ? value : null;
}

/** The files an upload route answered with, checked field by field. */
export function attachmentsOf(reply: DeskReply | null): AttachmentProp[] {
  const list = reply?.data?.["attachments"];
  if (!Array.isArray(list)) return [];
  return list.flatMap((item: unknown): AttachmentProp[] => {
    if (item === null || typeof item !== "object") return [];
    const file = item as Record<string, unknown>;
    const id = file["id"];
    const filename = file["filename"];
    const size = file["size"];
    const url = file["url"];
    if (
      typeof id !== "string" ||
      typeof filename !== "string" ||
      typeof size !== "number" ||
      !Number.isFinite(size) ||
      typeof url !== "string"
    )
      return [];
    return [
      {
        id,
        filename,
        contentType: typeof file["contentType"] === "string" ? file["contentType"] : "",
        size,
        url,
      },
    ];
  });
}
