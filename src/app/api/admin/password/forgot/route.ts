import { type NextRequest } from "next/server";

import { requestAdminReset } from "@/lib/admin/directory";
import { sendLinkEmail } from "@/lib/admin/emails";
import { normaliseAdminEmail } from "@/lib/admin/identity";
import { writeAudit } from "@/lib/audit";
import { logger } from "@/lib/observability/logger";
import { assertCsrfOk } from "@/lib/security/csrf";
import { emailLookupHash } from "@/lib/security/hash";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIp, getUserAgent, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

const PAGE = "/admin/forgot-password";
/** Every answer takes this long, whether or not the address is an admin's. */
const ANSWER_MS = 750;

/**
 * "Forgot password" for an added admin. The answer and its timing are the same for every
 * address: the look-up and the email happen off the response path. The Super Admin has no
 * link; ADMIN_PASSWORD is changed where it is set.
 */
export async function POST(req: NextRequest) {
  const csrf = assertCsrfOk(req);
  if (csrf) return csrf;
  let typed: FormDataEntryValue | null;
  try {
    typed = (await req.formData()).get("email");
  } catch {
    return redirectTo(req, PAGE);
  }
  if (typeof typed !== "string" || typed.trim() === "" || typed.length > 254) {
    return redirectTo(req, PAGE);
  }
  const ip = getClientIp(req);
  const taken = await rateLimit(`admin-forgot:${ip}`, RATE_POLICIES.adminForgot, { ipAddress: ip });
  if (!taken.ok) return redirectTo(req, `${PAGE}?error=limit`);

  void sendReset(normaliseAdminEmail(typed), ip, getUserAgent(req));
  await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
  return redirectTo(req, `${PAGE}?sent=1`);
}

async function sendReset(email: string, ip: string, userAgent: string | null): Promise<void> {
  try {
    const perAddress = await rateLimit(
      `admin-forgot-address:${emailLookupHash(email)}`,
      RATE_POLICIES.adminForgotAddress,
    );
    if (!perAddress.ok) return;
    const link = await requestAdminReset(email);
    if (!link) return;
    const delivery = await sendLinkEmail(link, "asked");
    await writeAudit({
      action: "admin.user.reset_requested",
      entityType: "AdminUser",
      entityId: link.user.id,
      actorUsername: email,
      ipAddress: ip,
      userAgent,
      newValue: { delivery },
    });
  } catch (error) {
    logger.error("admin.forgot_password.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
