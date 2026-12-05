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
import { getEdgeClientIp } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Sign this device in (docs/api-v1.md §7). A wrong password and an unknown address get
 * the same 401 in the same time (authenticate checks a decoy hash for an unknown one).
 * Wrong passwords count at one account from every connection together, and from one
 * connection at every account together (one breached password tried at many accounts);
 * while either is at its limit only installs that have signed in to the account before
 * may try (src/lib/auth/login-guard.ts), so guessing can never lock a member out.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const body = await readBody(ctx, LOGIN_BODY);
  const account = privateKeyPart(body.email);
  // The address Railway's edge saw (getEdgeClientIp): every sign-in limit is keyed on it.
  const ip = getEdgeClientIp(ctx.req);
  await takeOrRefuse(`login:${ip}:${account}`, "login", { ip });
  const device: SignInDevice = { kind: "app", installId: body.device.installId };
  const gate = await signInGate(body.email, device, ip);
  if (!gate.open && gate.reason === "account") {
    throw new V1Error("rate_limited", "Too many wrong passwords at this account.", {
      reason: "account_locked",
      retryAfter: gate.retryAfterSeconds,
    });
  }
  if (!gate.open) {
    // The connection, not the account: the app says to wait, as for any other 429.
    throw new V1Error("rate_limited", "Too many requests; wait and try again.", {
      retryAfter: gate.retryAfterSeconds,
    });
  }
  const user = await authenticate(body.email, body.password);
  if (!user) {
    await recordSignInFailure(body.email, ip);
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
