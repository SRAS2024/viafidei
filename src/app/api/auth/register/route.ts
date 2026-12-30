import { type NextRequest } from "next/server";
import { DEVICE_CREDENTIAL_COOKIE } from "@/middleware";
import { recordMemberSignIn } from "@/lib/accounts/sign-ins";
import { deviceLabelFor } from "@/lib/auth/device-label";
import { recordSignInSuccess } from "@/lib/auth/login-guard";
import { countNewAccount } from "@/lib/auth/new-accounts";
import { cookies } from "next/headers";
import {
  createUser,
  registerSchema,
  findUserByEmail,
  getSession,
  issueEmailVerificationToken,
} from "@/lib/auth";
import {
  BIRTH_MONTH_FIELD,
  BIRTH_YEAR_FIELD,
  checkAge,
  formBirthMonth,
  formBirthYear,
  PARENT_CONSENT_FIELD,
} from "@/lib/auth/age-gate";
import { clearKeptFields, keepFormFields, type KeptFields } from "@/lib/auth/form-flash";
import { safeNextPath } from "@/lib/auth/safe-next";
import { verifyEmailPagePath } from "@/lib/auth/verify-email-path";
import { recordUserSignIn } from "@/lib/auth/session";
import { createWebSession } from "@/lib/auth/web-session";
import {
  checkSignupForm,
  spendSignupFormToken,
  takeSignupAllowance,
} from "@/lib/auth/signup-guard";
import {
  SIGNUP_FORM_PROOF_FIELD,
  SIGNUP_FORM_TOKEN_FIELD,
  SIGNUP_FORM_TRAP_FIELD,
} from "@/lib/auth/signup-guard-fields";
import { checkAuthTokenStorage } from "@/lib/security/auth-storage";
import { rateLimit, RATE_POLICIES } from "@/lib/security/rate-limit";
import { getClientIp, getClientIpOrNull, redirectTo } from "@/lib/security/request";
import { AGREEMENT_SHA_FIELD, AGREEMENT_VERSION_FIELD, consentsFromForm } from "@/lib/legal/fields";
import {
  AgreementAcceptanceError,
  checkAcceptance,
  prepareAgreementAcceptance,
  recordAgreementAcceptance,
} from "@/lib/legal/acceptance";
import { sendWelcomeEmail } from "@/lib/email";
import { logger, REQUEST_ID_HEADER } from "@/lib/observability";
import { logApiError } from "@/lib/observability/page-errors";
import { LOCALE_COOKIE_NAME, LOCALE_COOKIE_OPTIONS } from "@/lib/i18n/cookie";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { negotiateLocale } from "@/lib/i18n/negotiate";

// Argon2 password hash + verification needs the Node runtime.
export const runtime = "nodejs";

function classifyError(parsed: ReturnType<typeof registerSchema.safeParse>): string {
  if (parsed.success) return "invalid";
  const issue = parsed.error.issues[0];
  if (issue?.message === "mismatch") return "mismatch";
  if (issue?.path.includes("password")) return "weak";
  return "invalid";
}

async function resolveLocaleFromRequest(
  req: NextRequest,
  override?: string | null,
): Promise<string> {
  if (override && isSupportedLocale(override)) return override;
  const cookieStore = await cookies();
  const cookie = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  if (cookie && isSupportedLocale(cookie)) return cookie;
  return negotiateLocale(req.headers.get("accept-language"));
}

const DEFAULT_NEXT = "/profile";

/**
 * Re-classify a Prisma write error so account-creation failures land in the
 * logs with a kind that explains *what* schema piece is broken, not just
 * "create_failed". Anything matching User/Session/Profile/PasswordResetToken/
 * EmailVerificationToken in a "relation does not exist" or "column does not
 * exist" error is fatal for sign-up; surfacing that in logs lets the
 * operator run migrations rather than chase a generic 500.
 */
function describeWriteError(error: unknown): {
  kind: string;
  table?: string;
  message: string;
} {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const tableRelation = message.match(/relation "([^"]+)" does not exist/i);
  const columnRelation = message.match(/column "([^"]+)" of relation "([^"]+)" does not exist/i);
  if (tableRelation) {
    return { kind: "missing_table", table: tableRelation[1], message };
  }
  if (columnRelation) {
    return { kind: "missing_column", table: columnRelation[2], message };
  }
  if (/Unique constraint|already exists/i.test(message)) {
    return { kind: "unique_violation", message };
  }
  if (/ECONN|ETIMEDOUT|connection|too many clients/i.test(message)) {
    return { kind: "db_connection", message };
  }
  return { kind: "db_write_failed", message };
}

