import crypto from "node:crypto";
import { getPurposeKey } from "@/lib/security/keys";
import { rateLimit, rateLimitFull, RATE_POLICIES } from "@/lib/security/rate-limit";

/**
 * How many support requests may be sent: from one connection an hour, to one address an
 * hour, and from the whole site a day; and one per copy of the web form. Called only
 * once a request has passed every other check, so a refused one never counts.
 *
 * The address is keyed by an HMAC of it, so the limiter's table holds no addresses.
 *
 * A request an app sends again, because the first answer was lost on the way, was counted the
 * first time and is not counted again: nobody is told "too many" about a message that has
 * arrived. It makes nothing new (@/lib/support/outbox supportRequestId), so it has only a
 * wide limit of its own.
 */

export type SupportAllowance =
  | { ok: true }
  /** `resetAt` is when the limit that refused starts again. */
  | {
      ok: false;
      reason: "form_reused" | "ip_rate" | "address_rate" | "site_daily_cap";
      resetAt: number;
    };

function addressKey(email: string): string {
  return crypto
    .createHmac("sha256", getPurposeKey("security-fingerprint"))
    .update(`support-address:${email.trim().toLowerCase()}`)
    .digest("base64url")
    .slice(0, 32);
}

export async function takeSupportAllowance(input: {
  ip: string;
  email: string;
  userId?: string | null;
  formNonce?: string | null;
  /** The request's id when its sender may hand the same one in again. */
  sameRequest?: string | null;
}): Promise<SupportAllowance> {
  const context = { ipAddress: input.ip, userId: input.userId ?? null };
  const counted = input.sameRequest ? `support-counted:${input.sameRequest}` : null;
  if (counted && (await rateLimitFull(counted, RATE_POLICIES.supportCounted)).full) {
    const again = await rateLimit(
      `support-again:${input.sameRequest}`,
      RATE_POLICIES.supportAgain,
      context,
    );
    return again.ok ? { ok: true } : { ok: false, reason: "ip_rate", resetAt: again.resetAt };
  }
  if (input.formNonce) {
    const form = await rateLimit(
      `support-form:${input.formNonce}`,
      RATE_POLICIES.supportFormToken,
      context,
    );
    if (!form.ok) return { ok: false, reason: "form_reused", resetAt: form.resetAt };
  }
  // A member is counted by account, so a household or parish hall on one connection
  // does not share one allowance; a visitor by connection.
  const who = input.userId ? `user:${input.userId}` : `ip:${input.ip}`;
  const perConnection = await rateLimit(`support:${who}`, RATE_POLICIES.supportRequest, context);
  if (!perConnection.ok) return { ok: false, reason: "ip_rate", resetAt: perConnection.resetAt };
  const perAddress = await rateLimit(
    `support-address:${addressKey(input.email)}`,
    RATE_POLICIES.supportAddress,
    context,
  );
  if (!perAddress.ok) return { ok: false, reason: "address_rate", resetAt: perAddress.resetAt };
  const site = await rateLimit("support-site-day", RATE_POLICIES.supportSiteDaily);
  if (!site.ok) return { ok: false, reason: "site_daily_cap", resetAt: site.resetAt };
  if (counted) await rateLimit(counted, RATE_POLICIES.supportCounted, context);
  return { ok: true };
}
