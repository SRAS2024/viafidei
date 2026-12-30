import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { signingKeyFrom } from "@/lib/support/signatures";

/**
 * The Averentium Console's signed door into Via Fidei's gifts (/api/averentium/*).
 * Standard Webhooks signatures, the console's own `signedHeaders`:
 *
 *   webhook-id         [A-Za-z0-9_.:-]{1,128}, one per request (the same on a retry)
 *   webhook-timestamp  unix seconds, within 5 minutes of Via Fidei's clock
 *   webhook-signature  one or more space-separated "v1,<base64 HMAC-SHA256>"
 *
 * over `${id}.${timestamp}.${signed}`, keyed with the bytes after "whsec_" in
 * VIAFIDEI_CONSOLE_SECRET (or VIAFIDEI_CONSOLE_SECRET_PREVIOUS while a new one is rolled
 * out). `signed` is the raw body for a POST, and for a GET the exact path and query as
 * requested ("/api/averentium/donations?from=…"), so no parameter goes unsigned.
 *
 * Replay guard: every id is kept for an hour with the SHA-256 of what it signed. The same
 * id with the same content again is a retry and is answered (both routes are
 * idempotent); the same id with other content is refused. Without the secret set, the
 * routes answer 404, as if they did not exist.
 */

export const CONSOLE_TOLERANCE_SECONDS = 5 * 60;
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

export function consoleKeys(env: NodeJS.ProcessEnv = process.env): Buffer[] {
  return [env.VIAFIDEI_CONSOLE_SECRET, env.VIAFIDEI_CONSOLE_SECRET_PREVIOUS]
    .map((secret) => signingKeyFrom(secret))
    .filter((key): key is Buffer => key !== null);
}

export function consoleSignature(
  key: Buffer,
  id: string,
  timestamp: string,
  signed: string,
): string {
  return crypto.createHmac("sha256", key).update(`${id}.${timestamp}.${signed}`).digest("base64");
}

export type ConsoleVerdict =
  | { ok: true; id: string }
  | { ok: false; status: 401 | 404 | 409; reason: string };

/** Checks the signature and age (no database). */
export function verifyConsoleSignature(
  keys: readonly Buffer[],
  headers: Headers,
  signed: string,
  nowMs: number = Date.now(),
): ConsoleVerdict {
  if (keys.length === 0) return { ok: false, status: 404, reason: "not_configured" };
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures)
    return { ok: false, status: 401, reason: "missing_headers" };
  if (!ID_PATTERN.test(id)) return { ok: false, status: 401, reason: "bad_id" };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, status: 401, reason: "bad_timestamp" };
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > CONSOLE_TOLERANCE_SECONDS) {
    return { ok: false, status: 401, reason: "stale" };
  }
  let matched = false;
  for (const key of keys) {
    const expected = Buffer.from(consoleSignature(key, id, timestamp, signed), "base64");
    for (const entry of signatures.slice(0, 2048).split(" ")) {
      const [version, value] = entry.split(",", 2);
      if (version !== "v1" || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) continue;
      const given = Buffer.from(value, "base64");
      if (given.length === expected.length && crypto.timingSafeEqual(given, expected))
        matched = true;
    }
  }
  return matched ? { ok: true, id } : { ok: false, status: 401, reason: "bad_signature" };
}

type NonceDb = Pick<typeof prisma, "consoleRequestNonce">;

/** The replay guard: true when this id is new, or a retry of the same content. */
export async function admitConsoleRequest(
  id: string,
  signed: string,
  db: NonceDb = prisma,
): Promise<boolean> {
  const bodyHash = crypto.createHash("sha256").update(signed).digest("base64url");
  try {
    await db.consoleRequestNonce.create({ data: { id, bodyHash } });
    return true;
  } catch {
    const seen = await db.consoleRequestNonce.findUnique({ where: { id } }).catch(() => null);
    return seen !== null && seen.bodyHash === bodyHash;
  }
}

/** Both checks, as the routes use them. */
export async function authorizeConsole(
  headers: Headers,
  signed: string,
  options: { env?: NodeJS.ProcessEnv; now?: number; db?: NonceDb } = {},
): Promise<ConsoleVerdict> {
  const verdict = verifyConsoleSignature(consoleKeys(options.env), headers, signed, options.now);
  if (!verdict.ok) return verdict;
  if (!(await admitConsoleRequest(verdict.id, signed, options.db))) {
    return { ok: false, status: 409, reason: "replayed" };
  }
  return verdict;
}
