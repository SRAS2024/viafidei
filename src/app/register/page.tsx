import Link from "next/link";
import { AccountPage } from "@/components/profile/AccountPage";
import { AGE_GATE_ERRORS, currentYearMonth, type AgeGateError } from "@/lib/auth/age-gate";
import { ageGateMessage, birthDateLabels } from "@/lib/auth/age-gate-labels";
import { readKeptFields } from "@/lib/auth/form-flash";
import { safeNextPath } from "@/lib/auth/safe-next";
import { issueSignupFormToken } from "@/lib/auth/signup-guard";
import { getTranslator } from "@/lib/i18n/server";
import { currentAgreement } from "@/lib/legal/agreement";
import { agreementConsentLabels } from "@/lib/legal/labels";
import { RegisterForm, type RegisterErrorField } from "./RegisterForm";

export const metadata = { title: "Create account" };

/**
 * Which field a failure from the server belongs to, so it can be tied to it. A Map
 * because the code comes from the URL: on a plain object "constructor" and its like
 * would find inherited members, and a function cannot be handed to a client component.
 */
const ERROR_FIELD: ReadonlyMap<unknown, RegisterErrorField> = new Map([
  ["exists", "email"],
  ["weak", "password"],
  ["mismatch", "passwordConfirm"],
  // The form's bot guards turned the post away: names and address come back, the
  // password does not, so the message goes where the reader must type next.
  ["retry", "password"],
  // The Via Fidei Agreement's boxes were not both ticked.
  ["agreement", "agreement"],
  // The month and year of birth (Agreement section 4). The route sends every refusal back as
  // birth_date_required, so the address never shows an age (the page's own script has said
  // which it was before anything is sent); the other two are understood all the same.
  ["birth_date_required", "birthDate"],
  ["age_too_young", "birthDate"],
  ["parent_consent_required", "parentConsent"],
]);

const isAgeGateError = (code: unknown): code is AgeGateError =>
  (AGE_GATE_ERRORS as readonly unknown[]).includes(code);

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>;
}) {
  const { t, locale } = await getTranslator();
  const agreement = currentAgreement(locale);
  const { error, next: rawNext } = await searchParams;
  // A value that could leave the site never reaches the form or its links.
  const next = safeNextPath(rawNext) ?? undefined;
  const kept = error ? await readKeptFields() : {};
  // Each copy of the form carries its own signed note of when it was made, so the server
  // can tell a person from a script that posts it a fraction of a second after fetching it.
  const formToken = issueSignupFormToken();

  const errorMessage =
    error === "mismatch"
      ? t("auth.mismatch")
      : error === "weak"
        ? t("auth.weakPassword")
        : error === "exists"
          ? t("auth.error.exists")
          : error === "rate_limited"
            ? t("auth.error.rateLimited")
            : error === "agreement"
              ? t("agreement.missing")
              : error === "agreement_outdated"
                ? t("agreement.outdated")
                : error === "retry"
                  ? t("auth.error.retry", { button: t("auth.submitRegister") })
                  : error === "daily_limit"
                    ? t("auth.error.dailyLimit")
                    : isAgeGateError(error)
                      ? ageGateMessage(t, error)
                      : error === "server"
                        ? t("auth.error.generic")
                        : error
                          ? t("auth.error.generic")
                          : null;

  return (
    <AccountPage
      title={t("auth.register")}
      subtitle={t("auth.registerSubtitle")}
      links={
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          className="vf-link-action"
        >
          {t("auth.toLogin")}
        </Link>
      }
    >
      <RegisterForm
        labels={{
          firstName: t("auth.firstName"),
          lastName: t("auth.lastName"),
          email: t("auth.email"),
          password: t("auth.password"),
          passwordConfirm: t("auth.passwordConfirm"),
          passwordRequirements: t("auth.passwordRequirements"),
          submit: t("auth.submitRegister"),
          show: t("auth.showPassword"),
          hide: t("auth.hidePassword"),
          weakPassword: t("auth.weakPassword"),
          mismatch: t("auth.mismatch"),
          privacyBefore: t("auth.privacyNotice.before"),
          privacyLink: t("auth.privacyNotice.linkText"),
          privacyAfter: t("auth.privacyNotice.after"),
          leaveEmpty: t("auth.leaveEmpty"),
          needsScript: t("auth.register.needsScript"),
          birthDate: birthDateLabels(t, locale),
          agreement: agreementConsentLabels(t),
        }}
        agreement={{ version: agreement.version, sha256: agreement.sha256 }}
        today={currentYearMonth()}
        formToken={formToken}
        next={next}
        values={kept}
        error={errorMessage}
        errorField={ERROR_FIELD.get(error)}
      />
    </AccountPage>
  );
}
