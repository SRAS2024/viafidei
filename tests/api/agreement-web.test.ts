/**
 * The Via Fidei Agreement on the website: a member who has not accepted the current
 * version meets the acceptance screen once at sign-in, and the screen's form records it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authenticateMock = vi.fn();
const sessionSaveMock = vi.fn().mockResolvedValue(undefined);

const requireUserMock = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireUser: (...args: unknown[]) => requireUserMock(...args),
  authenticate: (...args: unknown[]) => authenticateMock(...args),
  loginSchema: {
    safeParse: (v: { email: string; password: string }) =>
      typeof v.email === "string" && v.email.includes("@") && v.password
        ? { success: true, data: v }
        : { success: false },
  },
  getSession: vi.fn().mockResolvedValue({ save: sessionSaveMock }),
}));
// The per-account wrong-password gate has its own tests (tests/auth/login-guard.test.ts).
vi.mock("@/lib/auth/login-guard", () => ({
  signInGate: vi.fn().mockResolvedValue({ open: true }),
  recordSignInFailure: vi.fn().mockResolvedValue(undefined),
  recordSignInSuccess: vi.fn().mockResolvedValue(undefined),
  releaseSignInSlot: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ ok: true, remaining: 10, resetAt: Date.now() + 60_000 }),
  RATE_POLICIES: {
    login: { max: 50, windowMs: 900_000 },
    loginAccount: { max: 50, windowMs: 900_000 },
  },
  privateKeyPart: (value: string) => value,
}));
vi.mock("@/lib/auth/web-session", () => ({
  createWebSession: vi.fn().mockResolvedValue("vfw_test"),
}));
vi.mock("@/lib/security/security-events", () => ({
  reportSecurityBreach: vi.fn().mockResolvedValue(undefined),
  reportSuspiciousActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/data/profile", () => ({
  getProfileForUser: vi.fn().mockResolvedValue(null),
}));
const agreementStatusFor = vi.fn();
const recordAgreementAcceptance = vi.fn();
vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return {
    ...actual,
    agreementStatusFor: (...a: unknown[]) => agreementStatusFor(...a),
    prepareAgreementAcceptance: async () => undefined,
    recordAgreementAcceptance: (...a: unknown[]) => recordAgreementAcceptance(...a),
  };
});
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "es" }));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), delete: vi.fn() }),
}));

import type { NextRequest } from "next/server";

async function login(next: string): Promise<string> {
  const { POST } = await import("@/app/api/auth/login/route");
  const base = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "x-forwarded-for": "203.0.113.50",
    },
    body: new URLSearchParams({ email: "user@example.com", password: "correct", next }).toString(),
  });
  const req = Object.assign(base, {
    cookies: { get: () => undefined },
  }) as unknown as NextRequest;
  const res = await POST(req);
  return res.headers.get("location") ?? "";
}

beforeEach(() => {
  authenticateMock.mockReset().mockResolvedValue({
    id: "u1",
    email: "user@example.com",
    firstName: "Test",
    lastName: "User",
    language: "en",
  });
});

import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

function accept(fields: Record<string, string>, headers: Record<string, string> = {}) {
  return import("@/app/api/account/agreement/route").then(({ POST }) =>
    POST(
      new Request("http://localhost/api/account/agreement", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-forwarded-for": "203.0.113.50",
          ...headers,
        },
        body: new URLSearchParams(fields).toString(),
      }) as unknown as NextRequest,
    ),
  );
}

const SHOWN = {
  agreementVersion: AGREEMENT_VERSION,
  agreementSha256: englishAgreement().sha256,
  next: "/prayers/hail-mary",
};
/** What the acceptance page posts: its one box, "I Agree with Terms & Conditions". */
const CURRENT = { ...SHOWN, terms: "on" };
/** A member's standing whose newest record names `version`, made on `platform`. */
const agreedTo = (version: string, platform: string) => ({
  version: AGREEMENT_VERSION,
  required: false,
  accepted: { version, platform, at: "2026-12-12T08:00:00.000Z" },
});
/** What a page opened before the one box posts: its two. */
const TWO_BOXES = { ...SHOWN, agreement: "on", faithConsent: "on" };

/** Records for real, as far as the checks that need no database. */
async function checkForReal() {
  const { recordAgreementAcceptance: real } =
    await vi.importActual<typeof import("@/lib/legal/acceptance")>("@/lib/legal/acceptance");
  recordAgreementAcceptance.mockImplementation((input) => real(input, {} as never));
}

beforeEach(() => {
  // A member the acceptance page is shown to.
  agreementStatusFor.mockReset().mockResolvedValue({ required: true });
  recordAgreementAcceptance.mockReset().mockResolvedValue({ id: "a1", acceptedAt: new Date() });
  requireUserMock.mockReset().mockResolvedValue({ id: "u1" });
});

