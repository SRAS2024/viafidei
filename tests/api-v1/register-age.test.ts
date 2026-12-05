/**
 * The apps' sign-up asks the month and year of birth (owner, 2026-12-04; docs/api-v1.md
 * §7.2), as the website's form does: under 13 no account, 13 to 17 only with
 * `parentConsent: true`. Each refusal is a 400 with its own `error.reason`, comes before the
 * registration note or any daily allowance is spent, and nothing about the age is stored or
 * logged.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = vi.fn();
vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimit(...args) };
});

const findUserByEmail = vi.fn();
const createUser = vi.fn();
const issueEmailVerificationToken = vi.fn();
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    findUserByEmail: (...a: unknown[]) => findUserByEmail(...a),
    createUser: (...a: unknown[]) => createUser(...a),
    issueEmailVerificationToken: (...a: unknown[]) => issueEmailVerificationToken(...a),
  };
});

const sendWelcomeEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendWelcomeEmail: (...a: unknown[]) => sendWelcomeEmail(...a) }));

const recordAgreementAcceptance = vi.fn();
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return {
    ...actual,
    prepareAgreementAcceptance: async () => undefined,
    recordAgreementAcceptance: (...a: unknown[]) => recordAgreementAcceptance(...a),
  };
});

const recordSignInSuccess = vi.fn();
vi.mock("@/lib/auth/login-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/login-guard")>();
  return { ...actual, recordSignInSuccess: (...a: unknown[]) => recordSignInSuccess(...a) };
});

const createAppSession = vi.fn();
vi.mock("@/lib/auth/app-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/app-session")>();
  return { ...actual, createAppSession: (...a: unknown[]) => createAppSession(...a) };
});

vi.mock("@/lib/api-v1/agreement", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-v1/agreement")>();
  return { ...actual, agreementForMe: async () => ({ required: false }) };
});

import { NextRequest } from "next/server";

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { currentYearMonth } from "@/lib/auth/age-gate";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

const NOW = currentYearMonth();
/** A month and year of birth that make someone exactly `years` old today, whatever the month. */
const bornYearsAgo = (years: number) =>
  NOW.month > 1
    ? { birthMonth: 1, birthYear: NOW.year - years }
    : { birthMonth: 12, birthYear: NOW.year - years - 1 };

const USER = {
  id: "u_new",
  email: "emma@example.com",
  emailVerifiedAt: null,
  firstName: "Emma",
  lastName: "Dawson",
  language: "en",
  createdAt: new Date("2026-12-04T12:00:00Z"),
};

function body(extra: Record<string, unknown>) {
  return {
    email: "emma@example.com",
    password: "Str0ng!Password-1",
    firstName: "Emma",
    lastName: "Dawson",
    registrationToken: issueAppRegistrationToken(Date.now() - 10_000).token,
    device: { platform: "ios", name: "Emma's iPhone", appVersion: "1.0.0 (1)" },
    agreement: {
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      consents: { agreement: true, faith: true },
    },
    ...extra,
  };
}

const post = (payload: unknown) =>
  registerPost(
    new NextRequest(
      new Request("http://localhost/api/v1/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.7",
          "x-client": "viafidei-ios/1",
        },
        body: JSON.stringify(payload),
      }),
    ),
  );

