/**
 * The limits on the apps' sign-up (docs/api-v1.md §1.6 and §7.2, design D11 of 1.4): wide
 * enough for a whole parish on one Wi-Fi; what each kind of mistake costs the others on the
 * same connection; the day's automatic emails, past which the account is made without one;
 * and the administrator's count. Every count here is the limiter's own, behind a fake of the
 * database's table; tests/integration/app-signups.test.ts runs the same on a real Postgres.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable, rateLimitTableDown } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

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

vi.mock("@/lib/auth/login-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/login-guard")>();
  return { ...actual, recordSignInSuccess: async () => undefined };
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

const report = vi.fn();
vi.mock("@/lib/security/security-events", () => ({
  reportSuspiciousActivity: (...a: unknown[]) => report(...a),
}));

import { NextRequest } from "next/server";

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { POST as tokenPost } from "@/app/api/v1/auth/registration-token/route";
import { issueAppRegistrationToken, verificationMailbox } from "@/lib/auth/app-registration";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

const IP = "203.0.113.7";
const TRY = `app-register:${IP}`;
const DAY = `app-register-day:${IP}`;
const SITE_DAY = "app-register-site-day";
const EMAILS = `app-welcome-day:${IP}`;
const SITE_EMAILS = "app-welcome-site-day";
const ALL_ACCOUNTS = "new-accounts-day";

let person = 0;
/** One more person's sign-up, with a note of its own, right in every answer. */
function body(extra: Record<string, unknown> = {}) {
  person += 1;
  return {
    email: `person-${person}@example.com`,
    password: "Str0ng!Password-1",
    firstName: "Emma",
    lastName: "Dawson",
    registrationToken: issueAppRegistrationToken(Date.now() - 10_000).token,
    device: { platform: "ios", name: "Emma's iPhone", appVersion: "1.4.0 (9)" },
    agreement: {
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      consents: { agreement: true, faith: true },
    },
    birthMonth: 3,
    birthYear: 1987,
    ...extra,
  };
}

