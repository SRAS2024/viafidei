import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

const rateLimitMock = vi.fn();
const findUserByEmailMock = vi.fn();
const createUserMock = vi.fn();
const issueEmailVerificationTokenMock = vi.fn();
const sendEmailVerificationEmailMock = vi.fn();
const sendWelcomeEmailMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("@/lib/security/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
    "@/lib/security/rate-limit",
  );
  return { ...actual, rateLimit: (...args: unknown[]) => rateLimitMock(...args) };
});

const reportSuspiciousActivityMock = vi.fn();
vi.mock("@/lib/security/security-events", () => ({
  reportSuspiciousActivity: (...args: unknown[]) => reportSuspiciousActivityMock(...args),
}));

vi.mock("@/lib/auth/web-session", () => ({
  createWebSession: async () => "vfw_test",
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/schemas")>("@/lib/auth/schemas");
  return {
    ...actual,
    findUserByEmail: (...args: unknown[]) => findUserByEmailMock(...args),
    createUser: (...args: unknown[]) => createUserMock(...args),
    issueEmailVerificationToken: (...args: unknown[]) => issueEmailVerificationTokenMock(...args),
    getSession: (...args: unknown[]) => getSessionMock(...args),
  };
});

vi.mock("@/lib/email", () => ({
  sendEmailVerificationEmail: (...args: unknown[]) => sendEmailVerificationEmailMock(...args),
  sendWelcomeEmail: (...args: unknown[]) => sendWelcomeEmailMock(...args),
}));

const recordAgreementAcceptanceMock = vi.fn();
vi.mock("@/lib/legal/acceptance", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/legal/acceptance")>("@/lib/legal/acceptance");
  return {
    ...actual,
    prepareAgreementAcceptance: async () => undefined,
    recordAgreementAcceptance: (...args: unknown[]) => recordAgreementAcceptanceMock(...args),
  };
});

let cookieJar: FakeCookieJar;
vi.mock("next/headers", () => ({
  cookies: () => cookieJar,
}));

import { POST } from "@/app/api/auth/register/route";
import { issueSignupFormToken, SIGNUP_FORM_MAX_AGE_MS } from "@/lib/auth/signup-guard";
import { SIGNUP_FORM_MIN_FILL_MS, signupFormProof } from "@/lib/auth/signup-guard-fields";
import type { NextRequest } from "next/server";
import { currentYearMonth } from "@/lib/auth/age-gate";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

/**
 * The form as a person's browser sends it back: carrying the note the page was handed out
 * with, made twenty seconds earlier, what the page's script writes from that note, and the
 * field only a machine fills in left empty. A test may replace any of them, or leave one out
 * with `undefined`.
 */
function buildRequest(form: Record<string, string | undefined>): NextRequest {
  const fd = new FormData();
  const formToken =
    "formToken" in form ? form.formToken : issueSignupFormToken(Date.now() - 20_000);
  const fields: Record<string, string | undefined> = {
    formToken,
    formProof: formToken ? signupFormProof(formToken) : undefined,
    website: "",
    // An adult's month and year of birth, as the form's two fields send them.
    birthMonth: "3",
    birthYear: "1987",
    // The one box, "I Agree with Terms & Conditions".
    terms: "on",
    agreementVersion: AGREEMENT_VERSION,
    agreementSha256: englishAgreement().sha256,
    ...form,
  };
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, v);
  return new Request("http://localhost/api/auth/register", {
    method: "POST",
    body: fd,
    headers: { "x-forwarded-for": "203.0.113.5" },
  }) as unknown as NextRequest;
}

/** The keys the limiter was asked about, in order. */
const limiterKeys = () => rateLimitMock.mock.calls.map((call) => call[0] as string);

