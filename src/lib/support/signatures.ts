import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * Standard Webhooks signatures, with node:crypto alone: how the mail room signs what it sends
 * here (docs/support-inbound.md).
 *
 *   webhook-id         the same on every retry
 *   webhook-timestamp  unix seconds, within five minutes of now
 *   webhook-signature  one or more space-separated "v1,<base64 HMAC-SHA256>"
 *
 * over `<id>.<timestamp>.<raw body>`, keyed with the bytes after "whsec_" in the secret.
 */

export const SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

const SECRET_PREFIX = "whsec_";
const MIN_SECRET_BYTES = 24;
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

/** The key bytes of a "whsec_<base64>" secret, or null when it is not one. */
export function signingKeyFrom(secret: string | undefined | null): Buffer | null {
  if (!secret || !secret.startsWith(SECRET_PREFIX)) return null;
  const encoded = secret.slice(SECRET_PREFIX.length).trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  const bytes = Buffer.from(encoded, "base64");
  return bytes.length >= MIN_SECRET_BYTES ? bytes : null;
}

export type SignatureFailure =
  | "missing_headers"
  | "bad_id"
  | "bad_timestamp"
  | "stale"
  | "bad_signature";

export type SignatureVerdict = { ok: true; id: string } | { ok: false; reason: SignatureFailure };

/** The expected signature of one delivery, base64. */
export function signatureOf(
  key: Buffer,
  id: string,
  timestamp: string,
  body: Uint8Array | string,
): string {
  const mac = createHmac("sha256", key).update(`${id}.${timestamp}.`, "utf8");
  mac.update(typeof body === "string" ? Buffer.from(body, "utf8") : body);
  return mac.digest("base64");
}

/** Checks one delivery against every key in force. `body` is the raw bytes exactly as they arrived. */
export function verifyDelivery(
  keys: readonly Buffer[],
  headers: Headers,
  body: Uint8Array,
  nowMs: number = Date.now(),
): SignatureVerdict {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (id === null || timestamp === null || signatures === null) {
    return { ok: false, reason: "missing_headers" };
  }
  if (!ID_PATTERN.test(id)) return { ok: false, reason: "bad_id" };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) {
    return { ok: false, reason: "stale" };
  }
  let matched = false;
  for (const key of keys) {
    const expected = Buffer.from(signatureOf(key, id, timestamp, body), "base64");
    for (const entry of signatures.slice(0, 2048).split(" ")) {
      const [version, value] = entry.split(",", 2);
      if (version !== "v1" || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) continue;
      const given = Buffer.from(value, "base64");
      // Every entry is compared, whether or not an earlier one matched.
      if (given.length === expected.length && timingSafeEqual(given, expected)) matched = true;
    }
  }
  return matched ? { ok: true, id } : { ok: false, reason: "bad_signature" };
}

/** The three headers of one signed request (a fresh timestamp each attempt). */
export function signedHeaders(
  key: Buffer,
  body: string,
  options: { id?: string; nowMs?: number } = {},
): Record<string, string> {
  const id = options.id ?? randomUUID();
  const timestamp = String(Math.floor((options.nowMs ?? Date.now()) / 1000));
  return {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signatureOf(key, id, timestamp, body)}`,
  };
}
