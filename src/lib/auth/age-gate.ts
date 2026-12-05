/**
 * The age question at sign-up (owner, 2026-12-04; Via Fidei Agreement section 4), the same
 * on the website's form and in the apps (docs/api-v1.md §7.2): the month and year of birth.
 * Under 13 gets no account; 13 to 17 must confirm that a parent or guardian agrees.
 *
 * The answers are used for this check and for nothing else: never stored, never logged, never
 * kept in the form's flash cookie, never sent on. Nothing here touches node:crypto, the
 * database or a logger, so the form's own script can run the very same check.
 */

/** No account below this age (Agreement section 4(a)). */
export const MIN_ACCOUNT_AGE = 13;
/** Below this age a parent or guardian must agree (Agreement section 4(b)). */
export const ADULT_AGE = 18;

/** The form fields and the API's body keys (docs/api-v1.md §7.2). */
export const BIRTH_MONTH_FIELD = "birthMonth";
export const BIRTH_YEAR_FIELD = "birthYear";
export const PARENT_CONSENT_FIELD = "parentConsent";

/** Why an answer makes no account; the website's `?error=` and the API's `error.reason`. */
export type AgeGateError = "birth_date_required" | "age_too_young" | "parent_consent_required";

export const AGE_GATE_ERRORS: readonly AgeGateError[] = [
  "birth_date_required",
  "age_too_young",
  "parent_consent_required",
];

/** A month (1 to 12) of a year. */
export interface YearMonth {
  year: number;
  month: number;
}

/**
 * The year and month the check counts from: the server's clock, in UTC. The website hands
 * the same value to its form, so the page and the server agree on who sees the parent's box.
 */
export function currentYearMonth(now: Date = new Date()): YearMonth {
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

/**
 * A birth month and year as the contract defines them (an integer month 1 to 12 and a
 * four-digit integer year), or null. A month after the current one is no one's birth.
 */
export function birthYearMonth(
  birthMonth: unknown,
  birthYear: unknown,
  today: YearMonth,
): YearMonth | null {
  if (typeof birthMonth !== "number" || !Number.isInteger(birthMonth)) return null;
  if (typeof birthYear !== "number" || !Number.isInteger(birthYear)) return null;
  if (birthMonth < 1 || birthMonth > 12) return null;
  if (birthYear < 1000 || birthYear > 9999) return null;
  if (birthYear > today.year || (birthYear === today.year && birthMonth > today.month)) {
    return null;
  }
  return { year: birthYear, month: birthMonth };
}

/**
 * Age in whole years from a month and year of birth. Without the day, a birthday in the
 * current month counts as not yet reached:
 * age = currentYear - birthYear - (birthMonth >= currentMonth ? 1 : 0).
 */
export function ageInYears(birth: YearMonth, today: YearMonth): number {
  return today.year - birth.year - (birth.month >= today.month ? 1 : 0);
}

export type AgeBand = "too_young" | "minor" | "adult";

export function ageBand(age: number): AgeBand {
  if (age < MIN_ACCOUNT_AGE) return "too_young";
  if (age < ADULT_AGE) return "minor";
  return "adult";
}

export type AgeCheck = { ok: true } | { ok: false; error: AgeGateError };

/**
 * The whole rule: a valid month and year of birth, at least 13, and under 18 only with
 * `parentConsent === true`. Anything else is refused with the reason the contract names.
 */
export function checkAge(
  input: { birthMonth: unknown; birthYear: unknown; parentConsent: unknown },
  today: YearMonth = currentYearMonth(),
): AgeCheck {
  const birth = birthYearMonth(input.birthMonth, input.birthYear, today);
  if (!birth) return { ok: false, error: "birth_date_required" };
  const band = ageBand(ageInYears(birth, today));
  if (band === "too_young") return { ok: false, error: "age_too_young" };
  if (band === "minor" && input.parentConsent !== true) {
    return { ok: false, error: "parent_consent_required" };
  }
  return { ok: true };
}

/**
 * A number typed into a form field, or null when it is anything else: digits only, `min`
 * to `max` of them, spaces around ignored, and full-width digits (as some keyboards for
 * Chinese and Korean type them) read as the plain ones.
 */
export function formInteger(value: unknown, digits: { min: number; max: number }): number | null {
  if (typeof value !== "string") return null;
  const text = value.normalize("NFKC").trim();
  if (text.length < digits.min || text.length > digits.max || !/^[0-9]+$/.test(text)) return null;
  return Number(text);
}

/** The form's month field (one or two digits) as the check reads it. */
export const formBirthMonth = (value: unknown) => formInteger(value, { min: 1, max: 2 });
/** The form's year field (exactly four digits) as the check reads it. */
export const formBirthYear = (value: unknown) => formInteger(value, { min: 4, max: 4 });

/** The website form's words for the question, in the reader's language. */
export type BirthDateLabels = {
  /** The group's name: "Month and year of birth". */
  legend: string;
  /** Under the name: what the answer is for, and that it is not saved. */
  hint: string;
  month: string;
  /** The month list's empty first choice. */
  chooseMonth: string;
  /** The twelve month names, January first. */
  months: readonly string[];
  year: string;
  /** No month, or a year that is not four digits or is still to come. */
  invalid: string;
  tooYoung: string;
  /** Shown, and said, when the parent's box appears. */
  parentNeeded: string;
  /** The parent's box. */
  parentConsent: string;
  /** The parent's box left unticked. */
  parentMissing: string;
};
