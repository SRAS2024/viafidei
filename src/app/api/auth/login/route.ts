import { type NextRequest } from "next/server";
import { agreementStatusFor } from "@/lib/legal/acceptance";
import { agreementAcceptPath } from "@/lib/legal/web-gate";
import { cookies } from "next/headers";
import { recordMemberSignIn } from "@/lib/accounts/sign-ins";
import { authenticate, loginSchema, getSession } from "@/lib/auth";
import { ACCOUNT_HELD_PATH } from "@/lib/auth/account-held";
import { clearKeptFields, keepFormFields } from "@/lib/auth/form-flash";
import { safeNextPath } from "@/lib/auth/safe-next";
import { recordUserSignIn } from "@/lib/auth/session";
import { createWebSession } from "@/lib/auth/web-session";
import { deviceLabelFor } from "@/lib/auth/device-label";
import {
  recordSignInFailure,
  recordSignInSuccess,
  releaseSignInSlot,
  signInGate,
  type SignInDevice,
} from "@/lib/auth/login-guard";
import { networkHeldPath } from "@/lib/auth/network-held";
import { privateKeyPart, rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getEdgeClientIp, getUserAgent, redirectTo } from "@/lib/security/request";
import { reportSecurityBreach, reportSuspiciousActivity } from "@/lib/security/security-events";
import {
  recordUserPasswordFailure,
  resetUserPasswordFailureCounter,
} from "@/lib/security/user-failure-counter";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { LOCALE_COOKIE_NAME, LOCALE_COOKIE_OPTIONS } from "@/lib/i18n/cookie";
import {
  THEME_COOKIE_NAME,
  THEME_COOKIE_OPTIONS,
  isThemePreference,
} from "@/lib/i18n/theme-cookie";
import { getProfileForUser } from "@/lib/data/profile";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";

// Argon2id password verification requires the Node runtime (native binding
// loaded by node-gyp-build). Pinning the runtime explicitly stops a future
// edit from accidentally migrating this route to the edge runtime, which
// would crash on first request.
export const runtime = "nodejs";

const LOGIN_INVALID = "/login?error=invalid";
// A refused attempt is told apart from a wrong password: someone who mistyped a few times
// must not be told that their right password, or the one a reset just set, is wrong.
const LOGIN_RATE_LIMITED = "/login?error=rate_limited";
// Held after many wrong passwords at the account from elsewhere; a reset ends the hold.
const LOGIN_ACCOUNT_LOCKED = "/login?error=account_locked";
// The connection, not the account, is held after many wrong passwords from it at any
// accounts: `/login?error=network_held&minutes=N` (networkHeldPath), so the page can say
// for how long, and what lets the member in now.
const DEFAULT_NEXT = "/profile";