function request(path: string, payload: unknown, forwardedFor: string) {
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": forwardedFor },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}
const post = (payload: unknown, forwardedFor = IP) =>
  registerPost(request("/api/v1/auth/register", payload, forwardedFor));
const askForNote = (forwardedFor = IP) =>
  tokenPost(request("/api/v1/auth/registration-token", undefined, forwardedFor));

/** Every line the server wrote to its logs, parsed. */
let logged: Array<Record<string, unknown>> = [];
const line = (msg: string) => logged.find((entry) => entry.msg === msg);

beforeEach(() => {
  resetPrismaMock();
  vi.clearAllMocks();
  logged = [];
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      try {
        logged.push(JSON.parse(String(args[0])) as Record<string, unknown>);
      } catch {
        logged.push({ msg: args.map(String).join(" ") });
      }
    });
  }
  findUserByEmail.mockResolvedValue(null);
  createUser.mockImplementation(async (input: { email: string }, opts) => {
    const user = {
      id: `u_${input.email}`,
      email: input.email,
      emailVerifiedAt: null,
      firstName: "Emma",
      lastName: "Dawson",
      language: "en",
      createdAt: new Date("2026-12-13T12:00:00Z"),
    };
    await opts?.onCreated?.({} as never, user);
    return user;
  });
  recordAgreementAcceptance.mockResolvedValue({ id: "a1", acceptedAt: new Date() });
  issueEmailVerificationToken.mockResolvedValue({
    token: "raw",
    code: "042917",
    expiresAt: new Date(),
  });
  sendWelcomeEmail.mockResolvedValue({ ok: true, delivery: "sent" });
  createAppSession.mockResolvedValue({
    tokens: { accessToken: "vfa_x", refreshToken: "vfr_x" },
    session: { id: "s1", platform: "ios", userId: "u1" },
  });
  report.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("many people on one connection", () => {
  // Before the hour gave a successful try back, the 61st person in a parish hall was told to
  // come back in an hour: refused because other people had signed up.
  it("makes a hundred accounts in one hour on one Wi-Fi, the first sixty with their email", async () => {
    const table = rateLimitTable(prismaMock);
    for (let n = 1; n <= 100; n += 1) {
      const res = await post(body());
      expect(res.status, `person ${n}`).toBe(201);
      expect((await res.json()).verificationEmailSent, `person ${n}`).toBe(n <= 60);
    }
    expect(createUser).toHaveBeenCalledTimes(100);
    expect(table.count(DAY)).toBe(100);
    // Nobody's success has used up a try of the next one's.
    expect(table.count(TRY)).toBe(0);
    expect(table.taken.filter((key) => key === TRY)).toHaveLength(100);
  });

  it("asks for a wait after sixty tries that made no account, however many did", async () => {
    const table = rateLimitTable(prismaMock, {}, { [TRY]: 1_200_000 });
    findUserByEmail.mockResolvedValue({ id: "u_old" });
    for (let n = 1; n <= 60; n += 1) {
      expect((await post(body())).status, `try ${n}`).toBe(409);
      if (n % 20 !== 0) continue;
      findUserByEmail.mockResolvedValueOnce(null);
      if (n < 60) expect((await post(body())).status).toBe(201);
    }
    // The address book's next name is not looked up, and the log says which limit it was.
    findUserByEmail.mockClear();
    const next = await post(body());
    expect(next.status).toBe(429);
    expect((await next.json()).error).toMatchObject({ code: "rate_limited", retryAfter: 1200 });
    expect(next.headers.get("retry-after")).toBe("1200");
    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(line("auth.app_register.refused")).toMatchObject({
      level: "warn",
      reason: "ip_hourly_tries",
    });
    expect(table.count(TRY)).toBe(60);
    // Somebody on another connection is not held by it.
    findUserByEmail.mockReset().mockResolvedValue(null);
    expect((await post(body(), "198.51.100.20")).status).toBe(201);
  });

  it("holds a burst sent all at once to the same sixty", async () => {
    const table = rateLimitTable(prismaMock);
    findUserByEmail.mockResolvedValue({ id: "u_old" });
    const burst = await Promise.all(Array.from({ length: 100 }, () => post(body())));
    expect(burst.filter((res) => res.status === 409)).toHaveLength(60);
    expect(burst.filter((res) => res.status === 429)).toHaveLength(40);
    expect(findUserByEmail).toHaveBeenCalledTimes(60);
    expect(table.count(TRY)).toBe(60);
  });

  it("makes three hundred in a day, then says when the day is over", async () => {
    const day = RATE_POLICIES.appRegisterDaily.max;
    expect(day).toBe(300);
    const table = rateLimitTable(prismaMock, { [DAY]: day - 1 }, { [DAY]: 18_000_000 });
    expect((await post(body())).status).toBe(201);
    const refused = await post(body());
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toMatchObject({
      code: "rate_limited",
      reason: "daily_limit",
      retryAfter: 18_000,
    });
    expect(refused.headers.get("retry-after")).toBe("18000");
    expect(line("auth.app_register.refused")).toMatchObject({
      level: "warn",
      reason: "ip_daily_cap",
    });
    // The refused one took nothing of the apps' day, and left its connection's full, no more.
    expect(table.count(SITE_DAY)).toBe(1);
    expect(table.count(DAY)).toBe(day);
    expect(findUserByEmail).toHaveBeenCalledTimes(2);
  });

  // The sign-up page asks for a note each time it opens, and the apps before 1.4 say "You're
  // offline" to a person whose note was refused. At a hundred and twenty an hour, eighty people
  // who each opened the page twice had used them up.
  it("gives out three notes for each of the day's accounts, and says in the log when they end", async () => {
    const table = rateLimitTable(prismaMock);
    const notes = 3 * RATE_POLICIES.appRegisterDaily.max;
    for (let n = 1; n <= notes; n += 1) {
      expect((await askForNote()).status, `note ${n}`).toBe(201);
    }
    expect(line("auth.app_register.refused")).toBeUndefined();
    expect((await askForNote()).status).toBe(429);
    expect(table.count(`app-register-token:${IP}`)).toBe(notes + 1);
    expect(line("auth.app_register.refused")).toMatchObject({
      level: "warn",
      reason: "ip_hourly_notes",
    });
  });
});

