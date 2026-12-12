import { presentUser } from "@/lib/api-v1/account";
import { agreementForMe, requireAgreedAuth } from "@/lib/api-v1/agreement";
import { CURRENT_PASSWORD_BODY, ME_PATCH } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, requireAuth, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { photoOrigin, photoUrlFor } from "@/lib/api-v1/photo";
import { deleteAccount } from "@/lib/auth/account";
import { isPlaceholderName } from "@/lib/auth/schemas";
import { prisma } from "@/lib/db";
import { accountGone } from "@/lib/db/member";
import { updateProfile } from "@/lib/data/profile";
import { encryptAtRest } from "@/lib/security/crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The signed-in member's account (docs/api-v1.md §7). */
export const GET = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user, session } = requireAuth(ctx);
  const [photoUrl, agreement] = await Promise.all([
    photoUrlFor(user.id, photoOrigin(ctx.req)),
    agreementForMe(user, session),
  ]);
  return ok({ user: presentUser(user, photoUrl), agreement });
});

/** Change the name or the interface language. */
export const PATCH = v1Route({ policy: "apiRead", cache: "none" }, async (ctx) => {
  const { user } = await requireAgreedAuth(ctx);
  const body = await readBody(ctx, ME_PATCH);
  const firstName = body.firstName ?? user.firstName;
  const lastName = body.lastName ?? user.lastName;
  if (isPlaceholderName(firstName, lastName)) {
    throw new V1Error("unprocessable", "Enter your own first and last name.", {
      reason: "placeholder_name",
    });
  }
  const nameChanged = firstName !== user.firstName || lastName !== user.lastName;
  const updated = await prisma.user
    .update({
      where: { id: user.id },
      data: {
        firstName,
        lastName,
        ...(nameChanged ? { nameEncrypted: encryptAtRest(`${firstName} ${lastName}`) } : {}),
      },
    })
    .catch(accountGone);
  if (body.language) await updateProfile(user.id, { languageOverride: body.language });
  return ok({
    user: presentUser(
      { ...updated, language: body.language ?? updated.language },
      await photoUrlFor(user.id, photoOrigin(ctx.req)),
    ),
  });
});

/**
 * Delete the account and everything that is the member's, at once (Apple 5.1.1(v),
 * Google Play's account-deletion policy). The current password confirms it.
 */
export const DELETE = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { user } = requireAuth(ctx);
  const body = await readBody(ctx, CURRENT_PASSWORD_BODY);
  // A request that names no password is not a try of it, and is not counted as one.
  await takeOrRefuse(`account-security:${user.id}`, "accountSecurity", {
    ip: ctx.ip,
    userId: user.id,
  });
  const outcome = await deleteAccount({ userId: user.id, currentPassword: body.currentPassword });
  if (!outcome.ok) {
    throw new V1Error("unauthorized", "The password is not right.", { reason: "wrong_password" });
  }
  return ok(null, { status: 204 });
});