/** Every line the server wrote to its logs during the test. */
let logged: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  logged = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    });
  }
  rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
  findUserByEmail.mockResolvedValue(null);
  createUser.mockImplementation(async (_input, opts) => {
    await opts?.onCreated?.({} as never, USER);
    return USER;
  });
  recordAgreementAcceptance.mockResolvedValue({ id: "a1", acceptedAt: new Date() });
  issueEmailVerificationToken.mockResolvedValue({ token: "t", expiresAt: new Date() });
  sendWelcomeEmail.mockResolvedValue({ ok: true, delivery: "sent" });
  recordSignInSuccess.mockResolvedValue(undefined);
  createAppSession.mockResolvedValue({
    tokens: { accessToken: "vfa_x", refreshToken: "vfr_x" },
    session: { id: "s1", platform: "ios", userId: USER.id },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** The limiter keys asked about: the route's own per-connection bucket comes first. */
const keys = () => rateLimit.mock.calls.map((call) => call[0] as string);

async function expectRefused(payload: unknown, reason: string) {
  rateLimit.mockClear();
  const res = await post(payload);
  expect(res.status).toBe(400);
  const { error } = await res.json();
  expect(error).toMatchObject({ code: "invalid_request", reason });
  expect(typeof error.message).toBe("string");
  // Nothing spent, nothing made: the app can fix the answer and send the same note again.
  expect(keys()).toEqual(["app-register:203.0.113.7"]);
  expect(findUserByEmail).not.toHaveBeenCalled();
  expect(createUser).not.toHaveBeenCalled();
  expect(recordAgreementAcceptance).not.toHaveBeenCalled();
  expect(sendWelcomeEmail).not.toHaveBeenCalled();
  return error;
}

describe("POST /api/v1/auth/register: the month and year of birth", () => {
  it("refuses a sign-up with no birth date as birth_date_required", async () => {
    await expectRefused(body({}), "birth_date_required");
  });

  it.each([
    ["the month alone", { birthMonth: 5 }],
    ["the year alone", { birthYear: 1987 }],
    ["a month of 0", { birthMonth: 0, birthYear: 1987 }],
    ["a month of 13", { birthMonth: 13, birthYear: 1987 }],
    ["a month as text", { birthMonth: "5", birthYear: 1987 }],
    ["a year as text", { birthMonth: 5, birthYear: "1987" }],
    ["a year of three digits", { birthMonth: 5, birthYear: 987 }],
    ["a year of five digits", { birthMonth: 5, birthYear: 19870 }],
    ["a month with a fraction", { birthMonth: 5.5, birthYear: 1987 }],
    ["null", { birthMonth: null, birthYear: null }],
    ["a year still to come", { birthMonth: 1, birthYear: NOW.year + 1 }],
  ])("refuses %s as birth_date_required", async (_name, answer) => {
    await expectRefused(body(answer), "birth_date_required");
  });

  it("refuses anyone under 13 as age_too_young, whatever else is sent", async () => {
    await expectRefused(body(bornYearsAgo(12)), "age_too_young");
    await expectRefused(body({ ...bornYearsAgo(12), parentConsent: true }), "age_too_young");
    await expectRefused(body(bornYearsAgo(5)), "age_too_young");
  });

  it("asks 13 to 17 for parentConsent true, and nothing else will do", async () => {
    for (const years of [13, 15, 17]) {
      await expectRefused(body(bornYearsAgo(years)), "parent_consent_required");
      for (const parentConsent of [false, "true", 1, null]) {
        await expectRefused(
          body({ ...bornYearsAgo(years), parentConsent }),
          "parent_consent_required",
        );
      }
    }
  });

  it("counts a birthday in the current month as not yet reached", async () => {
    // Turns 18 this month: still 17 until the month is over.
    await expectRefused(
      body({ birthMonth: NOW.month, birthYear: NOW.year - 18 }),
      "parent_consent_required",
    );
    // Turns 13 this month: still 12.
    await expectRefused(
      body({ birthMonth: NOW.month, birthYear: NOW.year - 13, parentConsent: true }),
      "age_too_young",
    );
  });

  it("makes the account for 13 to 17 with the parent's agreement", async () => {
    const res = await post(body({ ...bornYearsAgo(15), parentConsent: true }));
    expect(res.status).toBe(201);
    expect(createUser).toHaveBeenCalledTimes(1);
  });

  it("makes the account for an adult, who is asked nothing more", async () => {
    const res = await post(body({ birthMonth: 3, birthYear: 1987 }));
    expect(res.status).toBe(201);
    expect((await res.json()).user.email).toBe("emma@example.com");
    // A box sent anyway changes nothing.
    vi.clearAllMocks();
    rateLimit.mockResolvedValue({ ok: true, remaining: 9, resetAt: Date.now() + 60_000 });
    expect(
      (await post(body({ birthMonth: 3, birthYear: 1987, parentConsent: false }))).status,
    ).toBe(201);
  });

  it("checks the age before the registration note, so a refusal never spends it", async () => {
    // A note too young to use: the age is still what is answered.
    const tooSoon = issueAppRegistrationToken(Date.now()).token;
    const res = await post(body({ ...bornYearsAgo(10), registrationToken: tooSoon }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.reason).toBe("age_too_young");
  });

  it("still refuses an unknown field, so only these three are new", async () => {
    const res = await post(body({ ...bornYearsAgo(30), birthDay: 4 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.reason).toBeUndefined();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("stores nothing about the age: not with the account, not with the Agreement record", async () => {
    const res = await post(body({ birthMonth: 3, birthYear: 1987 }));
    expect(res.status).toBe(201);
    expect(Object.keys(createUser.mock.calls[0]![0]).sort()).toEqual([
      "email",
      "firstName",
      "language",
      "lastName",
      "password",
    ]);
    const record = recordAgreementAcceptance.mock.calls[0]![0] as Record<string, unknown>;
    expect(record).not.toHaveProperty("birthMonth");
    expect(record).not.toHaveProperty("birthYear");
    expect(record).not.toHaveProperty("parentConsent");
    const written = JSON.stringify([
      createUser.mock.calls,
      recordAgreementAcceptance.mock.calls,
      createAppSession.mock.calls,
      recordSignInSuccess.mock.calls,
      sendWelcomeEmail.mock.calls,
    ]);
    expect(written).not.toMatch(/birth|parentConsent|1987/);
  });

  it("logs nothing about the age, whether it is refused or accepted", async () => {
    await post(body(bornYearsAgo(12)));
    await post(body({ ...bornYearsAgo(15) }));
    await post(body({}));
    await post(body({ ...bornYearsAgo(15), parentConsent: true }));
    await post(body({ birthMonth: 3, birthYear: 1987 }));
    const all = logged.join("\n");
    expect(all).not.toMatch(/birth|parent|age_too_young|1987/i);
    expect(all).not.toContain(String(NOW.year - 12));
    expect(all).not.toContain(String(NOW.year - 15));
  });
});

describe("POST /api/v1/auth/register: the verification email", () => {
  it("sends the welcome email with the link's six-digit code, and says it was sent", async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    issueEmailVerificationToken.mockResolvedValue({ token: "raw", code: "042917", expiresAt });
    const res = await post(body(bornYearsAgo(30)));
    expect(res.status).toBe(201);
    expect((await res.json()).verificationEmailSent).toBe(true);
    expect(sendWelcomeEmail).toHaveBeenCalledWith({
      user: USER,
      token: "raw",
      code: "042917",
      expiresAt,
    });
  });

  it("says when it could not be sent, and still makes the account", async () => {
    sendWelcomeEmail.mockResolvedValue({ ok: false, reason: "delivery_failed" });
    let res = await post(body(bornYearsAgo(30)));
    expect(res.status).toBe(201);
    expect((await res.json()).verificationEmailSent).toBe(false);
    issueEmailVerificationToken.mockRejectedValue(new Error("db down"));
    res = await post(body(bornYearsAgo(30)));
    expect(res.status).toBe(201);
    expect((await res.json()).verificationEmailSent).toBe(false);
  });
});
