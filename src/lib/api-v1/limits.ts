import { rateLimit, RATE_POLICIES, type RatePolicyName } from "@/lib/security/rate-limit";

import { V1Error } from "./http";

/**
 * Take one from a rate-limit bucket, or refuse with 429 and Retry-After (§1.6). `refused` is
 * for a limit whose refusals the operator's log should tell.
 */
export async function takeOrRefuse(
  key: string,
  policy: RatePolicyName,
  who: { ip: string | null; userId?: string },
  refused?: () => void,
): Promise<void> {
  const limit = await rateLimit(key, RATE_POLICIES[policy], {
    ipAddress: who.ip,
    ...(who.userId ? { userId: who.userId } : {}),
  });
  if (!limit.ok) {
    refused?.();
    const retryAfter = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    throw new V1Error("rate_limited", "Too many requests; wait and try again.", { retryAfter });
  }
}
