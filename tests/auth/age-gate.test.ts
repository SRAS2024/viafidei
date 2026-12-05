/**
 * The age question at sign-up (owner, 2026-12-04; Via Fidei Agreement section 4), as the
 * website's form, its route and the apps' register endpoint all check it: under 13 no
 * account, 13 to 17 only with a parent's or guardian's agreement. Without the day of birth,
 * a birthday in the current month counts as not yet reached.
 */
import { describe, expect, it } from "vitest";

import {
  ADULT_AGE,
  ageBand,
  ageInYears,
  birthYearMonth,
  checkAge,
  currentYearMonth,
  formBirthMonth,
  formBirthYear,
  MIN_ACCOUNT_AGE,
} from "@/lib/auth/age-gate";

// 4 December 2026, the day of the owner's decision.
const TODAY = { year: 2026, month: 12 };
const JUNE = { year: 2026, month: 6 };

const answer = (birthMonth: unknown, birthYear: unknown, parentConsent?: unknown) => ({
  birthMonth,
  birthYear,
  parentConsent,
});

describe("age from a month and year of birth", () => {
  it("follows the contract's formula, a birthday this month not yet reached", () => {
    // age = currentYear - birthYear - (birthMonth >= currentMonth ? 1 : 0)
    expect(ageInYears({ year: 2013, month: 5 }, JUNE)).toBe(13);
    expect(ageInYears({ year: 2013, month: 6 }, JUNE)).toBe(12);
    expect(ageInYears({ year: 2013, month: 7 }, JUNE)).toBe(12);
    expect(ageInYears({ year: 2008, month: 5 }, JUNE)).toBe(18);
    expect(ageInYears({ year: 2008, month: 6 }, JUNE)).toBe(17);
    expect(ageInYears({ year: 1990, month: 1 }, { year: 2026, month: 1 })).toBe(35);
    // Born December 1990: still 36 in January 2027, 37 only from that December.
    expect(ageInYears({ year: 1990, month: 12 }, { year: 2027, month: 1 })).toBe(36);
    expect(ageInYears({ year: 1990, month: 12 }, { year: 2028, month: 1 })).toBe(37);
  });

  it("names the three bands at 13 and 18", () => {
    expect(MIN_ACCOUNT_AGE).toBe(13);
    expect(ADULT_AGE).toBe(18);
    expect(ageBand(12)).toBe("too_young");
    expect(ageBand(13)).toBe("minor");
    expect(ageBand(17)).toBe("minor");
    expect(ageBand(18)).toBe("adult");
    expect(ageBand(90)).toBe("adult");
  });

  it("counts from the server's own clock, in UTC", () => {
    expect(currentYearMonth(new Date("2026-12-04T15:00:00Z"))).toEqual({ year: 2026, month: 12 });
    // New Year's Eve in California is already January in UTC.
    expect(currentYearMonth(new Date("2027-01-01T03:00:00Z"))).toEqual({ year: 2027, month: 1 });
  });
});

describe("what counts as a month and year of birth", () => {
  it("takes an integer month 1 to 12 and a four-digit integer year", () => {
    expect(birthYearMonth(1, 1990, TODAY)).toEqual({ year: 1990, month: 1 });
    expect(birthYearMonth(12, 2000, TODAY)).toEqual({ year: 2000, month: 12 });
  });

  it.each([
    ["a month of 0", 0, 1990],
    ["a month of 13", 13, 1990],
    ["a month with a fraction", 5.5, 1990],
    ["a month sent as text", "5", 1990],
    ["a year of three digits", 5, 990],
    ["a year of five digits", 5, 19900],
    ["a year with a fraction", 5, 1990.5],
    ["a year sent as text", 5, "1990"],
    ["nothing at all", undefined, undefined],
    ["null", null, null],
    ["not a number", Number.NaN, 1990],
    ["a month still to come this year", 12, 2026, { year: 2026, month: 11 }],
    ["a year still to come", 1, 2027],
  ])("refuses %s", (_name, month, year, today = TODAY) => {
    expect(birthYearMonth(month, year, today as typeof TODAY)).toBeNull();
    expect(checkAge(answer(month, year, true), today as typeof TODAY)).toEqual({
      ok: false,
      error: "birth_date_required",
    });
  });

  it("reads the form's fields as typed, digits only", () => {
    expect(formBirthMonth("3")).toBe(3);
    expect(formBirthMonth("03")).toBe(3);
    expect(formBirthMonth(" 11 ")).toBe(11);
    expect(formBirthMonth("")).toBeNull();
    expect(formBirthMonth("March")).toBeNull();
    expect(formBirthMonth("123")).toBeNull();
    expect(formBirthMonth("-1")).toBeNull();
    expect(formBirthYear("1990")).toBe(1990);
    // Full-width digits, as some Chinese and Korean keyboards type them.
    expect(formBirthYear("１９９０")).toBe(1990);
    expect(formBirthYear("199")).toBeNull();
    expect(formBirthYear("19900")).toBeNull();
    expect(formBirthYear("1990.0")).toBeNull();
    expect(formBirthYear("1e3")).toBeNull();
    expect(formBirthYear(null)).toBeNull();
    expect(formBirthYear(1990)).toBeNull();
  });
});

describe("the whole rule", () => {
  it("makes no account under 13, whatever box is ticked", () => {
    expect(checkAge(answer(12, 2013), TODAY)).toEqual({ ok: false, error: "age_too_young" });
    expect(checkAge(answer(12, 2013, true), TODAY)).toEqual({ ok: false, error: "age_too_young" });
    expect(checkAge(answer(1, 2026), TODAY)).toEqual({ ok: false, error: "age_too_young" });
    // Born this month: the birthday is not reached yet, and a newborn is not 13.
    expect(checkAge(answer(12, 2026), TODAY)).toEqual({ ok: false, error: "age_too_young" });
  });

  it("asks 13 to 17 for a parent's or guardian's agreement, and only true will do", () => {
    // 13 since November 2026.
    expect(checkAge(answer(11, 2013), TODAY)).toEqual({
      ok: false,
      error: "parent_consent_required",
    });
    for (const consent of [false, "true", 1, "on", null, undefined]) {
      expect(checkAge(answer(11, 2013, consent), TODAY)).toEqual({
        ok: false,
        error: "parent_consent_required",
      });
    }
    expect(checkAge(answer(11, 2013, true), TODAY)).toEqual({ ok: true });
    // 17: turns 18 this month, which counts as not yet reached.
    expect(checkAge(answer(12, 2008, true), TODAY)).toEqual({ ok: true });
    expect(checkAge(answer(12, 2008), TODAY)).toEqual({
      ok: false,
      error: "parent_consent_required",
    });
  });

  it("asks nothing more of an adult, and ignores a box sent anyway", () => {
    expect(checkAge(answer(11, 2008), TODAY)).toEqual({ ok: true });
    expect(checkAge(answer(5, 1990), TODAY)).toEqual({ ok: true });
    expect(checkAge(answer(5, 1990, false), TODAY)).toEqual({ ok: true });
    expect(checkAge(answer(5, 1990, "anything"), TODAY)).toEqual({ ok: true });
  });

  it("counts from today when no day is given", () => {
    const now = currentYearMonth();
    expect(checkAge(answer(1, now.year - 40))).toEqual({ ok: true });
    expect(checkAge(answer(1, now.year - 5))).toEqual({ ok: false, error: "age_too_young" });
  });
});
