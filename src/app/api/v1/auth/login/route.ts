import { presentUser } from "@/lib/api-v1/account";
import { LOGIN_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { authenticate } from "@/lib/auth";
import { createAppSession } from "@/lib/auth/app-session";
import { privateKeyPart } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Sign this device in (docs/api-v1.md §7). A wrong password and an unknown address get
 * the same 401 in the same time (authenticate checks a decoy hash for an unknown one).
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const body = await readBody(ctx, LOGIN_BODY);
  const account = privateKeyPart(body.email);
  await takeOrRefuse(`login:${ctx.ip ?? "unknown"}:${account}`, "login", { ip: ctx.ip });
  await takeOrRefuse(`login-account:${account}`, "loginAccount", { ip: ctx.ip });
  const user = await authenticate(body.email, body.password);
  if (!user) {
    throw new V1Error("unauthorized", "The email or password is not right.", {
      reason: "invalid_credentials",
    });
  }
  const { tokens } = await createAppSession(user.id, body.device);
  return ok({ user: presentUser(user), tokens });
});