async function readRegisterPayload(req: NextRequest): Promise<
  | {
      ok: true;
      data: {
        firstName: FormDataEntryValue | null;
        lastName: FormDataEntryValue | null;
        email: FormDataEntryValue | null;
        password: FormDataEntryValue | null;
        passwordConfirm: FormDataEntryValue | null;
        language: FormDataEntryValue | null;
        next: FormDataEntryValue | null;
        formToken: FormDataEntryValue | null;
        trap: FormDataEntryValue | null;
        proof: FormDataEntryValue | null;
        consents: ReturnType<typeof consentsFromForm>;
        agreementVersion: FormDataEntryValue | null;
        agreementSha256: FormDataEntryValue | null;
        /** Read for the age check only; never kept, logged or passed on. */
        birthMonth: FormDataEntryValue | null;
        birthYear: FormDataEntryValue | null;
        parentConsent: FormDataEntryValue | null;
      };
    }
  | { ok: false }
> {
  // The form posts as application/x-www-form-urlencoded or multipart/form-data;
  // both are handled by req.formData(). A mistyped Content-Type (most often
  // application/json from a debugger or third-party client) makes formData()
  // throw, which we then translate into a user-facing "invalid" error rather
  // than the generic "server" message.
  try {
    const form = await req.formData();
    return {
      ok: true,
      data: {
        firstName: form.get("firstName"),
        lastName: form.get("lastName"),
        email: form.get("email"),
        password: form.get("password"),
        passwordConfirm: form.get("passwordConfirm"),
        language: form.get("language"),
        next: form.get("next"),
        formToken: form.get(SIGNUP_FORM_TOKEN_FIELD),
        trap: form.get(SIGNUP_FORM_TRAP_FIELD),
        proof: form.get(SIGNUP_FORM_PROOF_FIELD),
        consents: consentsFromForm((field) => form.get(field)),
        agreementVersion: form.get(AGREEMENT_VERSION_FIELD),
        agreementSha256: form.get(AGREEMENT_SHA_FIELD),
        birthMonth: form.get(BIRTH_MONTH_FIELD),
        birthYear: form.get(BIRTH_YEAR_FIELD),
        parentConsent: form.get(PARENT_CONSENT_FIELD),
      },
    };
  } catch {
    return { ok: false };
  }
}