describe("sign-in meets the Agreement once", () => {
  it("sends a member without an acceptance to the screen, then on to where they were going", async () => {
    agreementStatusFor.mockResolvedValue({ required: true });
    const location = await login("/prayers/hail-mary");
    expect(location).toContain("/agreement/accept?next=%2Fprayers%2Fhail-mary");
    expect(agreementStatusFor).toHaveBeenCalledWith("u1", "web");
  });

  it("goes straight on for a member who has accepted", async () => {
    agreementStatusFor.mockResolvedValue({ required: false });
    expect(await login("/prayers/hail-mary")).toMatch(/\/prayers\/hail-mary$/);
  });

  it("never blocks sign-in when the records cannot be read", async () => {
    agreementStatusFor.mockRejectedValue(new Error("db down"));
    expect(await login("/profile")).toMatch(/\/profile$/);
  });
});

describe("POST /api/account/agreement", () => {
  // Section 2 of the Agreement: the one box gives the Agreement and the consent to keep
  // what a member saves, so the record holds both, as it always has.
  it("records the one box as both consents, in the page's language, and goes on", async () => {
    const res = await accept(CURRENT);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/prayers\/hail-mary$/);
    expect(recordAgreementAcceptance.mock.calls[0]![0]).toMatchObject({
      userId: "u1",
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      locale: "es",
      consents: { agreement: true, faith: true },
      method: "web-signin",
      platform: "web",
      ip: "203.0.113.50",
    });
  });

  it("answers the screen's script in JSON", async () => {
    const res = await accept(CURRENT, { accept: "application/json" });
    expect(await res.json()).toEqual({ ok: true, next: "/prayers/hail-mary" });
  });

  it.each([
    ["not sent", SHOWN],
    ["empty", { ...SHOWN, terms: "" }],
    ["anything but the box's own value", { ...SHOWN, terms: "true" }],
    ["an older page's first box alone", { ...TWO_BOXES, faithConsent: "" }],
    ["an older page's second box alone", { ...TWO_BOXES, agreement: "" }],
  ])("sends the member back to the box when it is %s", async (_what, fields) => {
    await checkForReal();
    const res = await accept(fields);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("/agreement/accept?error=missing");
    const json = await accept(fields, { accept: "application/json" });
    expect(json.status).toBe(422);
  });

  it("takes an older page's two boxes as both consents too", async () => {
    const res = await accept(TWO_BOXES);
    expect(res.headers.get("location")).toMatch(/\/prayers\/hail-mary$/);
    expect(recordAgreementAcceptance.mock.calls[0]![0]).toMatchObject({
      consents: { agreement: true, faith: true },
    });
  });

  it("says the text changed, not that a box was empty, to a page of an earlier version", async () => {
    await checkForReal();
    for (const fields of [CURRENT, TWO_BOXES]) {
      const old = { ...fields, agreementVersion: "2026-12-04", agreementSha256: "0".repeat(64) };
      const res = await accept(old);
      expect(res.headers.get("location")).toContain("/agreement/accept?error=outdated");
      // Where the member was going is kept for after they agree.
      expect(res.headers.get("location")).toContain("next=%2Fprayers%2Fhail-mary");
    }
  });

  it("records nothing more when its answer was lost and Continue is pressed again", async () => {
    const first = await accept(CURRENT, { accept: "application/json" });
    expect(first.status).toBe(200);
    agreementStatusFor.mockResolvedValue(agreedTo(AGREEMENT_VERSION, "web"));
    const again = await accept(CURRENT, { accept: "application/json" });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true, next: "/prayers/hail-mary" });
    expect(recordAgreementAcceptance).toHaveBeenCalledTimes(1);
    // An empty box or an old text is still refused, whatever is on record.
    expect((await accept(SHOWN, { accept: "application/json" })).status).toBe(422);
  });

  it("records it where what is on record is another version's, or was made in an app", async () => {
    agreementStatusFor.mockResolvedValueOnce(agreedTo("2026-12-04", "web"));
    expect((await accept(CURRENT, { accept: "application/json" })).status).toBe(200);
    expect(recordAgreementAcceptance).toHaveBeenCalledTimes(1);
    agreementStatusFor.mockResolvedValueOnce(agreedTo(AGREEMENT_VERSION, "ios"));
    expect((await accept(CURRENT, { accept: "application/json" })).status).toBe(200);
    expect(recordAgreementAcceptance).toHaveBeenCalledTimes(2);
  });

  it("records it when the member's standing cannot be read", async () => {
    agreementStatusFor.mockRejectedValue(new Error("db hiccup"));
    expect((await accept(CURRENT, { accept: "application/json" })).status).toBe(200);
    expect(recordAgreementAcceptance).toHaveBeenCalledTimes(1);
  });

  it("refuses a stale version to the page's script", async () => {
    await checkForReal();
    const stale = await accept(
      { ...CURRENT, agreementSha256: "0".repeat(64) },
      {
        accept: "application/json",
      },
    );
    expect(stale.status).toBe(409);
  });

  it("sends a signed-out visitor to log in first, and never leaves the site", async () => {
    requireUserMock.mockResolvedValue(null);
    const res = await accept({ ...CURRENT, next: "//evil.example" });
    expect(res.headers.get("location")).toContain("/login?next=");
    expect(res.headers.get("location")).not.toContain("evil.example");
    expect(recordAgreementAcceptance).not.toHaveBeenCalled();
  });
});
