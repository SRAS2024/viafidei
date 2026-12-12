// Integration: the limits on the apps' sign-up (docs/api-v1.md §1.6, §7.2, §7.6; design D11
// of 1.4) against a real Postgres, through the routes the apps and the website call: a parish
// on one Wi-Fi, two sign-ups crossing at the last place of a day, the 301st automatic email
// (the account is made without one, and Resend brings it), what a person's mistakes cost the
// others, the administrator's one warning at a day's hundredth new account, and the website's
// form keeping its own limits beside all of it.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). No email leaves: the three senders
// are stood in for below and keep what they were given.

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar } from "../helpers/cookies-mock";

/**
 * Pin the Postgres SESSION timezone to UTC for this file, before the Prisma client is made,
 * as deployed Postgres runs (see email-verification.test.ts: on a local Postgres in the Mac's
 * zone the limiter's background prune now and then deletes live rows).
 */
const stage = vi.hoisted(() => {
  const raw = process.env.TEST_DATABASE_URL;
  if (raw) {
    const url = new URL(raw);
    if (!url.searchParams.has("options")) url.searchParams.set("options", "-c timezone=UTC");
    process.env.DATABASE_URL = url.toString();
  }
  return {
    /** Skip Argon2 where hundreds of accounts are made only to be counted. */
    quickHash: false,
    welcomes: [] as Array<{ user: { id: string }; token: string; code: string }>,
    resends: [] as Array<{ user: { id: string }; token: string; code: string }>,
    alerts: [] as Array<{ kind: string; summary: string; recommendedAction?: string }>,
  };
});

vi.mock("@/lib/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/password")>();
  return {
    ...actual,
    hashPassword: (plain: string) =>
      stage.quickHash ? Promise.resolve("not-a-hash") : actual.hashPassword(plain),
  };
});

vi.mock("@/lib/email", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email")>();
  const sent = { ok: true, delivery: "sent" } as const;
  return {
    ...actual,
    sendWelcomeEmail: async (email: (typeof stage.welcomes)[number]) => {
      stage.welcomes.push(email);
      return sent;
    },
    sendEmailVerificationEmail: async (email: (typeof stage.resends)[number]) => {
      stage.resends.push(email);
      return sent;
    },
    sendSuspiciousActivityAlert: async (alert: (typeof stage.alerts)[number]) => {
      stage.alerts.push(alert);
      return sent;
    },
  };
});

// The website's form keeps its session in cookies; each call starts with none.
vi.mock("next/headers", () => ({ cookies: async () => createCookieJar() }));

import { prisma } from "@/lib/db/client";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { issueSignupFormToken } from "@/lib/auth/signup-guard";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { rateLimit, RATE_POLICIES, type RatePolicyName } from "@/lib/security/rate-limit";
import { _resetSecurityEventDedupForTests } from "@/lib/security/security-events";

import { POST as webRegisterPost } from "@/app/api/auth/register/route";
import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { POST as tokenPost } from "@/app/api/v1/auth/registration-token/route";
import { POST as resendPost } from "@/app/api/v1/auth/resend-verification/route";
import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { POST as verifyLinkPost } from "@/app/api/v1/auth/verify-email-link/route";
import { GET as meGet } from "@/app/api/v1/me/route";