export async function POST(req: NextRequest) {
  const requestId = req.headers.get(REQUEST_ID_HEADER) ?? undefined;
  // Where to land after registering — set when an account-gated control
  // (e.g. Favorite on a parish) sent the visitor to /register.
  let next: string | null = null;
  let typed: Partial<Record<keyof KeptFields, unknown>> = {};
  // Every failure goes back to the form with that page and the fields the reader typed,
  // apart from the passwords, so that one mistake costs one correction.
  const redirectWithError = async (code: string) => {
    await keepFormFields("/register", typed);
    const query = new URLSearchParams({ error: code });
    if (next) query.set("next", next);
    return redirectTo(req, `/register?${query.toString()}`);
  };
  try {
    const payload = await readRegisterPayload(req);
    if (!payload.ok) {
      logger.warn("auth.register.bad_body", { requestId });
      return await redirectWithError("invalid");
    }
    next = safeNextPath(payload.data.next);
    typed = {
      firstName: payload.data.firstName,
      lastName: payload.data.lastName,
      email: payload.data.email,
    };

    // Before any database work: a post from a machine is told apart here by the form
    // itself (see @/lib/auth/signup-guard). A person this ever catches gets their names
    // and address back and is asked only for the password again.
    const formCheck = checkSignupForm({
      token: payload.data.formToken,
      trap: payload.data.trap,
      proof: payload.data.proof,
    });
    if (!formCheck.ok) {
      logger.warn("auth.register.refused", { requestId, reason: formCheck.reason });
      return await redirectWithError("retry");
    }

    // The month and year of birth (Agreement section 4; owner, 2026-12-04), before anything
    // is counted or spent: under 13 makes no account, and 13 to 17 need the parent's box.
    // The answer is read here and nowhere else: it is not stored, not kept for the form, not
    // logged, and the refusal itself is not logged either.
    //
    // The page's own script refuses each of the three in its own words before anything is
    // sent, counting from the server's year and month, which only move forward by the time
    // the form arrives here. So only a post that went around the page lands here, and every
    // refusal goes back with the one code: the address it is sent back to, which the hosting
    // provider's request log keeps, never shows which way an age was refused.
    const age = checkAge({
      birthMonth: formBirthMonth(payload.data.birthMonth),
      birthYear: formBirthYear(payload.data.birthYear),
      parentConsent: payload.data.parentConsent === "on",
    });
    if (!age.ok) {
      if (age.error === "age_too_young") {
        // Nothing a child typed is kept for the form, not even for its minute.
        typed = {};
        await clearKeptFields("/register");
      }
      return await redirectWithError("birth_date_required");
    }

    // "I Agree with Terms & Conditions", checked, on the version this server has now: both
    // consents the record keeps (Agreement section 2). A form from before a new version is
    // sent back to agree to that one.
    const { consents } = payload.data;
    try {
      checkAcceptance({
        version: payload.data.agreementVersion,
        sha256: payload.data.agreementSha256,
        consents,
      });
    } catch (error) {
      const reason = error instanceof AgreementAcceptanceError ? error.reason : "consent_missing";
      return await redirectWithError(
        reason === "agreement_outdated" ? "agreement_outdated" : "agreement",
      );
    }

    // Confirm — read-only — that the account email schema is present. This
    // used to CREATE the tables mid-request; DDL on an unauthenticated POST
    // is not resilience, it is a schema-mutation primitive reachable by
    // anyone who can hit /api/auth/register. Creation now belongs to
    // `prisma migrate deploy` + scripts/validate-db.js, which run before
    // the server accepts its first request (see @/lib/security/auth-storage).
    //
    // Production fails closed: an account whose verification token can never
    // be written is a broken account, and the operator needs the deploy to
    // look broken rather than quietly produce unverifiable users. Outside
    // production the probe is advisory so a half-migrated dev database
    // doesn't block local sign-up.
    const storage = await checkAuthTokenStorage();
    if (!storage.ok) {
      logger.error("auth.register.storage_unavailable", {
        requestId,
        reason: storage.reason,
        ...(storage.reason === "missing_tables"
          ? { missing: storage.missing }
          : { detail: storage.detail }),
      });
      if (process.env.NODE_ENV === "production") {
        return await redirectWithError("server");
      }
    }

    const parsed = registerSchema.safeParse({
      firstName: payload.data.firstName,
      lastName: payload.data.lastName,
      email: payload.data.email,
      password: payload.data.password,
      passwordConfirm: payload.data.passwordConfirm,
      language: typeof payload.data.language === "string" ? payload.data.language : undefined,
    });

    if (!parsed.success) {
      return await redirectWithError(classifyError(parsed));
    }

    const ip = getClientIp(req);
    const limit = await rateLimit(`register:${ip}`, RATE_POLICIES.register, { ipAddress: ip });
    if (!limit.ok) return await redirectWithError("rate_limited");

    let existing;
    try {
      existing = await findUserByEmail(parsed.data.email);
    } catch (error) {
      const detail = describeWriteError(error);
      logApiError({
        method: "POST",
        route: "/api/auth/register",
        table: detail.table ?? "User",
        query: "findUserByEmail",
        error,
      });
      logger.error("auth.register.lookup_failed", {
        requestId,
        kind: detail.kind,
        table: detail.table,
        message: detail.message,
      });
      return await redirectWithError("server");
    }
    if (existing) return await redirectWithError("exists");

    // Only an attempt that would make an account gets this far, so only those spend the
    // form's note and the day's allowance.
    if (!(await spendSignupFormToken(formCheck.nonce, ip))) {
      logger.warn("auth.register.refused", { requestId, reason: "token_reused" });
      return await redirectWithError("retry");
    }
    const allowance = await takeSignupAllowance(ip);
    if (!allowance.ok) {
      // The site-wide limit stops real people too, so it is logged as an error for the
      // operator to see; one connection's limit is only a warning.
      const log = allowance.reason === "site_daily_cap" ? logger.error : logger.warn;
      log("auth.register.refused", { requestId, reason: allowance.reason });
      return await redirectWithError("daily_limit");
    }

    const language = await resolveLocaleFromRequest(req, parsed.data.language);

    let user;
    try {
      await prepareAgreementAcceptance();
      const ipForRecord = getClientIpOrNull(req);
      user = await createUser(
        { ...parsed.data, language },
        {
          // The account and its acceptance of the Agreement are made together.
          onCreated: (tx, created) =>
            recordAgreementAcceptance(
              {
                userId: created.id,
                version: payload.data.agreementVersion,
                sha256: payload.data.agreementSha256,
                locale: language,
                consents,
                method: "web-signup",
                platform: "web",
                ip: ipForRecord,
              },
              tx,
            ),
        },
      );
    } catch (error) {
      const detail = describeWriteError(error);
      logApiError({
        method: "POST",
        route: "/api/auth/register",
        table: detail.table ?? "User",
        query: "createUser",
        error,
      });
      logger.error("auth.register.create_failed", {
        requestId,
        kind: detail.kind,
        table: detail.table,
        message: detail.message,
      });
      // Race with a concurrent signup is the most common write error here —
      // surface it as the user-facing "exists" case so the form gets a useful
      // message rather than a generic server error.
      if (detail.kind === "unique_violation") {
        return await redirectWithError("exists");
      }
      // missing_table / missing_column are operator-fixable (run migrations)
      // but the user can do nothing about them; show the generic server
      // error and let the structured log carry the diagnosis.
      return await redirectWithError("server");
    }

    // The administrator hears of a day with many new accounts, this form's and the apps'
    // together (@/lib/auth/new-accounts). It refuses nobody and never fails a sign-up.
    await countNewAccount();
    await recordMemberSignIn({
      userId: user.id,
      kind: "sign-up",
      door: "website",
      deviceLabel: deviceLabelFor(req.headers.get("user-agent")),
    });

    // One onboarding email that welcomes the user AND carries the
    // email-verification link as its CTA, with the link's six-digit code
    // under it — replaces the previous flow that sent two near-duplicate
    // messages back-to-back. Failures must not block account creation, but
    // they MUST be logged loudly enough for the operator to see, and the
    // page the member lands on says the email could not be sent and offers
    // Resend, rather than claiming an email that never left.
    let welcomeFailed = true;
    try {
      const issued = await issueEmailVerificationToken(user.id);
      logger.info("auth.email_verification.requested", {
        userId: user.id,
        requestId,
        // Never log the raw token or the code — only the expiration.
        expiresAt: issued.expiresAt.toISOString(),
      });
      const welcomeResult = await sendWelcomeEmail({
        user,
        token: issued.token,
        code: issued.code,
        expiresAt: issued.expiresAt,
      });
      // A skipped send (no RESEND_API_KEY: only a development or test server) is not
      // reported to the member as a failure; it is logged for the operator below.
      welcomeFailed = !welcomeResult.ok;
      if (!welcomeResult.ok) {
        // Delivery_failed: Resend rejected the send. Surface the
        // structured error fields (name + message) so the operator
        // log line names the cause (sender domain unverified,
        // restricted API key, invalid recipient, …).
        logger.error("auth.welcome.delivery_failed", {
          userId: user.id,
          requestId,
          reason: welcomeResult.reason,
          errorName: welcomeResult.errorName,
          errorMessage: welcomeResult.errorMessage,
          statusCode: welcomeResult.statusCode,
        });
      } else if (welcomeResult.delivery === "skipped") {
        // RESEND_API_KEY not configured: log loudly so the operator
        // notices that new accounts are not getting verification
        // links. Account creation still succeeds.
        logger.error("auth.welcome.email_not_configured", {
          userId: user.id,
          requestId,
          reason: "RESEND_API_KEY missing",
        });
      } else {
        logger.info("auth.welcome.sent", {
          userId: user.id,
          requestId,
          delivery: welcomeResult.delivery,
        });
      }
    } catch (error) {
      // The token write itself threw — almost always a missing
      // EmailVerificationToken table or a missing column. Account is
      // still created; the user can request a fresh verification email
      // from /profile once the operator runs migrations.
      const detail = describeWriteError(error);
      logger.error("auth.welcome.token_creation_failed", {
        userId: user.id,
        requestId,
        kind: detail.kind,
        table: detail.table,
        message: detail.message,
      });
    }

    try {
      const deviceCredential = req.cookies?.get(DEVICE_CREDENTIAL_COOKIE)?.value ?? null;
      // This browser now counts as the member's own (login-guard.ts).
      await recordSignInSuccess(user.id, { kind: "web", credential: deviceCredential });
      const session = await getSession();
      recordUserSignIn(
        session,
        user,
        await createWebSession(user.id, {
          userAgent: req.headers.get("user-agent"),
          deviceCredential,
        }),
      );
      session.locale = language;
      await session.save();
    } catch (error) {
      const detail = describeWriteError(error);
      logger.error("auth.register.session_failed", {
        userId: user.id,
        requestId,
        kind: detail.kind,
        table: detail.table ?? "Session",
        message: detail.message,
      });
      // Account exists but session couldn't be established — send the user
      // to the login page rather than blowing up the request.
      // /login forwards `next` into LoginForm, which posts it back to the
      // login route, so the visitor still lands where they started.
      return redirectTo(
        req,
        next ? `/login?registered=1&next=${encodeURIComponent(next)}` : "/login?registered=1",
      );
    }

    // Persist the chosen locale to the cookie so the next page load uses it.
    const cookieStore = await cookies();
    cookieStore.set(LOCALE_COOKIE_NAME, language, LOCALE_COOKIE_OPTIONS);

    await clearKeptFields("/register");
    // The member's next step: "We have sent a verification email to <address>. Open it and
    // select “Verify email”, or enter the 6-digit code below." Verifying is never required:
    // the page's "Not now" goes on to where the member was going.
    return redirectTo(
      req,
      verifyEmailPagePath({ next: next ?? DEFAULT_NEXT, sent: welcomeFailed ? "0" : undefined }),
    );
  } catch (error) {
    logApiError({
      method: "POST",
      route: "/api/auth/register",
      error,
    });
    logger.error("auth.register.unhandled", {
      requestId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return redirectWithError("server");
  }
}
