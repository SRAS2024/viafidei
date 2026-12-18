import crypto from "node:crypto";

/**
 * The signed door into Averentium's support desk, which answers Via Fidei's support
 * requests (the Averentium Console's POST /api/support/viafidei, AVERENTIUM_SUPPORT_URL). Server to server: a browser never
 * reaches the desk, and the apps reach it only through Via Fidei's own routes.
 *
 * Signed the Standard Webhooks way, which the desk already reads for its mail provider:
 *
 *   webhook-id         the request's nonce, the same on every retry of one request
 *   webhook-timestamp  unix seconds when this attempt was signed
 *   webhook-signature  "v1," + base64(HMAC-SHA256(key, `${id}.${timestamp}.${body}`))
 *
 * where key is the base64 after "whsec_" in VIAFIDEI_SUPPORT_SECRET, which both servers
 * hold. The body is the exact bytes signed, kept byte for byte for a retry, so the
 * desk's replay guard on webhook-id answers a retry with the number it gave the first
 * time. The full contract (bodies, answers, the erase call) is in docs/support.md.
 *
 * Nothing here logs a name, an address or a message.
 */

const SECRET_PREFIX = "whsec_";
const MIN_SECRET_BYTES = 24;
export const DESK_TIMEOUT_MS = 10_000;
const USER_AGENT = "ViaFidei-Support/1";

export type DeskConfig = { ticketUrl: string; eraseUrl: string; key: Buffer };

/** The key bytes of a "whsec_<base64>" secret, or null when it is not one. */
export function deskKeyFrom(secret: string | undefined | null): Buffer | null {
  if (!secret || !secret.startsWith(SECRET_PREFIX)) return null;
  const encoded = secret.slice(SECRET_PREFIX.length).trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  const bytes = Buffer.from(encoded, "base64");
  return bytes.length >= MIN_SECRET_BYTES ? bytes : null;
}

/**
 * Where the desk is and the key to sign for it, or null until both variables are set
 * on this server. While it is null, requests wait in the outbox (they are never lost)
 * and go as soon as the variables arrive.
 */
export function readDeskConfig(env: NodeJS.ProcessEnv = process.env): DeskConfig | null {
  const key = deskKeyFrom(env.VIAFIDEI_SUPPORT_SECRET);
  // The Averentium Console's desk (https://<console>/api/support/viafidei). The old name,
  // from when Help's server held the desk, is read only while the new one is unset.
  const raw = env.AVERENTIUM_SUPPORT_URL?.trim() || env.HELP_SUPPORT_URL?.trim();
  if (!key || !raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // Plain http only to this machine, for tests and local runs.
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  const ticketUrl = url.toString().replace(/\/+$/, "");
  return { ticketUrl, eraseUrl: `${ticketUrl}/erase`, key };
}

export function signDelivery(key: Buffer, id: string, timestamp: number, body: string): string {
  const mac = crypto.createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return `v1,${mac.toString("base64")}`;
}

export function deliveryHeaders(
  key: Buffer,
  id: string,
  body: string,
  now: number = Date.now(),
): Record<string, string> {
  const timestamp = Math.floor(now / 1000);
  return {
    "content-type": "application/json; charset=utf-8",
    "user-agent": USER_AGENT,
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": signDelivery(key, id, timestamp, body),
  };
}

export type DeskAnswer =
  /**
   * The desk has it. For a ticket, the number it filed it under, with Via Fidei's letter
   * ("V3"); null when the desk gave none.
   */
  | { kind: "accepted"; number: string | null; erased?: number }
  /** The desk refused it for good: a field it will never accept. */
  | { kind: "invalid"; field: string | null }
  /** The desk's own limit for this visitor or address. */
  /** `retryAfterSeconds` when the desk says how long. */
  | { kind: "rate"; retryAfterSeconds?: number }
  /** Not this time: unreachable, not set up, busy, or failing. Try again later. */
  | { kind: "later"; reason: string };

function numberFrom(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && /^[A-Za-z0-9-]{1,32}$/.test(value)) return value;
  return null;
}

/** The label the desk shows the request under ("V3"), or null. */
function labelFrom(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z]\d{1,9}$/.test(value) ? value : null;
}

/** Turns the desk's answer into what Via Fidei does next. */
export async function readDeskAnswer(response: Response): Promise<DeskAnswer> {
  let json: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object") json = parsed as Record<string, unknown>;
  } catch {
    // An answer without a body is judged by its status alone.
  }
  const status = response.status;
  if (status >= 200 && status < 300) {
    // The erase answers { ok, deleted: <count> }.
    const erased = typeof json.deleted === "number" ? json.deleted : undefined;
    // A desk from before the labels sends the number alone.
    const number = labelFrom(json.label) ?? numberFrom(json.number);
    return { kind: "accepted", number, erased };
  }
  if (status === 400) {
    return { kind: "invalid", field: typeof json.field === "string" ? json.field : null };
  }
  if (status === 429) {
    const wait = Number(response.headers.get("retry-after"));
    return Number.isInteger(wait) && wait > 0
      ? { kind: "rate", retryAfterSeconds: wait }
      : { kind: "rate" };
  }
  return { kind: "later", reason: `status_${status}` };
}

/** One attempt. Never throws: every failure is an answer to retry. */
export async function postToDesk(
  config: DeskConfig,
  target: "ticket" | "erase",
  id: string,
  body: string,
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<DeskAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DESK_TIMEOUT_MS);
  try {
    const response = await fetchImpl(target === "ticket" ? config.ticketUrl : config.eraseUrl, {
      method: "POST",
      headers: deliveryHeaders(config.key, id, body, now),
      body,
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    return await readDeskAnswer(response);
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { kind: "later", reason: aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}
