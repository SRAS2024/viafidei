import { type NextRequest } from "next/server";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";
import { z } from "zod";

import { SETTINGS_NOT_READY } from "@/app/profile/settings/not-ready";
import { getSession } from "@/lib/auth";
import { changePassword } from "@/lib/auth/account";
import { passwordSchema, PASSWORD_MAX_LENGTH } from "@/lib/auth/schemas";
import { recordUserSignIn } from "@/lib/auth/session";
import { createWebSession, userForSession } from "@/lib/auth/web-session";
import { isFormPost, jsonError, jsonOk, readJsonBody, tooManyRequests } from "@/lib/http";
import { memberRoute } from "@/lib/http/member-route";
import { prisma } from "@/lib/db/client";
import { logger } from "@/lib/observability";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIpOrNull, redirectTo } from "@/lib/security/request";

export const runtime = "nodejs";

const schema = z
  .object({
    currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    newPassword: passwordSchema,
    newPasswordConfirm: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .refine((v) => v.newPassword === v.newPasswordConfirm, {
    path: ["newPasswordConfirm"],
    message: "mismatch",
  });

/**
 * POST /api/account/password — a signed-in member changes their password (the form on
 * Settings). Every other sign-in ends (browsers and apps); this browser is signed in
 * again on a fresh session, so the member stays where they are. The Origin check is the
 * middleware's (member writes).
 *
 * The form sends JSON once its page has loaded. Pressed before that, the browser posts the
 * form itself: nothing is changed, and the member is back on Settings, which says so.
 */
export const POST = memberRoute(async (req: NextRequest) => {
  if (isFormPost(req)) return redirectTo(req, SETTINGS_NOT_READY);
  const session = await getSession();
  const user = await userForSession(session);
  if (!user) return jsonError("unauthorized");
  const body = await readJsonBody(req);
  if (!body.ok) return jsonError(body.reason === "too_large" ? "too_large" : "invalid");
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const reason =
      issue?.message === "mismatch"
        ? "mismatch"
        : issue?.path[0] === "newPassword"
          ? "weak"
          : "invalid";
    return jsonError("invalid", { message: reason });
  }
  // Only a try of the current password is counted, not a new one the rules refuse: ten of
  // those would keep the member from it for a quarter of an hour.
  const limit = await rateLimit(`account-security:${user.id}`, RATE_POLICIES.accountSecurity, {
    ipAddress: getClientIpOrNull(req),
    userId: user.id,
  });
  if (!limit.ok) return tooManyRequests(limit);

  const outcome = await changePassword({
    userId: user.id,
    currentPassword: parsed.data.currentPassword,
    newPassword: parsed.data.newPassword,
  });
  if (!outcome.ok) return jsonError("unauthorized", { message: "wrong_password" });

  const fresh = await prisma.user.findUnique({
    where: { id: user.id },
    select: { credentialVersion: true },
  });
  recordUserSignIn(
    session,
    { ...user, credentialVersion: fresh?.credentialVersion ?? null },
    await createWebSession(user.id, {
      userAgent: req.headers.get("user-agent"),
      deviceCredential: req.cookies?.get(DEVICE_CREDENTIAL_COOKIE)?.value ?? null,
    }),
  );
  await session.save();
  logger.info("account.password_changed", { userId: user.id });
  return jsonOk({ changed: true });
});
