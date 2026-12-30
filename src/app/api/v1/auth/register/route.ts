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
import { createUser, findUserByEmail, issueEmailVerificationToken } from "@/lib/auth";
import { ADULT_AGE, checkAge, MIN_ACCOUNT_AGE, type AgeGateError } from "@/lib/auth/age-gate";
import { verifyAppAttestation } from "@/lib/auth/app-attestation";
import {
  checkAppRegistrationToken,
  spendAppRegistrationToken,
  takeAppSignupAllowance,
  takeAppSignupTry,
  takeAppWelcomeAllowance,
} from "@/lib/auth/app-registration";
import { cleanDeviceName, createAppSession } from "@/lib/auth/app-session";
import { recordSignInSuccess } from "@/lib/auth/login-guard";
import { countNewAccount } from "@/lib/auth/new-accounts";
import { checkPasswordStrength, isPlaceholderName } from "@/lib/auth/schemas";
import { recordMemberSignIn } from "@/lib/accounts/sign-ins";
import { sendWelcomeEmail } from "@/lib/email";
import { logger } from "@/lib/observability";
import { getEdgeClientIp } from "@/lib/security/request";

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
 * The welcome email with the "Verify email" link and its six-digit code (§7.6), in the
 * member's language, as on the website; true when it went out.
 *
 * Past the day's automatic emails (app-registration.ts takeAppWelcomeAllowance) it is held
 * back: the account is made and signed in all the same, no link or code is made for an
 * email that is not sent, and the operator's log says why. The app reads
 * `verificationEmailSent` false, says that the email could not be sent and offers Resend,
 * which has its own allowance (email-verification.ts).
 */
async function sendVerificationWelcome(
  user: Awaited<ReturnType<typeof createUser>>,
  ip: string,
): Promise<boolean> {
  const allowance = await takeAppWelcomeAllowance(ip, user.email);
  if (!allowance.ok) {
    // The apps' whole day holds back everybody's email, so it is logged as an error for the
    // operator to see; one connection's, or one mailbox's, is only a warning.
    const everybody = allowance.refusedBy === "appWelcomeSiteDaily";
    const mailbox = allowance.refusedBy === "emailVerificationMailboxDaily";
    (everybody ? logger.error : logger.warn)("auth.welcome.withheld", {
      userId: user.id,
      reason: everybody
        ? "site_daily_emails"
        : mailbox
          ? "mailbox_daily_emails"
          : "ip_daily_emails",
    });
    return false;
  }
  let wentOut = false;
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
    wentOut = sent.ok;
  } catch (error) {
    logger.error("auth.welcome.token_creation_failed", {
      userId: user.id,
      message: (error as Error)?.message ?? "unknown_error",
    });
  }
  // An email that did not go out leaves its place to the next new member.
  if (!wentOut) await allowance.giveBack();
  return wentOut;
}

/**
 * Create an account from the app (docs/api-v1.md §7) and sign this device in. The same
 * guards as the website's form, in the app's terms: the month and year of birth (under 13
 * no account, 13 to 17 with a parent's or guardian's agreement), a signed registration note
 * no younger than three seconds and used once, then the apps' own limits
 * (src/lib/auth/app-registration.ts), wide enough for a whole parish on one Wi-Fi.
 *
 * The order is what keeps one person from costing the others on the same connection: what
 * the request alone can tell (the age, the Agreement, the note, the name, the password) is
 * refused first and takes nothing; a try that makes no account (the address has one already)
 * takes one of the hour's, and one that does gives it back; and a place of the day is taken
 * only for an account that is about to be made, and given back when it is not.
 */
export const POST = v1Route({ policy: null, cache: "none" }, async (ctx) => {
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

  // From here the accounts are asked, so from here a try counts: an address book cannot be
  // checked against them faster than this, and each try costs a note as well.
  const ip = getEdgeClientIp(ctx.req);
  const hourly = await takeAppSignupTry(ip);
  if (!hourly.ok) {
    logger.warn("auth.app_register.refused", { reason: "ip_hourly_tries" });
    throw new V1Error("rate_limited", "Too many requests; wait and try again.", {
      retryAfter: hourly.retryAfterSeconds,
    });
  }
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
  const allowance = await takeAppSignupAllowance(ip);
  if (!allowance.ok) {
    // The apps' whole day stops real people everywhere, so it is logged as an error for the
    // operator to see; one connection's is only a warning.
    const everybody = allowance.refusedBy === "appRegisterSiteDaily";
    (everybody ? logger.error : logger.warn)("auth.app_register.refused", {
      reason: everybody ? "site_daily_cap" : "ip_daily_cap",
    });
    throw new V1Error("rate_limited", "No more accounts can be created today.", {
      reason: "daily_limit",
      retryAfter: allowance.retryAfterSeconds,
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
              ip: ctx.ip,
            },
            tx,
          ),
      },
    );
  } catch (error) {
    // No account came of it (the address was taken a moment ago, say): the place in the day
    // goes to the next person.
    await allowance.giveBack();
    if (error instanceof AgreementAcceptanceError) throw agreementRefusal(error);
    if (/Unique constraint/i.test((error as Error)?.message ?? "")) {
      throw new V1Error("conflict", "An account already exists for this email.", {
        reason: "email_taken",
      });
    }
    throw error;
  }

  // An account came of it, so the day counts it and the hour does not: the next person on the
  // same Wi-Fi finds as many tries left as this one did.
  await hourly.giveBack();
  // The administrator hears of a day with many new accounts (new-accounts.ts).
  await countNewAccount();
  // Before the welcome email, which offers the apps only to a member who has never used one.
  await recordMemberSignIn({
    userId: user.id,
    kind: "sign-up",
    door: body.device.platform,
    deviceLabel: cleanDeviceName(body.device.name, body.device.platform),
    appVersion: body.device.appVersion,
  });
  // The app then shows "We have sent a verification email to …" with the code field, or,
  // when this is false, says it could not be sent and offers Resend.
  const verificationEmailSent = await sendVerificationWelcome(user, ip);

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
