import { presentUser } from "@/lib/api-v1/account";
import { agreementForMe, agreementRefusal } from "@/lib/api-v1/agreement";
import {
  AgreementAcceptanceError,
  checkAcceptance,
  prepareAgreementAcceptance,
  recordAgreementAcceptance,
} from "@/lib/legal/acceptance";
import { REGISTER_BODY } from "@/lib/api-v1/auth-schemas";
import { ok, readBody, V1Error, v1Route } from "@/lib/api-v1/http";
import { takeOrRefuse } from "@/lib/api-v1/limits";
import { createUser, findUserByEmail, issueEmailVerificationToken } from "@/lib/auth";
import { ADULT_AGE, checkAge, MIN_ACCOUNT_AGE, type AgeGateError } from "@/lib/auth/age-gate";
import { verifyAppAttestation } from "@/lib/auth/app-attestation";
import { checkAppRegistrationToken, spendAppRegistrationToken } from "@/lib/auth/app-registration";
import { createAppSession } from "@/lib/auth/app-session";
import { recordSignInSuccess } from "@/lib/auth/login-guard";
import { checkPasswordStrength, isPlaceholderName } from "@/lib/auth/schemas";
import { takeSignupAllowance } from "@/lib/auth/signup-guard";
import { sendWelcomeEmail } from "@/lib/email";
import { logger } from "@/lib/observability";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The API's words for each age refusal (English, for logs only; the apps show their own). */
const AGE_REFUSAL: Record<AgeGateError, string> = {
  birth_date_required:
    "Send the month and year of birth: birthMonth an integer 1 to 12, birthYear a four-digit integer.",
  age_too_young: `Via Fidei accounts are for people ${MIN_ACCOUNT_AGE} and older.`,
  parent_consent_required: `Under ${ADULT_AGE}, a parent or guardian must agree: send parentConsent true.`,
};