beforeEach(() => {
  reportSuspiciousActivityMock.mockReset().mockResolvedValue(undefined);
  rateLimitMock.mockReset();
  findUserByEmailMock.mockReset();
  createUserMock.mockReset();
  issueEmailVerificationTokenMock.mockReset();
  sendEmailVerificationEmailMock.mockReset();
  sendWelcomeEmailMock.mockReset();
  getSessionMock.mockReset();
  cookieJar = createCookieJar();
  rateLimitMock.mockResolvedValue({ ok: true, remaining: 4, resetAt: Date.now() + 60_000 });
  findUserByEmailMock.mockResolvedValue(null);
  createUserMock.mockResolvedValue({
    id: "u1",
    email: "user@example.com",
    firstName: "Pio",
    lastName: "P",
    language: "en",
  });
  issueEmailVerificationTokenMock.mockResolvedValue({
    code: "042917",
    token: "raw-verify-token",
    expiresAt: new Date(Date.now() + 60_000),
  });
  sendEmailVerificationEmailMock.mockResolvedValue({ ok: true, delivery: "sent" });
  sendWelcomeEmailMock.mockResolvedValue({ ok: true, delivery: "sent" });
  getSessionMock.mockResolvedValue({
    userId: undefined,
    save: vi.fn().mockResolvedValue(undefined),
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * A new account lands on /verify-email ("We have sent a verification email to …"), with
 * where the member was going kept in `next` for "Not now" and "Continue".
 */
function expectVerifyPage(res: Response, next = "/profile", sent: string | null = null) {
  const location = new URL(res.headers.get("location") ?? "");
  expect(location.origin).toBe("http://localhost");
  expect(location.pathname).toBe("/verify-email");
  expect(location.searchParams.get("next")).toBe(next);
  expect(location.searchParams.get("sent")).toBe(sent);
}

describe("POST /api/auth/register", () => {
  const validBody = {
    firstName: "Pio",
    lastName: "Pietrelcina",
    email: "user@example.com",
    password: "Stigm4tica!Pad",
    passwordConfirm: "Stigm4tica!Pad",
  };

  it("rejects malformed email by redirecting back to /register", async () => {
    const res = await POST(buildRequest({ ...validBody, email: "not-email" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/register?error=invalid");
  });

  it("rejects a JSON body (wrong Content-Type) with the user-facing 'invalid' error", async () => {
    // formData() throws on application/json; the route should classify it as
    // a bad form body and redirect to ?error=invalid rather than ?error=server
    // so the user sees the same field-level message as any other validation failure.
    const req = new Request("http://localhost/api/auth/register", {
      method: "POST",
      body: JSON.stringify(validBody),
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.5",
      },
    }) as unknown as NextRequest;
    const res = await POST(req);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/register?error=invalid");
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it("rejects weak passwords", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "weak", passwordConfirm: "weak" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/register?error=weak");
  });

  it("rejects passwords missing a number", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "PadreAlbino!ee", passwordConfirm: "PadreAlbino!ee" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=weak");
  });

  it("rejects passwords missing a capital letter", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "padrealb1no!!!", passwordConfirm: "padrealb1no!!!" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=weak");
  });

  it("rejects passwords missing a lowercase letter", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "PADREALB1NO!!!", passwordConfirm: "PADREALB1NO!!!" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=weak");
  });

  it("rejects passwords missing a special character", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "PadreAlb1noXYZ", passwordConfirm: "PadreAlb1noXYZ" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=weak");
  });

  it("rejects passwords shorter than 8 characters (even when meeting every class)", async () => {
    const res = await POST(
      buildRequest({ ...validBody, password: "Aa1!Pra", passwordConfirm: "Aa1!Pra" }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=weak");
  });

  it("rejects mismatched password confirmation", async () => {
    const res = await POST(buildRequest({ ...validBody, passwordConfirm: "Different1!Pad" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=mismatch");
  });

  it('refuses a sign-up named "Test User" without creating an account or sending email', async () => {
    const res = await POST(buildRequest({ ...validBody, firstName: "Test", lastName: "User" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=invalid");
    expect(createUserMock).not.toHaveBeenCalled();
    expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
  });

  it("rejects already-registered email", async () => {
    findUserByEmailMock.mockResolvedValue({ id: "existing", email: "user@example.com" });
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=exists");
  });

  it("redirects to rate-limited when limiter rejects", async () => {
    rateLimitMock.mockResolvedValue({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("error=rate_limited");
  });

  // From September 2026 two bots signed strangers' addresses up here, so each stranger was
  // sent a welcome email. Each fetched /register and posted it 0.2 to 0.9 seconds later.
  describe("a post from a machine", () => {
    async function expectRefused(form: Record<string, string | undefined>, error = "retry") {
      const res = await POST(buildRequest({ ...validBody, ...form }));
      expect(res.status).toBe(303);
      const location = new URL(res.headers.get("location") ?? "");
      expect(location.pathname).toBe("/register");
      expect(location.searchParams.get("error")).toBe(error);
      expect(createUserMock).not.toHaveBeenCalled();
      expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
      expect(issueEmailVerificationTokenMock).not.toHaveBeenCalled();
      return res;
    }

    it("is refused when the field only a machine can reach was filled in", async () => {
      await expectRefused({ website: "https://cheap-pills.example" });
      // Told apart from the form alone: no database work, nothing counted.
      expect(findUserByEmailMock).not.toHaveBeenCalled();
      expect(rateLimitMock).not.toHaveBeenCalled();
    });

    it("is refused when it never fetched the form, so carries no note", async () => {
      await expectRefused({ formToken: undefined });
      expect(findUserByEmailMock).not.toHaveBeenCalled();
    });

    it("is refused when it posts the form within moments of fetching it", async () => {
      for (const ago of [200, 900, SIGNUP_FORM_MIN_FILL_MS - 100]) {
        createUserMock.mockClear();
        await expectRefused({ formToken: issueSignupFormToken(Date.now() - ago) });
      }
      expect(findUserByEmailMock).not.toHaveBeenCalled();
    });

    it("is refused when the note was altered", async () => {
      const token = issueSignupFormToken(Date.now() - 20_000);
      const [version, , nonce, signature] = token.split(".");
      const backdated = [version, (Date.now() - 60_000).toString(36), nonce, signature].join(".");
      await expectRefused({ formToken: backdated });
      await expectRefused({ formToken: "v1.made.up" });
    });

    it("is refused when it never ran the page's script, however long it waits", async () => {
      await expectRefused({ formProof: undefined });
      await expectRefused({ formProof: "0000000000000000" });
      expect(findUserByEmailMock).not.toHaveBeenCalled();
    });

    it("is refused when it posts one copy of the form twice", async () => {
      rateLimitMock.mockImplementation(async (key: string) => ({
        ok: !key.startsWith("signup-form:"),
        remaining: 0,
        resetAt: Date.now() + 60_000,
      }));
      await expectRefused({});
    });

    it("keeps what a person typed, apart from the password, if one is ever caught", async () => {
      await expectRefused({
        formToken: issueSignupFormToken(Date.now() - SIGNUP_FORM_MAX_AGE_MS - 1),
      });
      const { readKeptFields } = await import("@/lib/auth/form-flash");
      expect(await readKeptFields()).toEqual({
        firstName: "Pio",
        lastName: "Pietrelcina",
        email: "user@example.com",
      });
    });
  });

  describe("the day's allowance of new accounts", () => {
    function refuseKey(prefix: string) {
      rateLimitMock.mockImplementation(async (key: string) => ({
        ok: !key.startsWith(prefix),
        remaining: 0,
        resetAt: Date.now() + 60_000,
      }));
    }

    it("stops a connection that has made its day's accounts", async () => {
      refuseKey("register-day:");
      const res = await POST(buildRequest(validBody));
      expect(new URL(res.headers.get("location") ?? "").searchParams.get("error")).toBe(
        "daily_limit",
      );
      expect(createUserMock).not.toHaveBeenCalled();
      expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
      // The site's own count is left alone.
      expect(limiterKeys()).not.toContain("register-site-day");
    });

    it("stops everyone once the site has made its day's accounts", async () => {
      refuseKey("register-site-day");
      const res = await POST(buildRequest(validBody));
      expect(new URL(res.headers.get("location") ?? "").searchParams.get("error")).toBe(
        "daily_limit",
      );
      expect(createUserMock).not.toHaveBeenCalled();
      expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
    });

    it("counts only an attempt that would make an account", async () => {
      await POST(buildRequest({ ...validBody, password: "weak", passwordConfirm: "weak" }));
      findUserByEmailMock.mockResolvedValue({ id: "taken" });
      await POST(buildRequest(validBody));
      expect(limiterKeys()).toEqual(["register:203.0.113.5"]);
    });

    it("spends the form's note and the day's allowance when an account is made", async () => {
      const res = await POST(buildRequest(validBody));
      expectVerifyPage(res);
      expect(createUserMock).toHaveBeenCalledTimes(1);
      const keys = limiterKeys();
      expect(keys[0]).toBe("register:203.0.113.5");
      expect(keys[1]).toMatch(/^signup-form:[A-Za-z0-9_-]{16}$/);
      // The last one refuses nobody: it is the administrator's count of the day's new
      // accounts, this form's and the apps' together (@/lib/auth/new-accounts).
      expect(keys.slice(2)).toEqual([
        "register-day:203.0.113.5",
        "register-site-day",
        "new-accounts-day",
      ]);
    });

    it("warns the administrator at the day's hundredth account, and goes on as always", async () => {
      reportSuspiciousActivityMock.mockRejectedValue(new Error("the email service is down"));
      rateLimitMock.mockImplementation(async (key: string) => ({
        ok: true,
        remaining: key === "new-accounts-day" ? 0 : 4,
        resetAt: Date.now() + 60_000,
      }));
      expectVerifyPage(await POST(buildRequest(validBody)));
      expect(reportSuspiciousActivityMock).toHaveBeenCalledTimes(1);

      // Past the hundredth the count is full; it still refuses nobody and warns no more.
      rateLimitMock.mockImplementation(async (key: string) => ({
        ok: key !== "new-accounts-day",
        remaining: key === "new-accounts-day" ? 0 : 4,
        resetAt: Date.now() + 60_000,
      }));
      expectVerifyPage(await POST(buildRequest(validBody)));
      expect(createUserMock).toHaveBeenCalledTimes(2);
      expect(sendWelcomeEmailMock).toHaveBeenCalledTimes(2);
      expect(reportSuspiciousActivityMock).toHaveBeenCalledTimes(1);
    });

    it("counts no account for the administrator when none was made", async () => {
      createUserMock.mockRejectedValue(new Error("Unique constraint failed on the fields"));
      await POST(buildRequest(validBody));
      expect(limiterKeys()).not.toContain("new-accounts-day");
    });
  });

  // An account-gated control (Favorite on a parish) sends the visitor to
  // /register?next=…; the form posts that back so registering returns them to
  // where they were instead of dropping them on /profile.
  it("honours a same-site `next` field and lands the visitor back where they started", async () => {
    const res = await POST(buildRequest({ ...validBody, next: "/parishes/st-marys" }));
    expect(res.status).toBe(303);
    expectVerifyPage(res, "/parishes/st-marys");
  });

  it("refuses an off-site `next` and falls back to /profile", async () => {
    for (const hostile of ["//evil.com", "https://evil.com", "/\\evil.com", "evil.com"]) {
      const res = await POST(buildRequest({ ...validBody, next: hostile }));
      const location = res.headers.get("location") ?? "";
      // new URL("//evil.com", origin) resolves to a THIRD-PARTY origin, so a
      // bare "starts with /" check is not enough.
      expect(new URL(location).searchParams.get("next")).toBe("/profile");
      expect(location).not.toContain("evil.com");
    }
  });

  it("refuses a `next` the URL parser would turn into another site", async () => {
    for (const hostile of ["/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/.//evil.com"]) {
      const res = await POST(buildRequest({ ...validBody, next: hostile }));
      expectVerifyPage(res);
    }
  });

  describe("a failed attempt", () => {
    const FLASH = "vf_form_flash";

    it("goes back with the page the visitor was on their way to", async () => {
      findUserByEmailMock.mockResolvedValue({ id: "taken" });
      const res = await POST(buildRequest({ ...validBody, next: "/prayers/hail-mary" }));
      const location = new URL(res.headers.get("location") ?? "");
      expect(location.pathname).toBe("/register");
      expect(location.searchParams.get("error")).toBe("exists");
      expect(location.searchParams.get("next")).toBe("/prayers/hail-mary");
    });

    it("never carries a hostile `next` back", async () => {
      const res = await POST(
        buildRequest({
          ...validBody,
          password: "weak",
          passwordConfirm: "weak",
          next: "//evil.com",
        }),
      );
      expect(res.headers.get("location")).not.toContain("evil.com");
      expect(res.headers.get("location")).not.toContain("next=");
    });

    it("keeps the typed names and address out of the URL, in a sealed short-lived cookie", async () => {
      findUserByEmailMock.mockResolvedValue({ id: "taken" });
      const res = await POST(buildRequest(validBody));
      const location = res.headers.get("location") ?? "";
      for (const typed of ["Pio", "Pietrelcina", "user", "example.com"]) {
        expect(location).not.toContain(typed);
      }
      const flash = cookieJar.set.mock.calls.find((call) => call[0] === FLASH);
      expect(flash).toBeDefined();
      const [, sealed, options] = flash as [string, string, Record<string, unknown>];
      expect(sealed).not.toContain("Pietrelcina");
      expect(sealed).not.toContain("example.com");
      expect(options).toMatchObject({ path: "/register", httpOnly: true, sameSite: "lax" });
      expect(options.maxAge).toBeLessThanOrEqual(60);

      const { readKeptFields } = await import("@/lib/auth/form-flash");
      expect(await readKeptFields()).toEqual({
        firstName: "Pio",
        lastName: "Pietrelcina",
        email: "user@example.com",
      });
    });

    it("never keeps a password, whatever the failure", async () => {
      findUserByEmailMock.mockResolvedValue({ id: "taken" });
      await POST(buildRequest(validBody));
      const { readKeptFields } = await import("@/lib/auth/form-flash");
      expect(Object.keys(await readKeptFields()).sort()).toEqual([
        "email",
        "firstName",
        "lastName",
      ]);
    });

    it("clears what was kept once the account is made", async () => {
      await POST(buildRequest(validBody));
      const clear = cookieJar.set.mock.calls.find((call) => call[0] === FLASH);
      expect(clear?.[1]).toBe("");
      expect((clear?.[2] as { maxAge: number }).maxAge).toBe(0);
    });
  });

  it("creates the user, sends a single welcome email carrying the verify token and code, and goes on to the verify page", async () => {
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(303);
    expectVerifyPage(res);

    expect(createUserMock).toHaveBeenCalledTimes(1);
    // Registration now sends ONE email — a welcome message with the
    // verification link as its CTA. The standalone verification email
    // is gone; the resend-from-profile path is the only place
    // sendEmailVerificationEmail still fires.
    expect(sendWelcomeEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailVerificationEmailMock).not.toHaveBeenCalled();
    const welcomeCall = sendWelcomeEmailMock.mock.calls[0][0] as {
      user: { id: string };
      token: string;
      code: string;
    };
    expect(welcomeCall.user.id).toBe("u1");
    expect(welcomeCall.token).toBe("raw-verify-token");
    expect(welcomeCall.code).toBe("042917");
  });

  it("saves the requested language to the user record", async () => {
    cookieJar.set("vf_locale", "es", {});
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(303);
    const arg = createUserMock.mock.calls[0][0] as { language: string };
    expect(arg.language).toBe("es");
  });

  it("creates the user even when welcome email delivery fails (non-blocking), and says so", async () => {
    sendWelcomeEmailMock.mockResolvedValue({ ok: false, reason: "delivery_failed" });
    const res = await POST(buildRequest(validBody));
    expect(res.status).toBe(303);
    // The page then says the email could not be sent and offers Resend.
    expectVerifyPage(res, "/profile", "0");
    expect(createUserMock).toHaveBeenCalled();
  });

  it("says the email could not be sent when its link could not even be written", async () => {
    issueEmailVerificationTokenMock.mockRejectedValue(new Error("db down"));
    const res = await POST(buildRequest(validBody));
    expectVerifyPage(res, "/profile", "0");
    expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
  });

  it("does not report a skipped send (a server with no email key) as a failure", async () => {
    sendWelcomeEmailMock.mockResolvedValue({
      ok: true,
      delivery: "skipped",
      reason: "not_configured",
    });
    const res = await POST(buildRequest(validBody));
    expectVerifyPage(res);
  });
});

describe("POST /api/auth/register: the Via Fidei Agreement", () => {
  const valid = {
    firstName: "Emma",
    lastName: "Dawson",
    email: "emma@example.com",
    password: "Str0ng!Password",
    passwordConfirm: "Str0ng!Password",
  };
  beforeEach(() => {
    rateLimitMock.mockResolvedValue({ ok: true, remaining: 9, resetAt: new Date() });
    findUserByEmailMock.mockResolvedValue(null);
    createUserMock.mockImplementation(async (_input, opts) => {
      const user = { id: "u_new", email: "emma@example.com", firstName: "Emma", language: "en" };
      await opts?.onCreated?.({} as never, user);
      return user;
    });
    issueEmailVerificationTokenMock.mockResolvedValue({ token: "t", expiresAt: new Date() });
    sendWelcomeEmailMock.mockResolvedValue({ ok: true, delivery: "sent" });
    getSessionMock.mockResolvedValue({ save: async () => undefined });
    recordAgreementAcceptanceMock
      .mockReset()
      .mockResolvedValue({ id: "a1", acceptedAt: new Date() });
  });

  it.each([
    ["not sent", { terms: undefined }],
    ["empty", { terms: "" }],
    ["anything but the box's own value", { terms: "yes" }],
    ["an older page's first box alone", { terms: undefined, agreement: "on" }],
    ["an older page's second box alone", { terms: undefined, faithConsent: "on" }],
  ])("sends the visitor back to the box when it is %s", async (_what, fields) => {
    const res = await POST(buildRequest({ ...valid, ...fields }));
    expect(res.headers.get("location")).toMatch(/\/register\?error=agreement$/);
    expect(createUserMock).not.toHaveBeenCalled();
    expect(recordAgreementAcceptanceMock).not.toHaveBeenCalled();
  });

  it("refuses a form made for another version of the Agreement", async () => {
    const res = await POST(buildRequest({ ...valid, agreementSha256: "0".repeat(64) }));
    expect(res.headers.get("location")).toContain("/register?error=agreement_outdated");
    expect(createUserMock).not.toHaveBeenCalled();
  });

  // A page opened before the one box was published, sent after it.
  it("still takes an older page's two boxes, as both consents", async () => {
    const res = await POST(
      buildRequest({ ...valid, terms: undefined, agreement: "on", faithConsent: "on" }),
    );
    expectVerifyPage(res);
    expect(recordAgreementAcceptanceMock.mock.calls[0]![0]).toMatchObject({
      consents: { agreement: true, faith: true },
    });
  });

  it("tells an older page of an earlier text that the text changed", async () => {
    const res = await POST(
      buildRequest({
        ...valid,
        terms: undefined,
        agreement: "on",
        faithConsent: "on",
        agreementVersion: "2026-12-04",
        agreementSha256: "0".repeat(64),
      }),
    );
    expect(res.headers.get("location")).toContain("/register?error=agreement_outdated");
    expect(createUserMock).not.toHaveBeenCalled();
  });

  // Section 2 of the Agreement: the one box gives the Agreement and the consent to keep
  // what a member saves, so the record holds both.
  it("records the acceptance inside the account's own transaction", async () => {
    const res = await POST(buildRequest(valid));
    expectVerifyPage(res);
    expect(recordAgreementAcceptanceMock).toHaveBeenCalledTimes(1);
    const [input, tx] = recordAgreementAcceptanceMock.mock.calls[0]!;
    expect(input).toMatchObject({
      userId: "u_new",
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      consents: { agreement: true, faith: true },
      method: "web-signup",
      platform: "web",
      ip: "203.0.113.5",
    });
    expect(tx).toBeDefined();
  });
});

// The month and year of birth (owner, 2026-12-04; Agreement section 4): under 13 makes no
// account, 13 to 17 need the parent's or guardian's box, and the answer is never stored,
// kept for the form, or logged.
describe("POST /api/auth/register: the month and year of birth", () => {
  const valid = {
    firstName: "Emma",
    lastName: "Dawson",
    email: "emma@example.com",
    password: "Str0ng!Password",
    passwordConfirm: "Str0ng!Password",
  };
  const NOW = currentYearMonth();
  /** The form's two fields for someone exactly `years` old today, whatever the month. */
  const bornYearsAgo = (years: number) =>
    NOW.month > 1
      ? { birthMonth: "1", birthYear: String(NOW.year - years) }
      : { birthMonth: "12", birthYear: String(NOW.year - years - 1) };
  const errorOf = (res: Response) =>
    new URL(res.headers.get("location") ?? "").searchParams.get("error");
  let logged: string[] = [];

  beforeEach(() => {
    logged = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logged.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      });
    }
    createUserMock.mockImplementation(async (_input, opts) => {
      const user = { id: "u_new", email: "emma@example.com", firstName: "Emma", language: "en" };
      await opts?.onCreated?.({} as never, user);
      return user;
    });
    recordAgreementAcceptanceMock
      .mockReset()
      .mockResolvedValue({ id: "a1", acceptedAt: new Date() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["no month", { birthMonth: undefined }],
    ["no year", { birthYear: undefined }],
    ["an empty month", { birthMonth: "" }],
    ["a month of 13", { birthMonth: "13" }],
    ["a month by name", { birthMonth: "March" }],
    ["a two-digit year", { birthYear: "87" }],
    ["a year with letters", { birthYear: "19a7" }],
    ["a year still to come", { birthYear: String(NOW.year + 1) }],
  ])("sends the reader back for %s, before anything is counted", async (_name, answer) => {
    const res = await POST(buildRequest({ ...valid, ...answer }));
    expect(res.status).toBe(303);
    expect(errorOf(res)).toBe("birth_date_required");
    expect(createUserMock).not.toHaveBeenCalled();
    expect(limiterKeys()).toEqual([]);
  });

  it("turns away anyone under 13, and keeps nothing they typed, not even for the form", async () => {
    findUserByEmailMock.mockResolvedValue({ id: "taken" });
    // A minute-old cookie from an earlier failure is cleared too.
    await POST(buildRequest({ ...valid }));
    vi.mocked(cookieJar.set).mockClear();

    const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(12), parentConsent: "on" }));
    expect(errorOf(res)).toBe("birth_date_required");
    expect(createUserMock).not.toHaveBeenCalled();
    expect(sendWelcomeEmailMock).not.toHaveBeenCalled();
    const flash = cookieJar.set.mock.calls.filter((call) => call[0] === "vf_form_flash");
    expect(flash).toHaveLength(1);
    expect(flash[0]![1]).toBe("");
    expect((flash[0]![2] as { maxAge: number }).maxAge).toBe(0);
    const { readKeptFields } = await import("@/lib/auth/form-flash");
    expect(await readKeptFields()).toEqual({});
  });

  it("counts a birthday in the current month as not yet reached", async () => {
    const res = await POST(
      buildRequest({
        ...valid,
        birthMonth: String(NOW.month),
        birthYear: String(NOW.year - 13),
        parentConsent: "on",
      }),
    );
    expect(errorOf(res)).toBe("birth_date_required");
  });

  it("asks 13 to 17 for the parent's or guardian's box, keeping the names for the form", async () => {
    for (const years of [13, 17]) {
      const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(years) }));
      expect(errorOf(res)).toBe("birth_date_required");
      for (const parentConsent of ["", "off", "true"]) {
        const again = await POST(buildRequest({ ...valid, ...bornYearsAgo(years), parentConsent }));
        expect(errorOf(again)).toBe("birth_date_required");
      }
    }
    expect(createUserMock).not.toHaveBeenCalled();
    const { readKeptFields } = await import("@/lib/auth/form-flash");
    expect(await readKeptFields()).toEqual({
      firstName: "Emma",
      lastName: "Dawson",
      email: "emma@example.com",
    });
  });

  // The page refuses each in its own words before anything is sent; a post that went around
  // it is sent back with one code, so the address, which the hosting provider's request log
  // keeps, never shows which way an age was refused.
  it("sends every refusal back to the same address, which says nothing of the age", async () => {
    const addresses = new Set<string>();
    for (const answer of [
      { birthYear: "87" },
      bornYearsAgo(10),
      bornYearsAgo(15),
      { ...bornYearsAgo(15), parentConsent: "off" },
    ]) {
      const res = await POST(buildRequest({ ...valid, ...answer }));
      addresses.add(res.headers.get("location") ?? "");
    }
    expect([...addresses]).toEqual(["http://localhost/register?error=birth_date_required"]);
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it("makes the account for 13 to 17 with the box ticked", async () => {
    const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(15), parentConsent: "on" }));
    expectVerifyPage(res);
    expect(createUserMock).toHaveBeenCalledTimes(1);
  });

  it("asks an adult for nothing more", async () => {
    const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(18) }));
    expectVerifyPage(res);
    expect(createUserMock).toHaveBeenCalledTimes(1);
  });

  it("reads full-width digits as the plain ones", async () => {
    const res = await POST(buildRequest({ ...valid, birthMonth: "３", birthYear: "１９８７" }));
    expectVerifyPage(res);
  });

  it("answers the age before the Terms & Conditions box", async () => {
    const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(10), terms: undefined }));
    expect(errorOf(res)).toBe("birth_date_required");
  });

  it("still turns a machine's post back first, whatever age it gives", async () => {
    const res = await POST(buildRequest({ ...valid, ...bornYearsAgo(10), website: "x" }));
    expect(errorOf(res)).toBe("retry");
  });

  it("stores nothing about the age, with the account or the Agreement record", async () => {
    const res = await POST(buildRequest({ ...valid, birthMonth: "3", birthYear: "1987" }));
    expectVerifyPage(res);
    expect(Object.keys(createUserMock.mock.calls[0]![0]).sort()).toEqual([
      "email",
      "firstName",
      "language",
      "lastName",
      "password",
      "passwordConfirm",
    ]);
    const written = JSON.stringify([
      createUserMock.mock.calls,
      recordAgreementAcceptanceMock.mock.calls,
      sendWelcomeEmailMock.mock.calls,
      cookieJar.set.mock.calls,
    ]);
    expect(written).not.toMatch(/birth|parentConsent|1987/);
  });

  it("logs nothing about the age, refused or accepted", async () => {
    await POST(buildRequest({ ...valid, ...bornYearsAgo(12) }));
    await POST(buildRequest({ ...valid, ...bornYearsAgo(15) }));
    await POST(buildRequest({ ...valid, birthYear: "87" }));
    await POST(buildRequest({ ...valid, ...bornYearsAgo(15), parentConsent: "on" }));
    await POST(buildRequest({ ...valid, birthMonth: "3", birthYear: "1987" }));
    const all = logged.join("\n");
    expect(all).not.toMatch(/birth|parent|age_too_young|1987/i);
    expect(all).not.toContain(String(NOW.year - 12));
    expect(all).not.toContain(String(NOW.year - 15));
  });
});