const PREFIX = `int-signups-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;

/** Every count these routes keep; the file starts each case with none of them. */
const COUNTS = [
  "app-register",
  "app-welcome",
  "verify-email-issue",
  "verify-link",
  "email-code",
  "register",
  "signup-form",
  "new-accounts-day",
  "security-alerts:new-accounts",
];

let made = 0;
const nextEmail = () => `${PREFIX}-${(made += 1)}@integration.test`;

/** A connection of its own (TEST-NET-3 and the benchmarking range), never used twice here. */
let connections = 0;
function connection(): string {
  connections += 1;
  return `198.18.${Math.floor(connections / 250)}.${(connections % 250) + 1}`;
}

function call(path: string, init: { body?: unknown; ip: string; token?: string }): NextRequest {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: path === "/api/v1/me" ? "GET" : "POST",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

/** One person presses Create account in the app. */
function signUp(ip: string, extra: Record<string, unknown> = {}): Promise<Response> {
  return registerPost(
    call("/api/v1/auth/register", {
      ip,
      body: {
        email: nextEmail(),
        password: PASSWORD,
        firstName: "Emma",
        lastName: "Dawson",
        registrationToken: issueAppRegistrationToken(Date.now() - 5_000).token,
        device: { name: "Emma's iPhone", platform: "ios", appVersion: "1.4.0 (9)" },
        agreement: {
          version: AGREEMENT_VERSION,
          sha256: englishAgreement().sha256,
          consents: { agreement: true, faith: true },
        },
        birthMonth: 3,
        birthYear: 1987,
        ...extra,
      },
    }),
  );
}

/** One person presses Create account on the website's form: where they are sent next. */
async function signUpOnTheWebsite(ip: string): Promise<URL> {
  const formToken = issueSignupFormToken(Date.now() - 20_000);
  const form = new FormData();
  for (const [name, value] of Object.entries({
    firstName: "Emma",
    lastName: "Dawson",
    email: nextEmail(),
    password: PASSWORD,
    passwordConfirm: PASSWORD,
    formToken,
    formProof: signupFormProof(formToken),
    website: "",
    birthMonth: "3",
    birthYear: "1987",
    agreement: "on",
    faithConsent: "on",
    agreementVersion: AGREEMENT_VERSION,
    agreementSha256: englishAgreement().sha256,
  })) {
    form.append(name, value);
  }
  const res = await webRegisterPost(
    new NextRequest("https://etviafidei.com/api/auth/register", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: form,
    }),
  );
  expect(res.status).toBe(303);
  return new URL(res.headers.get("location")!);
}

const resend = (ip: string, token: string) =>
  resendPost(call("/api/v1/auth/resend-verification", { ip, token }));

/** Work through many presses, some of them together, as a busy server meets them. */
async function inWaves<T>(count: number, together: number, press: (n: number) => Promise<T>) {
  const answers: T[] = [];
  for (let from = 0; from < count; from += together) {
    const size = Math.min(together, count - from);
    answers.push(...(await Promise.all(Array.from({ length: size }, (_, i) => press(from + i)))));
  }
  return answers;
}

async function count(key: string): Promise<number> {
  const row = await prisma.rateLimitBucket.findUnique({ where: { bucketKey: key } });
  return row?.count ?? 0;
}

/** Brings a count to `value`, as if that many had been there today. */
async function fill(key: string, policy: RatePolicyName, value: number): Promise<void> {
  await rateLimit(key, RATE_POLICIES[policy]);
  await prisma.rateLimitBucket.update({ where: { bucketKey: key }, data: { count: value } });
}

const people = (where: object = {}) =>
  prisma.user.count({ where: { email: { startsWith: PREFIX }, ...where } });

async function emptyCounts(): Promise<void> {
  await prisma.rateLimitBucket.deleteMany({
    where: { OR: COUNTS.map((prefix) => ({ bucketKey: { startsWith: prefix } })) },
  });
}

async function cleanup(): Promise<void> {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.securityEvent.deleteMany({ where: { eventType: "many_new_accounts_in_a_day" } });
  await emptyCounts();
}

/** Every warning and error the server logged in the case, parsed. */
let logged: Array<Record<string, unknown>> = [];
const lines = (msg: string) => logged.filter((entry) => entry.msg === msg);

beforeEach(async () => {
  await cleanup();
  stage.quickHash = false;
  stage.welcomes.length = 0;
  stage.resends.length = 0;
  stage.alerts.length = 0;
  _resetSecurityEventDedupForTests();
  logged = [];
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    const text = String(args[0]);
    logged.push(text.startsWith("{") ? JSON.parse(text) : { msg: args.map(String).join(" ") });
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  await cleanup();
});

describe("the apps' sign-up on one connection (real DB)", () => {
  it("makes sixty accounts for sixty people who press together on a parish's Wi-Fi", async () => {
    const hall = connection();
    const answers = await Promise.all(Array.from({ length: 60 }, () => signUp(hall)));
    expect(answers.map((res) => res.status)).toEqual(Array(60).fill(201));
    const bodies = await Promise.all(answers.map((res) => res.json()));
    expect(bodies.every((body) => body.verificationEmailSent === true)).toBe(true);
    expect(new Set(bodies.map((body) => body.tokens.accessToken)).size).toBe(60);
    expect(await people()).toBe(60);
    expect(stage.welcomes).toHaveLength(60);
    expect(await count(`app-register-day:${hall}`)).toBe(60);

    // The sixty-first in the same hour is asked to wait; the next door is not.
    const next = await signUp(hall);
    expect(next.status).toBe(429);
    const wait = Number(next.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(3000);
    expect(wait).toBeLessThanOrEqual(3600);
    expect((await signUp(connection())).status).toBe(201);
  });

  it("gives the last place of the connection's day to one of two that cross", async () => {
    const home = connection();
    await fill(`app-register-day:${home}`, "appRegisterDaily", 99);
    const answers = await Promise.all([signUp(home), signUp(home)]);
    expect(answers.map((res) => res.status).sort()).toEqual([201, 429]);
    const refused = answers.find((res) => res.status === 429)!;
    expect((await refused.json()).error.reason).toBe("daily_limit");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(23 * 3600);
    expect(await people()).toBe(1);
    expect(await count(`app-register-day:${home}`)).toBe(100);
    expect(await count("app-register-site-day")).toBe(1);
    // Pressing on and on changes nothing for anybody.
    await inWaves(10, 5, () => signUp(home));
    expect(await count(`app-register-day:${home}`)).toBe(100);
    expect(await count("app-register-site-day")).toBe(1);
  });

  it("gives the last place of the apps' day to one of two that cross", async () => {
    await fill("app-register-site-day", "appRegisterSiteDaily", 2999);
    const [a, b] = [connection(), connection()];
    const answers = await Promise.all([signUp(a), signUp(b)]);
    expect(answers.map((res) => res.status).sort()).toEqual([201, 429]);
    expect(await people()).toBe(1);
    expect(await count("app-register-site-day")).toBe(3000);
    // The refused one's connection has its place back.
    expect((await count(`app-register-day:${a}`)) + (await count(`app-register-day:${b}`))).toBe(1);
  });

  it("costs the others nothing when one person makes mistakes", async () => {
    const home = connection();
    const address = nextEmail();
    expect((await signUp(home, { email: address })).status).toBe(201);
    const mistakes = [
      { birthMonth: 1, birthYear: new Date().getFullYear() - 5 },
      { password: "password" },
      { firstName: "Test", lastName: "User" },
      { agreement: { version: "2020-01-01", sha256: "0".repeat(64), consents: {} } },
      { registrationToken: issueAppRegistrationToken().token },
      { email: address },
      { email: address },
    ];
    const statuses: number[] = [];
    for (const mistake of mistakes) statuses.push((await signUp(home, mistake)).status);
    expect(statuses).toEqual([400, 422, 422, 400, 403, 409, 409]);
    // Only the two that asked about an address took one of the hour's tries; the day holds
    // the one account that was made.
    expect(await count(`app-register:${home}`)).toBe(3);
    expect(await count(`app-register-day:${home}`)).toBe(1);
    expect(await count("app-register-site-day")).toBe(1);
    expect(await count("new-accounts-day")).toBe(1);
  });

  it("gives the day back to the loser when two take the same address at once", async () => {
    const home = connection();
    const address = nextEmail();
    const answers = await Promise.all(
      Array.from({ length: 4 }, () => signUp(home, { email: address })),
    );
    expect(answers.map((res) => res.status).sort()).toEqual([201, 409, 409, 409]);
    expect(await people()).toBe(1);
    expect(await count(`app-register-day:${home}`)).toBe(1);
    expect(await count("app-register-site-day")).toBe(1);
    expect(await count("new-accounts-day")).toBe(1);
    expect(stage.welcomes).toHaveLength(1);
  });

  it("is one connection for a whole IPv6 /64", async () => {
    await signUp("2001:db8:77:1:aaaa:bbbb:cccc:dddd");
    await signUp("2001:db8:77:1:1111:2222:3333:4444");
    await tokenPost(call("/api/v1/auth/registration-token", { ip: "2001:db8:77:1::9" }));
    expect(await count("app-register-day:2001:db8:77:1::/64")).toBe(2);
    expect(await count("app-register-token:2001:db8:77:1::/64")).toBe(1);
  });
});

describe("the emails new accounts send by themselves (real DB)", () => {
  it("stop after three hundred; the 301st account is made, and Resend brings its email", async () => {
    stage.quickHash = true;
    // 301 people on 76 connections, twenty pressing at a time.
    const homes = Array.from({ length: 76 }, connection);
    const answers = await inWaves(301, 20, (n) => signUp(homes[n % homes.length]!));
    expect(answers.map((res) => res.status)).toEqual(Array(301).fill(201));
    const bodies = (await Promise.all(answers.map((res) => res.json()))) as Array<{
      user: { id: string; email: string; emailVerified: boolean };
      tokens: { accessToken: string };
      verificationEmailSent: boolean;
    }>;
    const without = bodies.filter((body) => !body.verificationEmailSent);
    expect(without).toHaveLength(1);
    expect(stage.welcomes).toHaveLength(300);
    expect(await count("app-welcome-site-day")).toBe(300);
    expect(await people()).toBe(301);

    // That one member is made and signed in like the others, and has no link and no code.
    const member = without[0]!;
    expect(stage.welcomes.map((email) => email.user.id)).not.toContain(member.user.id);
    expect(await prisma.emailVerificationToken.count({ where: { userId: member.user.id } })).toBe(
      0,
    );
    expect(await prisma.agreementAcceptance.count({ where: { userId: member.user.id } })).toBe(1);
    const token = member.tokens.accessToken;
    const me = await meGet(call("/api/v1/me", { ip: homes[0]!, token }));
    expect(me.status).toBe(200);
    expect((await me.json()).user).toMatchObject({ id: member.user.id, emailVerified: false });
    expect(lines("auth.welcome.withheld")).toEqual([
      expect.objectContaining({
        level: "error",
        userId: member.user.id,
        reason: "site_daily_emails",
      }),
    ]);

    // One press of Resend, the same minute: the email goes out and its code verifies.
    const asked = await resend(homes[0]!, token);
    expect(asked.status).toBe(202);
    expect(await asked.json()).toEqual({ sent: true, email: member.user.email });
    expect(stage.resends).toHaveLength(1);
    const verified = await verifyPost(
      call("/api/v1/auth/verify-email", {
        ip: homes[0]!,
        token,
        body: { code: stage.resends[0]!.code },
      }),
    );
    expect(verified.status).toBe(200);
    expect((await verified.json()).user.emailVerified).toBe(true);

    // On the way past a hundred accounts the administrator was told, once.
    expect(await count("new-accounts-day")).toBe(301);
    expect(lines("auth.new_accounts.many")).toHaveLength(1);
    await vi.waitFor(() => expect(stage.alerts).toHaveLength(1));
  }, 120_000);

  it("stop after sixty on one connection: two that cross at the last both get an account", async () => {
    const hall = connection();
    await fill(`app-welcome-day:${hall}`, "appWelcomeDaily", 59);
    await fill("app-welcome-site-day", "appWelcomeSiteDaily", 59);
    const answers = await Promise.all([signUp(hall), signUp(hall)]);
    expect(answers.map((res) => res.status)).toEqual([201, 201]);
    const bodies = await Promise.all(answers.map((res) => res.json()));
    expect(bodies.map((body) => body.verificationEmailSent).sort()).toEqual([false, true]);
    expect(stage.welcomes).toHaveLength(1);
    expect(await count(`app-welcome-day:${hall}`)).toBe(60);
    expect(await count("app-welcome-site-day")).toBe(60);
    expect(lines("auth.welcome.withheld")).toEqual([
      expect.objectContaining({ level: "warn", reason: "ip_daily_emails" }),
    ]);
    // Somebody on another connection still has theirs.
    expect((await (await signUp(connection())).json()).verificationEmailSent).toBe(true);
  });
});

describe("verifying from the Wi-Fi where everybody signed up (real DB)", () => {
  async function sixtyMembers(hall: string) {
    stage.quickHash = true;
    const answers = await inWaves(60, 20, () => signUp(hall));
    expect(answers.map((res) => res.status)).toEqual(Array(60).fill(201));
    const bodies = await Promise.all(answers.map((res) => res.json()));
    const access = new Map<string, string>(
      bodies.map((body) => [body.user.id, body.tokens.accessToken]),
    );
    return stage.welcomes.map((email) => ({ ...email, access: access.get(email.user.id)! }));
  }
  const verified = () => people({ emailVerifiedAt: { not: null } });

  it("lets each of the sixty open the link in their email within the same hour", async () => {
    const hall = connection();
    const members = await sixtyMembers(hall);
    const answers = await inWaves(60, 10, (n) =>
      verifyLinkPost(
        call("/api/v1/auth/verify-email-link", { ip: hall, body: { token: members[n]!.token } }),
      ),
    );
    expect(answers.map((res) => res.status)).toEqual(Array(60).fill(200));
    expect(await verified()).toBe(60);
  });

  it("lets each of the sixty enter the code from their email within the same quarter-hour", async () => {
    const hall = connection();
    const members = await sixtyMembers(hall);
    const answers = await inWaves(60, 10, (n) =>
      verifyPost(
        call("/api/v1/auth/verify-email", {
          ip: hall,
          token: members[n]!.access,
          body: { code: members[n]!.code },
        }),
      ),
    );
    expect(answers.map((res) => res.status)).toEqual(Array(60).fill(200));
    expect(await verified()).toBe(60);
  });
});

describe("Resend for the whole service (real DB)", () => {
  async function member(): Promise<{ token: string; id: string; ip: string }> {
    const ip = connection();
    const body = await (await signUp(ip)).json();
    return { token: body.tokens.accessToken, id: body.user.id, ip };
  }

  it("sends one of two that cross at the day's last, and the other the next day", async () => {
    const pair = [await member(), await member()];
    await fill("verify-email-issue-site-day", "emailVerificationSiteDaily", 499);
    const answers = await Promise.all(pair.map(({ ip, token }) => resend(ip, token)));
    expect(answers.map((res) => res.status).sort()).toEqual([202, 429]);
    expect(stage.resends).toHaveLength(1);
    expect(await count("verify-email-issue-site-day")).toBe(500);
    const waiting = pair[answers.findIndex((res) => res.status === 429)]!;
    const refused = answers.find((res) => res.status === 429)!;
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(23 * 3600);
    expect(lines("auth.email_verification.rate_limited")).toEqual([
      expect.objectContaining({ level: "error", scope: "service", userId: waiting.id }),
    ]);

    // However often that member presses, nothing of theirs or of anybody's is used up …
    await inWaves(12, 4, () => resend(waiting.ip, waiting.token));
    expect(await count("verify-email-issue-site-day")).toBe(500);
    expect(await count(`verify-email-issue:${waiting.id}`)).toBe(0);
    expect(await count(`verify-email-issue-day:${waiting.id}`)).toBe(0);
    expect(await count(`verify-email-issue-net:${waiting.ip}`)).toBe(0);

    // … so the first press of the next day brings the email.
    await prisma.rateLimitBucket.update({
      where: { bucketKey: "verify-email-issue-site-day" },
      data: { resetAt: new Date(Date.now() - 1_000) },
    });
    expect((await resend(waiting.ip, waiting.token)).status).toBe(202);
    expect(stage.resends.at(-1)!.user.id).toBe(waiting.id);
  });

  it("holds one member to five an hour without taking a sixth from the service", async () => {
    const { ip, token } = await member();
    const statuses: number[] = [];
    for (let press = 0; press < 8; press += 1) statuses.push((await resend(ip, token)).status);
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429, 429, 429]);
    expect(await count("verify-email-issue-site-day")).toBe(5);
    expect(await count(`verify-email-issue-net:${ip}`)).toBe(5);
  });
});

describe("the administrator's warning (real DB)", () => {
  it("is one email when the website's and the apps' accounts reach a hundred together", async () => {
    stage.quickHash = true;
    // Forty on the website's form (five each on eight connections), fifty-eight in the apps.
    const forms = Array.from({ length: 8 }, connection);
    const landings = await inWaves(40, 8, (n) => signUpOnTheWebsite(forms[n % forms.length]!));
    expect(landings.map((url) => url.pathname)).toEqual(Array(40).fill("/verify-email"));
    const hall = connection();
    await inWaves(58, 20, () => signUp(hall));
    expect(await people()).toBe(98);
    expect(await count("new-accounts-day")).toBe(98);
    expect(stage.alerts).toHaveLength(0);

    // Four more at once cross the hundredth.
    const last = [connection(), connection()];
    await Promise.all([signUp(hall), signUpOnTheWebsite(last[0]!), signUp(last[1]!), signUp(hall)]);
    expect(await people()).toBe(102);
    expect(lines("auth.new_accounts.many")).toHaveLength(1);
    await vi.waitFor(() => expect(stage.alerts).toHaveLength(1));
    const [alert] = stage.alerts;
    expect(alert!.kind).toBe("many_new_accounts_in_a_day");
    expect(alert!.summary).toContain("100 new accounts were made within 24 hours");
    expect(`${alert!.summary} ${alert!.recommendedAction}`).not.toContain(PREFIX);

    // Ten more the same day: counted, no second warning, nobody refused.
    await inWaves(10, 5, () => signUp(connection()));
    expect(await people()).toBe(112);
    expect(lines("auth.new_accounts.many")).toHaveLength(1);
    expect(stage.alerts).toHaveLength(1);
    expect(
      await prisma.securityEvent.count({ where: { eventType: "many_new_accounts_in_a_day" } }),
    ).toBe(1);
  }, 120_000);
});

describe("the website's form beside the apps (real DB)", () => {
  it("keeps its five an hour and its own day, whatever the apps have made there", async () => {
    const home = connection();
    for (let n = 0; n < 8; n += 1) expect((await signUp(home)).status).toBe(201);
    const landings: string[] = [];
    for (let n = 0; n < 6; n += 1) {
      const url = await signUpOnTheWebsite(home);
      landings.push(url.searchParams.get("error") ?? url.pathname);
    }
    expect(landings).toEqual([...Array(5).fill("/verify-email"), "rate_limited"]);
    expect(await count(`register-day:${home}`)).toBe(5);
    expect(await count("register-site-day")).toBe(5);
    expect(await count(`app-register-day:${home}`)).toBe(8);
    expect(await count("app-register-site-day")).toBe(8);
    // The website's welcome emails are none of the apps' three hundred.
    expect(await count("app-welcome-site-day")).toBe(8);
    expect(stage.welcomes).toHaveLength(13);
  });

  it("still says so once the form's own day is used up, while the apps go on", async () => {
    await fill("register-site-day", "registerSiteDaily", 50);
    const url = await signUpOnTheWebsite(connection());
    expect(url.searchParams.get("error")).toBe("daily_limit");
    expect((await signUp(connection())).status).toBe(201);
  });
});