/**
 * Create an account from the app (docs/api-v1.md §7) and sign this device in. The same
 * guards as the website's form, in the app's terms: the month and year of birth (under 13
 * no account, 13 to 17 with a parent's or guardian's agreement), a signed registration note
 * no younger than three seconds and used once, the device's attestation, then the
 * per-connection and site-wide daily caps: the apps' own, as tight as the website's until
 * the attestation is verified (signup-guard takeSignupAllowance). One welcome email with the verification link
 * and its six-digit code, in the member's language, as on the website.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
  const { ip } = ctx;
  await takeOrRefuse(`app-register:${ip ?? "unknown"}`, "register", { ip });
  const body = await readBody(ctx, REGISTER_BODY);

  // The age question (owner, 2026-12-04), before anything is spent, so the app can correct
  // the answer and send the same request again. The month and year are read here and go no
  // further: not to the account, not to the Agreement record, not to any log.
  const age = checkAge({
    birthMonth: body.birthMonth,
    birthYear: body.birthYear,
    parentConsent: body.parentConsent,
  });
  if (!age.ok) {
    throw new V1Error("invalid_request", AGE_REFUSAL[age.error], { reason: age.error });
  }

  // A stale Agreement is refused before anything is spent, so the app can show the new
  // version and send the same request again.
  try {
    checkAcceptance(body.agreement);
  } catch (error) {
    if (error instanceof AgreementAcceptanceError) throw agreementRefusal(error);
    throw error;
  }

  const note = checkAppRegistrationToken(body.registrationToken);
  if (!note.ok) {
    logger.warn("auth.app_register.refused", { reason: note.reason });
    throw new V1Error("forbidden", "Ask for a new registration token and try again.", {
      reason: note.reason === "too_fast" ? "too_fast" : "registration_token_invalid",
    });
  }
  if (isPlaceholderName(body.firstName, body.lastName)) {
    throw new V1Error("unprocessable", "Enter your own first and last name.", {
      reason: "placeholder_name",
    });
  }
  if (checkPasswordStrength(body.password) !== null) {
    throw new V1Error("unprocessable", "The password does not meet the rules.", {
      reason: "weak_password",
    });
  }
  // Each try costs a note (rate-limited where it is issued), so an address book cannot
  // be checked against the accounts here faster than people sign up.
  if (!(await spendAppRegistrationToken(note.nonce, ip))) {
    throw new V1Error("forbidden", "Ask for a new registration token and try again.", {
      reason: "registration_token_used",
    });
  }
  const verdict = await verifyAppAttestation({
    platform: body.attestation?.platform ?? body.device.platform,
    token: body.attestation?.token ?? null,
    keyId: body.attestation?.keyId ?? null,
    challenge: note.nonce,
  });
  if (verdict === "failed") {
    logger.warn("auth.app_register.refused", { reason: "attestation_failed" });
    throw new V1Error("forbidden", "This device could not be verified.", {
      reason: "attestation_failed",
    });
  }
  if (await findUserByEmail(body.email)) {
    throw new V1Error("conflict", "An account already exists for this email.", {
      reason: "email_taken",
    });
  }
  const allowance = await takeSignupAllowance(
    ip ?? "unknown",
    verdict === "verified" ? "app-verified" : "app",
  );
  if (!allowance.ok) {
    (allowance.reason === "site_daily_cap" ? logger.error : logger.warn)(
      "auth.app_register.refused",
      { reason: allowance.reason },
    );
    throw new V1Error("rate_limited", "No more accounts can be created today.", {
      reason: "daily_limit",
      retryAfter: 3600,
    });
  }

  let user;
  try {
    await prepareAgreementAcceptance();
    user = await createUser(
      {
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        password: body.password,
        language: body.language ?? ctx.locale,
      },
      {
        // The account and its acceptance of the Agreement are made together.
        onCreated: (tx, created) =>
          recordAgreementAcceptance(
            {
              userId: created.id,
              version: body.agreement.version,
              sha256: body.agreement.sha256,
              shownLocale: body.agreement.shownLocale ?? null,
              locale: body.language ?? ctx.locale,
              consents: body.agreement.consents,
              method: "app-signup",
              platform: body.device.platform,
              appVersion: body.device.appVersion ?? null,
              ip,
            },
            tx,
          ),
      },
    );
  } catch (error) {
    if (error instanceof AgreementAcceptanceError) throw agreementRefusal(error);
    if (/Unique constraint/i.test((error as Error)?.message ?? "")) {
      throw new V1Error("conflict", "An account already exists for this email.", {
        reason: "email_taken",
      });
    }
    throw error;
  }

  // The welcome email with the "Verify email" link and its six-digit code (§7.6). The app
  // then shows "We have sent a verification email to …" with the code field, or, when
  // `verificationEmailSent` is false, says it could not be sent and offers Resend.
  let verificationEmailSent = false;
  try {
    const issued = await issueEmailVerificationToken(user.id);
    const sent = await sendWelcomeEmail({
      user,
      token: issued.token,
      code: issued.code,
      expiresAt: issued.expiresAt,
    });
    if (!sent.ok) {
      logger.error("auth.welcome.delivery_failed", { userId: user.id, reason: sent.reason });
    } else if (sent.delivery === "skipped") {
      logger.error("auth.welcome.email_not_configured", { userId: user.id });
    }
    // A skipped send happens only on a server with no email key (development, tests).
    verificationEmailSent = sent.ok;
  } catch (error) {
    logger.error("auth.welcome.token_creation_failed", {
      userId: user.id,
      message: (error as Error)?.message ?? "unknown_error",
    });
  }

  await recordSignInSuccess(user.id, { kind: "app", installId: body.device.installId });
  const { tokens, session } = await createAppSession(user.id, body.device);
  logger.info("auth.app_register.created", { userId: user.id, attestation: verdict });
  return ok(
    {
      user: presentUser(user),
      tokens,
      agreement: await agreementForMe(user, session),
      verificationEmailSent,
    },
    { status: 201 },
  );
});
