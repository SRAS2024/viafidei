import { presentUser } from "@/lib/api-v1/account";
import { LOGIN_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { authenticate } from "@/lib/auth";
import { createAppSession } from "@/lib/auth/app-session";
import { agreementForMe } from "@/lib/api-v1/agreement";
import {
  recordSignInFailure,
  recordSignInSuccess,
  signInGate,
  type SignInDevice,
} from "@/lib/auth/login-guard";
import { privateKeyPart } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Sign this device in (docs/api-v1.md §7). A wrong password and an unknown address get
 * the same 401 in the same time (authenticate checks a decoy hash for an unknown one).
 * Wrong passwords at one account count from every connection together; while an
 * account is at that limit only installs that have signed in to it before may try
 * (src/lib/auth/login-guard.ts), so guessing can never lock a member out.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const body = await readBody(ctx, LOGIN_BODY);
  const account = privateKeyPart(body.email);
  await takeOrRefuse(`login:${ctx.ip ?? "unknown"}:${account}`, "login", { ip: ctx.ip });
  const device: SignInDevice = { kind: "app", installId: body.device.installId };
  const gate = await signInGate(body.email, device);
  if (!gate.open) {
    throw new V1Error("rate_limited", "Too many wrong passwords at this account.", {
      reason: "account_locked",
      retryAfter: gate.retryAfterSeconds,
    });
  }
  const user = await authenticate(body.email, body.password);
  if (!user) {
    await recordSignInFailure(body.email, ctx.ip);
    throw new V1Error("unauthorized", "The email or password is not right.", {
      reason: "invalid_credentials",
    });
  }
  await recordSignInSuccess(user.id, device);
  const { tokens, session } = await createAppSession(user.id, body.device);
  // The app shows the Agreement screen when `agreement.required` (once per platform).
  const agreement = await agreementForMe(user, session).catch(() => null);
  return ok({ user: presentUser(user), tokens, agreement });
});