describe("the apps' whole day", () => {
  it("has room for twenty thousand accounts; past it the connection keeps its own places", async () => {
    const all = RATE_POLICIES.appRegisterSiteDaily.max;
    expect(all).toBe(20_000);
    const table = rateLimitTable(prismaMock, { [SITE_DAY]: all - 1 }, { [SITE_DAY]: 7_200_000 });
    expect((await post(body())).status).toBe(201);
    const refused = await post(body());
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toMatchObject({
      reason: "daily_limit",
      retryAfter: 7200,
    });
    expect(line("auth.app_register.refused")).toMatchObject({
      level: "error",
      reason: "site_daily_cap",
    });
    expect(table.count(DAY)).toBe(1);
  });

  it("makes one account of two that cross at the last place", async () => {
    const all = RATE_POLICIES.appRegisterSiteDaily.max;
    const table = rateLimitTable(prismaMock, { [SITE_DAY]: all - 1 });
    const crossing = await Promise.all([post(body()), post(body(), "198.51.100.21")]);
    expect(crossing.map((res) => res.status).sort()).toEqual([201, 429]);
    expect(createUser).toHaveBeenCalledTimes(1);
    expect(table.count(SITE_DAY)).toBe(all);
  });
});

describe("a person's mistakes", () => {
  const stale = { version: "2020-01-01", sha256: "0".repeat(64) };
  it.each([
    ["no body worth reading", () => ({ email: "nobody" })],
    ["an age under 13", () => body({ birthMonth: 1, birthYear: new Date().getFullYear() - 5 })],
    ["no birth date", () => body({ birthMonth: undefined, birthYear: undefined })],
    ["an old Agreement", () => body({ agreement: { ...body().agreement, ...stale } })],
    ["a note sent too soon", () => body({ registrationToken: issueAppRegistrationToken().token })],
    ["a note that is not ours", () => body({ registrationToken: "r1.abc.def.ghi" })],
    ["a placeholder for a name", () => body({ firstName: "Test", lastName: "User" })],
    ["a weak password", () => body({ password: "password" })],
  ])("take nothing from anybody: %s", async (_name, payload) => {
    const table = rateLimitTable(prismaMock);
    const res = await post(payload());
    expect([400, 403, 409, 422]).toContain(res.status);
    expect(table.taken).toEqual([]);
    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("leave the same note good for the corrected answer", async () => {
    rateLimitTable(prismaMock);
    const first = body({ password: "password" });
    expect((await (await post(first)).json()).error.reason).toBe("weak_password");
    expect((await post({ ...first, password: "Str0ng!Password-1" })).status).toBe(201);
  });

  it("cost one of the hour's tries when the address has an account, never the day", async () => {
    const table = rateLimitTable(prismaMock);
    findUserByEmail.mockResolvedValue({ id: "u_old" });
    const res = await post(body());
    expect(res.status).toBe(409);
    expect((await res.json()).error.reason).toBe("email_taken");
    expect(table.count(TRY)).toBe(1);
    expect(table.taken).toHaveLength(2);
    expect([DAY, SITE_DAY, EMAILS, SITE_EMAILS, ALL_ACCOUNTS].map(table.count)).toEqual([
      0, 0, 0, 0, 0,
    ]);
  });

  it.each([
    [
      "the address was taken a moment ago",
      "Unique constraint failed on the fields: (`email`)",
      409,
    ],
    ["the database failed", "Can't reach database server", 500],
  ])("give the day back when no account comes of it: %s", async (_name, message, status) => {
    const table = rateLimitTable(prismaMock, { [DAY]: 4, [SITE_DAY]: 40, [ALL_ACCOUNTS]: 44 });
    createUser.mockRejectedValue(new Error(message));
    expect((await post(body())).status).toBe(status);
    expect(table.count(DAY)).toBe(4);
    expect(table.count(SITE_DAY)).toBe(40);
    expect(table.count(ALL_ACCOUNTS)).toBe(44);
    expect(table.taken).not.toContain(SITE_EMAILS);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });
});

describe("the emails a new account sends by itself", () => {
  async function expectMadeWithoutEmail(res: Response) {
    expect(res.status).toBe(201);
    const answer = await res.json();
    // Made and signed in as always; only the email is missing, and the answer says so.
    expect(answer.user.email).toMatch(/^person-\d+@example\.com$/);
    expect(answer.user.emailVerified).toBe(false);
    expect(answer.tokens).toEqual({ accessToken: "vfa_x", refreshToken: "vfr_x" });
    expect(answer.verificationEmailSent).toBe(false);
    expect(answer).not.toHaveProperty("error");
    // No link or code for an email that is not sent.
    expect(issueEmailVerificationToken).not.toHaveBeenCalled();
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
    return answer as { user: { id: string } };
  }

  it("stop at a connection's day: the account is made, and the log says why", async () => {
    const sixty = RATE_POLICIES.appWelcomeDaily.max;
    const table = rateLimitTable(prismaMock, { [EMAILS]: sixty, [SITE_EMAILS]: 60 });
    const { user } = await expectMadeWithoutEmail(await post(body()));
    expect(line("auth.welcome.withheld")).toMatchObject({
      level: "warn",
      userId: user.id,
      reason: "ip_daily_emails",
    });
    expect(table.count(SITE_EMAILS)).toBe(60);
    expect(table.count(DAY)).toBe(1);
    expect(table.count(ALL_ACCOUNTS)).toBe(1);
  });

  it("stop at the apps' three hundredth: the 301st account is made without one", async () => {
    const all = RATE_POLICIES.appWelcomeSiteDaily.max;
    expect(all).toBe(300);
    const table = rateLimitTable(prismaMock, { [SITE_EMAILS]: all - 1 });
    const last = await post(body(), "198.51.100.30");
    expect((await last.json()).verificationEmailSent).toBe(true);
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    issueEmailVerificationToken.mockClear();
    sendWelcomeEmail.mockClear();

    const { user } = await expectMadeWithoutEmail(await post(body()));
    expect(line("auth.welcome.withheld")).toMatchObject({
      level: "error",
      userId: user.id,
      reason: "site_daily_emails",
    });
    // The connection's own place is free again for tomorrow's service day.
    expect(table.count(EMAILS)).toBe(0);
    expect(table.count(SITE_EMAILS)).toBe(all);
  });

  it("stop at one mailbox's day, however many accounts name it and from wherever", async () => {
    const mailbox = verificationMailbox("maria@example.com").key;
    const thirty = RATE_POLICIES.emailVerificationMailboxDaily.max;
    const table = rateLimitTable(prismaMock, { [mailbox]: thirty - 1 });
    const last = await post(body({ email: "maria+1@example.com" }), "198.51.100.50");
    expect((await last.json()).verificationEmailSent).toBe(true);
    const next = await post(body({ email: "Maria+2@example.com" }), "198.51.100.51");
    expect(next.status).toBe(201);
    expect((await next.json()).verificationEmailSent).toBe(false);
    expect(line("auth.welcome.withheld")).toMatchObject({
      level: "warn",
      reason: "mailbox_daily_emails",
    });
    expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    // It took nothing from the connection or from the apps' day, and nobody else is held.
    expect(table.count("app-welcome-day:198.51.100.51")).toBe(0);
    expect(table.count(SITE_EMAILS)).toBe(1);
    expect((await (await post(body(), "198.51.100.51")).json()).verificationEmailSent).toBe(true);
  });

  it("leave their place to the next person when one does not go out", async () => {
    const table = rateLimitTable(prismaMock);
    sendWelcomeEmail.mockResolvedValueOnce({ ok: false, reason: "delivery_failed" });
    expect((await (await post(body())).json()).verificationEmailSent).toBe(false);
    issueEmailVerificationToken.mockRejectedValueOnce(new Error("no table"));
    expect((await (await post(body())).json()).verificationEmailSent).toBe(false);
    expect(table.count(EMAILS)).toBe(0);
    expect(table.count(SITE_EMAILS)).toBe(0);
    expect((await (await post(body())).json()).verificationEmailSent).toBe(true);
    expect(table.count(SITE_EMAILS)).toBe(1);
  });
});

describe("whose connection it is", () => {
  it("is the address the edge saw, not one the sender wrote; the Agreement record is unchanged", async () => {
    const table = rateLimitTable(prismaMock);
    expect((await post(body(), `192.0.2.1, ${IP}`)).status).toBe(201);
    await askForNote(`192.0.2.1, ${IP}`);
    expect(table.taken.filter((key) => key.endsWith(`:${IP}`))).toEqual([
      TRY,
      DAY,
      EMAILS,
      `app-register-token:${IP}`,
    ]);
    expect(table.taken.join(" ")).not.toContain("192.0.2.1");
    expect(recordAgreementAcceptance.mock.calls[0]![0]).toMatchObject({ ip: "192.0.2.1" });
  });

  it("is one home or phone for a whole IPv6 /64", async () => {
    const table = rateLimitTable(prismaMock);
    await post(body(), "2001:db8:1:2:aaaa:bbbb:cccc:dddd");
    await post(body(), "2001:db8:1:2:1111:2222:3333:4444");
    await askForNote("2001:db8:1:2::9");
    expect(table.taken.filter((key) => key === "app-register:2001:db8:1:2::/64")).toHaveLength(2);
    expect(table.count("app-register-day:2001:db8:1:2::/64")).toBe(2);
    expect(table.count("app-welcome-day:2001:db8:1:2::/64")).toBe(2);
    expect(table.count("app-register-token:2001:db8:1:2::/64")).toBe(1);
  });
});

describe("the administrator's count", () => {
  it("takes every account made and warns at the hundredth; a warning that fails costs nobody", async () => {
    const table = rateLimitTable(prismaMock, { [ALL_ACCOUNTS]: 98 });
    expect((await post(body())).status).toBe(201);
    expect(report).not.toHaveBeenCalled();
    report.mockRejectedValue(new Error("the email service is down"));
    expect((await post(body())).status).toBe(201);
    expect(report).toHaveBeenCalledTimes(1);
    expect((await post(body())).status).toBe(201);
    expect(report).toHaveBeenCalledTimes(1);
    expect(table.count(ALL_ACCOUNTS)).toBe(101);
  });
});

describe("while the database cannot be reached", () => {
  it("makes no account and takes nobody's day; the next try works once it is back", async () => {
    rateLimitTableDown(prismaMock);
    findUserByEmail.mockRejectedValue(new Error("Can't reach database server"));
    const down = await post(body(), "198.51.100.40");
    expect(down.status).toBe(500);
    expect((await down.json()).error.code).toBe("server_error");
    expect(createUser).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();

    findUserByEmail.mockResolvedValue(null);
    const table = rateLimitTable(prismaMock);
    expect((await post(body(), "198.51.100.40")).status).toBe(201);
    expect(table.count("app-register-day:198.51.100.40")).toBe(1);
  });

  it("still holds a connection to its limits, counted in memory", async () => {
    rateLimitTableDown(prismaMock);
    const ip = "198.51.100.41";
    for (let n = 1; n <= RATE_POLICIES.appRegisterDaily.max; n += 1) {
      expect((await post(body(), ip)).status, `person ${n}`).toBe(201);
    }
    const refused = await post(body(), ip);
    expect(refused.status).toBe(429);
    expect((await refused.json()).error.reason).toBe("daily_limit");
    // And to its tries: the refused one above was the first that made no account.
    findUserByEmail.mockResolvedValue({ id: "u_old" });
    for (let n = 2; n <= RATE_POLICIES.appRegister.max; n += 1) {
      expect((await post(body(), ip)).status, `try ${n}`).toBe(409);
    }
    expect((await post(body(), ip)).status).toBe(429);
  });
});
