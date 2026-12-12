import { PASSWORD_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, requireAuth, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { changePassword } from "@/lib/auth/account";
import { checkPasswordStrength } from "@/lib/auth/schemas";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Change the password; every other sign-in (apps and browsers) ends, this one stays. */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  const body = await readBody(ctx, PASSWORD_BODY);
  if (checkPasswordStrength(body.newPassword) !== null) {
    throw new V1Error("unprocessable", "The new password does not meet the rules.", {
      reason: "weak_password",
    });
  }
  // Only a try of the current password is counted, not a new one the rules refuse.
  await takeOrRefuse(`account-security:${user.id}`, "accountSecurity", {
    ip: ctx.ip,
    userId: user.id,
  });
  const outcome = await changePassword({
    userId: user.id,
    currentPassword: body.currentPassword,
    newPassword: body.newPassword,
    keepAppSessionId: session.id,
  });
  if (!outcome.ok) {
    throw new V1Error("unauthorized", "The current password is not right.", {
      reason: "wrong_password",
    });
  }
  return ok(null, { status: 204 });
});
