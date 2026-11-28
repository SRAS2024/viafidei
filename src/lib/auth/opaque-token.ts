import crypto from "node:crypto";

/**
 * Opaque secrets the server hands out and later recognises: website session ids,
 * app access and refresh tokens, app registration notes. 256 random bits, base64url,
 * behind a short prefix that says what the secret is for (so one kind can never be
 * accepted as another, and a leaked one is recognisable in a log scanner). The server
 * keeps only the SHA-256 of a secret; the raw value exists only on the device.
 */
export const TOKEN_PREFIX = {
  webSession: "vfw_",
  access: "vfa_",
  refresh: "vfr_",
} as const;

export type TokenKind = keyof typeof TOKEN_PREFIX;

const BODY = /^[A-Za-z0-9_-]{43}$/;

export function issueOpaqueToken(kind: TokenKind): string {
  return `${TOKEN_PREFIX[kind]}${crypto.randomBytes(32).toString("base64url")}`;
}

/** The stored form of a secret. */
export function hashOpaqueToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/** True when `raw` has the shape of a secret of `kind` (checked before any lookup). */
export function isOpaqueToken(kind: TokenKind, raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const prefix = TOKEN_PREFIX[kind];
  return raw.startsWith(prefix) && BODY.test(raw.slice(prefix.length));
}

/** Constant-time comparison of two hex digests of equal length. */
export function sameDigest(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}