async function readLoginForm(req: NextRequest): Promise<FormData | null> {
  // formData() throws on a mistyped Content-Type (e.g. application/json).
  // Returning null here lets the caller respond with the same generic
  // "invalid" redirect rather than crashing into the global catch.
  try {
    return await req.formData();
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  let next: string | null = null;
  let typedEmail: FormDataEntryValue | null = null;
  // Every failure goes back to the form with the page the reader was on their way to
  // and the address they typed, so that one wrong password costs one password.
  const failed = async (to: string = LOGIN_INVALID) => {
    await keepFormFields("/login", { email: typedEmail });
    return redirectTo(req, next ? `${to}&next=${encodeURIComponent(next)}` : to);
  };
  try {
    const form = await readLoginForm(req);
    if (!form) {
      logger.warn("auth.login.bad_body", { requestId });
      return redirectTo(req, LOGIN_INVALID);
    }
    typedEmail = form.get("email");
    next = safeNextPath(form.get("next"));
    const parsed = loginSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });

    if (!parsed.success) {
      return await failed();
    }

    // The address Railway's edge saw (getEdgeClientIp): every sign-in limit is keyed on it.
    const ip = getEdgeClientIp(req);
    const userAgent = getUserAgent(req);
    const deviceCredential = req.cookies.get(DEVICE_CREDENTIAL_COOKIE)?.value ?? null;
    // Keyed by a hash of the address, as the apps' sign-in is: the rate-limit table never
    // holds the addresses people type.
    const limit = await rateLimit(
      `login:${ip}:${privateKeyPart(parsed.data.email)}`,
      RATE_POLICIES.login,
      { ipAddress: ip },
    );
    if (!limit.ok) {
      return await failed(LOGIN_RATE_LIMITED);
    }
    // Wrong passwords at this account from everywhere together, and from this connection
    // at any accounts; while either is at its limit only browsers that have signed in to
    // the account before may try (login-guard.ts).
    const device: SignInDevice = { kind: "web", credential: deviceCredential };
    const gate = await signInGate(parsed.data.email, device, ip);
    if (!gate.open) {
      return await failed(
        gate.reason === "account" ? LOGIN_ACCOUNT_LOCKED : networkHeldPath(gate.retryAfterSeconds),
      );
    }

    // The gate took this attempt's place in the connection's count; only a wrong password
    // keeps it.
    let user: Awaited<ReturnType<typeof authenticate>>;
    try {
      user = await authenticate(parsed.data.email, parsed.data.password);
    } catch (error) {
      await releaseSignInSlot(ip);
      throw error;
    }
    if (!user) {
      await recordSignInFailure(parsed.data.email, ip);
      // Track consecutive failures by email + IP + device credential.
      // > 5 -> Suspicious Activity; > 20 -> Security Breach (brute force).
      const failure = recordUserPasswordFailure({
        email: parsed.data.email,
        ipAddress: ip,
        deviceCredential,
      });
      if (failure.classification === "breach") {
        void reportSecurityBreach({
          kind: "user_password_brute_force",
          summary: `${failure.count} consecutive user-account login failures within ${Math.round(failure.windowMs / 60000)} minutes from ${ip ?? "unknown"} — brute-force pattern against ${parsed.data.email}.`,
          ipAddress: ip ?? undefined,
          userAgent: userAgent ?? undefined,
          route: "/api/auth/login",
          deviceCredential: deviceCredential ?? undefined,
          attemptedAction: "user_password_brute_force",
        });
      } else if (failure.classification === "suspicious") {
        void reportSuspiciousActivity({
          kind: "user_password_failed_repeatedly",
          summary: `${failure.count} consecutive login failures for ${parsed.data.email} from ${ip ?? "unknown"}.`,
          ipAddress: ip ?? undefined,
          userAgent: userAgent ?? undefined,
          route: "/api/auth/login",
          deviceCredential: deviceCredential ?? undefined,
          attemptedAccountOrRoute: parsed.data.email,
          recommendedAction:
            "Verify whether the legitimate account holder is signing in; if not, treat as suspected credential stuffing.",
        });
      }
      return await failed();
    }
    // The right password: its place in the connection's count is given back.
    await releaseSignInSlot(ip);

    // Reset the consecutive-failure counter on a successful login.
    resetUserPasswordFailureCounter({
      email: parsed.data.email,
      ipAddress: ip,
      deviceCredential,
    });

    // On hold: the right password still opens nothing. Said only here, after it was given.
    if (user.heldAt) return await failed(ACCOUNT_HELD_PATH);

    await recordSignInSuccess(user.id, device);
    const session = await getSession();
    recordUserSignIn(
      session,
      user,
      await createWebSession(user.id, { userAgent, deviceCredential }),
    );
    if (user.language && isSupportedLocale(user.language)) {
      session.locale = user.language;
    }
    await session.save();
    await recordMemberSignIn({
      userId: user.id,
      kind: "sign-in",
      door: "website",
      deviceLabel: deviceLabelFor(userAgent),
    });

    // The signed-in user's saved language overrides any device-language guess.
    const cookieStore = await cookies();
    if (user.language && isSupportedLocale(user.language)) {
      cookieStore.set(LOCALE_COOKIE_NAME, user.language, LOCALE_COOKIE_OPTIONS);
    }

    // Restore the signed-in user's saved theme to the browser cookie so the
    // very next render (the post-login redirect) reflects their preference.
    // Sign-out clears this cookie so the next anonymous visitor doesn't
    // inherit the previous account's mode — without this restore step, the
    // returning user would always come back in light mode regardless of
    // what they had saved on their profile.
    const profile = await getProfileForUser(user.id).catch(() => null);
    if (profile && isThemePreference(profile.theme)) {
      cookieStore.set(THEME_COOKIE_NAME, profile.theme, THEME_COOKIE_OPTIONS);
    }

    await clearKeptFields("/login");
    // A member who has not accepted the current Via Fidei Agreement meets it once, now,
    // and then goes on to where they were going. A database hiccup never blocks sign-in.
    const agreement = await agreementStatusFor(user.id, "web").catch(() => null);
    if (agreement?.required) {
      return redirectTo(req, agreementAcceptPath(next ?? DEFAULT_NEXT));
    }
    return redirectTo(req, next ?? DEFAULT_NEXT);
  } catch (error) {
    logger.error("auth.login.unhandled", {
      requestId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return failed();
  }
}
