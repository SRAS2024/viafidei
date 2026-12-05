import { monthNames } from "@/lib/i18n/months";

import { ADULT_AGE, MIN_ACCOUNT_AGE, type AgeGateError, type BirthDateLabels } from "./age-gate";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The sign-up form's words for the month and year of birth, in the reader's language. */
export function birthDateLabels(t: T, locale: string): BirthDateLabels {
  return {
    legend: t("auth.birthDate.legend"),
    hint: t("auth.birthDate.hint"),
    month: t("auth.birthDate.month"),
    chooseMonth: t("auth.birthDate.chooseMonth"),
    months: monthNames(locale),
    year: t("auth.birthDate.year"),
    invalid: t("auth.birthDate.invalid"),
    tooYoung: t("auth.age.tooYoung", { min: MIN_ACCOUNT_AGE }),
    parentNeeded: t("auth.age.parentNeeded", { adult: ADULT_AGE }),
    parentConsent: t("auth.age.parentConsent"),
    parentMissing: t("auth.age.parentMissing"),
  };
}

/** What the form says when the server sent a reader back for their answer. */
export function ageGateMessage(t: T, error: AgeGateError): string {
  switch (error) {
    case "birth_date_required":
      return t("auth.birthDate.invalid");
    case "age_too_young":
      return t("auth.age.tooYoung", { min: MIN_ACCOUNT_AGE });
    case "parent_consent_required":
      return t("auth.age.parentMissing");
  }
}
