import { presentUser } from "@/lib/api-v1/account";
import { LOGIN_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { photoOrigin, photoUrlFor } from "@/lib/api-v1/photo";
import { recordMemberSignIn } from "@/lib/accounts/sign-ins";
import { authenticate } from "@/lib/auth";
import { accountHeldMessage } from "@/lib/auth/account-held";
import { createAppSession } from "@/lib/auth/app-session";
import { agreementForMe } from "@/lib/api-v1/agreement";
import { AccountGoneError } from "@/lib/db/member";
import {
  recordSignInFailure,
  recordSignInSuccess,
  releaseSignInSlot,
  signInGate,
  type SignInDevice,
} from "@/lib/auth/login-guard";
import { createTranslator } from "@/lib/i18n/translator";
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
 *
 * Held, the answer is 429 `rate_limited` with Retry-After and a `reason`: `account_locked`
 * (many wrong passwords at this account: say so and offer "Forgot password") or
 * `network_held` (many wrong passwords from this connection at any accounts: say for how
 * many minutes, and that a password reset, or another network such as mobile data, lets
 * the member in now).
 *
 * An account an admin has put on hold answers the right password with 403 `forbidden` and
 * `held: true`; `message` is then the sentence to show, in the reader's language, with
 * support's address. Its `reason` is `account_locked`, the one the apps to 1.5.1 know that
 * says the account is held; they offer "Forgot password" with it, and the website's reset
 * page ends on the same sentence.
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
    throw new V1Error(
      "rate_limited",
      "Too many wrong passwords from this network; sign-ins from it are paused.",
      { reason: "network_held", retryAfter: gate.retryAfterSeconds },
    );
  }
  // The gate took this attempt's place in the connection's count; only a wrong password
  // keeps it.
  let user: Awaited<ReturnType<typeof authenticate>>;
  try {
    user = await authenticate(body.email, body.password);
  } catch (error) {
    await releaseSignInSlot(ip);
    throw error;
  }
  const notRight = () =>
    new V1Error("unauthorized", "The email or password is not right.", {
      reason: "invalid_credentials",
    });
  if (!user) {
    await recordSignInFailure(body.email, ip);
    throw notRight();
  }
  await releaseSignInSlot(ip);
  if (user.heldAt) {
    throw new V1Error("forbidden", accountHeldMessage(createTranslator(ctx.locale)), {
      reason: "account_locked",
      held: true,
    });
  }
  await recordSignInSuccess(user.id, device);
  const { tokens, session } = await createAppSession(user.id, body.device).catch((error) => {
    // Deleted since the password was read: the address is nobody's now.
    throw error instanceof AccountGoneError ? notRight() : error;
  });
  await recordMemberSignIn({
    userId: user.id,
    kind: "sign-in",
    door: body.device.platform,
    deviceLabel: session.deviceName,
    appVersion: body.device.appVersion,
  });
  // The app shows the Agreement screen when `agreement.required` (once per platform).
  const agreement = await agreementForMe(user, session).catch(() => null);
  const photoUrl = await photoUrlFor(user.id, photoOrigin(ctx.req));
  return ok({ user: presentUser(user, photoUrl), tokens, agreement });
});
