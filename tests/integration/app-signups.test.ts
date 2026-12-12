// Integration: the limits on the apps' sign-up (docs/api-v1.md §1.6, §7.2, §7.6; design D11
// of 1.4) against a real Postgres, through the routes the apps and the website call: a parish
// on one Wi-Fi, two sign-ups crossing at the last place of a day, the 301st automatic email
// (the account is made without one, and Resend brings it), what a person's mistakes cost the
// others, how many emails a script can send one stranger or many (welcomes, Resends and
// password resets), the administrator's one warning at a day's hundredth new account, and the
// website's form keeping its own limits beside all of it.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). No email leaves: the senders are
// stood in for below and keep what they were given.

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
    resets: [] as Array<{ user: { id: string; email: string } }>,
    alerts: [] as Array<{ kind: string; summary: string; recommendedAction?: string }>,
    /** The administrator's emails the email service refuses, next ones first. */
    alertsRefused: 0,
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
    sendPasswordResetEmail: async (email: (typeof stage.resets)[number]) => {
      stage.resets.push(email);
      return sent;
    },
    sendSuspiciousActivityAlert: async (alert: (typeof stage.alerts)[number]) => {
      if (stage.alertsRefused > 0) {
        stage.alertsRefused -= 1;
        return { ok: false, reason: "delivery_failed" };
      }
      stage.alerts.push(alert);
      return sent;
    },
  };
});

// The website's form keeps its session in cookies; each call starts with none.
vi.mock("next/headers", () => ({ cookies: async () => createCookieJar() }));

import { prisma } from "@/lib/db/client";
import { issueAppRegistrationToken, verificationMailbox } from "@/lib/auth/app-registration";
import { warnIfNotYetTold } from "@/lib/auth/new-accounts";
import { issueSignupFormToken } from "@/lib/auth/signup-guard";
import { signupFormProof } from "@/lib/auth/signup-guard-fields";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { rateLimit, RATE_POLICIES, type RatePolicyName } from "@/lib/security/rate-limit";
import { _resetSecurityEventDedupForTests } from "@/lib/security/security-events";

import { POST as webRegisterPost } from "@/app/api/auth/register/route";
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route";
import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { POST as tokenPost } from "@/app/api/v1/auth/registration-token/route";
import { POST as resendPost } from "@/app/api/v1/auth/resend-verification/route";
import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { POST as verifyLinkPost } from "@/app/api/v1/auth/verify-email-link/route";
import { DELETE as meDelete, GET as meGet } from "@/app/api/v1/me/route";

const PREFIX = `int-signups-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;

/** Every count these routes keep; the file starts each case with none of them. */
const COUNTS = [
  "app-register",
  "app-welcome",
  "verify-email",
  "verify-link",
  "email-code",
  "forgot",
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

function call(
  path: string,
  init: { body?: unknown; ip: string; token?: string; method?: string },
): NextRequest {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: init.method ?? (path === "/api/v1/me" ? "GET" : "POST"),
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
const enterCode = (ip: string, token: string, code: string) =>
  verifyPost(call("/api/v1/auth/verify-email", { ip, token, body: { code } }));
const wrongOf = (code: string) => (code === "111111" ? "222222" : "111111");
const verified = () => people({ emailVerifiedAt: { not: null } });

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

/** Members whose account a case deletes: what that queues for the support desk outlives them. */
const deleted: string[] = [];

const people = (where: object = {}) =>
  prisma.user.count({ where: { email: { startsWith: PREFIX }, ...where } });

async function emptyCounts(): Promise<void> {
  await prisma.rateLimitBucket.deleteMany({
    where: { OR: COUNTS.map((prefix) => ({ bucketKey: { startsWith: prefix } })) },
  });
}

async function cleanup(): Promise<void> {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  // Left there, they would fill the batch that support-accounts.test.ts sends.
  await prisma.supportOutbox.deleteMany({ where: { userId: { in: deleted.splice(0) } } });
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
  stage.resets.length = 0;
  stage.alerts.length = 0;
  stage.alertsRefused = 0;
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
  it("makes a hundred accounts in one hour on a parish's Wi-Fi, sixty of them pressed together", async () => {
    const hall = connection();
    const answers = await Promise.all(Array.from({ length: 60 }, () => signUp(hall)));
    expect(answers.map((res) => res.status)).toEqual(Array(60).fill(201));
    const bodies = await Promise.all(answers.map((res) => res.json()));
    expect(bodies.every((body) => body.verificationEmailSent === true)).toBe(true);
    expect(new Set(bodies.map((body) => body.tokens.accessToken)).size).toBe(60);
    expect(await people()).toBe(60);
    expect(stage.welcomes).toHaveLength(60);
    expect(await count(`app-register-day:${hall}`)).toBe(60);

    // Nobody after them is refused because they signed up: forty more within the same hour,
    // who ask for their email with Resend.
    stage.quickHash = true;
    const later = await inWaves(40, 8, () => signUp(hall));
    expect(later.map((res) => res.status)).toEqual(Array(40).fill(201));
    const laterBodies = await Promise.all(later.map((res) => res.json()));
    expect(laterBodies.every((body) => body.verificationEmailSent === false)).toBe(true);
    expect(await count(`app-register:${hall}`)).toBe(0);

    // Not the hundred and first either, nor anybody until the day's three hundred are made.
    // The next door is not held by it.
    expect((await signUp(hall)).status).toBe(201);
    expect(await count(`app-register-day:${hall}`)).toBe(101);
    await fill(`app-register-day:${hall}`, "appRegisterDaily", 300);
    const next = await signUp(hall);
    expect(next.status).toBe(429);
    expect((await next.json()).error.reason).toBe("daily_limit");
    expect(Number(next.headers.get("retry-after"))).toBeGreaterThan(23 * 3600);
    expect((await signUp(connection())).status).toBe(201);
  }, 60_000);

  // The apps already in the stores ask for a note when the sign-up page opens and for another
  // after every refusal, and say "You're offline" when they get none. Before the hour gave a
  // successful try back, sixty of these eighty-one got in.
  it("takes eighty-one people in one hall from Create account to a verified address, the last with two mistakes", async () => {
    stage.quickHash = true;
    const hall = connection();
    const taken = nextEmail();
    expect((await signUp(connection(), { email: taken })).status).toBe(201);
    const answers: Record<string, number[]> = { notes: [], signUps: [], resends: [], codes: [] };
    const keep = async (kind: string, answer: Promise<Response>) => {
      const res = await answer;
      answers[kind]!.push(res.status);
      return res;
    };
    const askForNote = () =>
      keep("notes", tokenPost(call("/api/v1/auth/registration-token", { ip: hall })));

    async function onePerson(mistakes: Array<Record<string, unknown>> = []) {
      await askForNote();
      for (const mistake of mistakes) {
        await keep("signUps", signUp(hall, mistake));
        await askForNote();
      }
      const body = await (await keep("signUps", signUp(hall))).json();
      const token = body.tokens.accessToken as string;
      if (!body.verificationEmailSent) await keep("resends", resend(hall, token));
      const email = [...stage.welcomes, ...stage.resends].find((e) => e.user.id === body.user.id)!;
      // Everybody mistypes the code once.
      await keep("codes", enterCode(hall, token, wrongOf(email.code)));
      await keep("codes", enterCode(hall, token, email.code));
    }
    await inWaves(80, 8, () => onePerson());
    await onePerson([{ firstName: "Test", lastName: "User" }, { email: taken }]);

    expect(answers.notes).toEqual(Array(83).fill(201));
    expect(answers.signUps.slice(-3)).toEqual([422, 409, 201]);
    expect(answers.signUps.filter((status) => status === 201)).toHaveLength(81);
    expect(answers.resends).toEqual(Array(21).fill(202));
    expect(answers.codes.filter((status) => status === 400)).toHaveLength(81);
    expect(answers.codes.filter((status) => status === 200)).toHaveLength(81);
    expect(await verified()).toBe(81);
    expect(lines("auth.app_register.refused")).toEqual([]);
  }, 120_000);

  it("holds a script that reads an address book to sixty names an hour", async () => {
    stage.quickHash = true;
    const home = connection();
    const taken = nextEmail();
    expect((await signUp(home, { email: taken })).status).toBe(201);
    const answers = await inWaves(90, 30, () => signUp(home, { email: taken }));
    expect(answers.filter((res) => res.status === 409)).toHaveLength(60);
    const refused = answers.filter((res) => res.status === 429);
    expect(refused).toHaveLength(30);
    const wait = Number(refused[0]!.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(3500);
    expect(wait).toBeLessThanOrEqual(3600);
    expect(lines("auth.app_register.refused")[0]).toMatchObject({
      level: "warn",
      reason: "ip_hourly_tries",
    });
    // The hour's end is the end: what was refused is not counted on top of it.
    expect(await count(`app-register:${home}`)).toBe(60);
  });

  it("gives the last place of the connection's day to one of two that cross", async () => {
    const home = connection();
    await fill(`app-register-day:${home}`, "appRegisterDaily", 299);
    const answers = await Promise.all([signUp(home), signUp(home)]);
    expect(answers.map((res) => res.status).sort()).toEqual([201, 429]);
    const refused = answers.find((res) => res.status === 429)!;
    expect((await refused.json()).error.reason).toBe("daily_limit");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(23 * 3600);
    expect(await people()).toBe(1);
    expect(await count(`app-register-day:${home}`)).toBe(300);
    expect(await count("app-register-site-day")).toBe(1);
    // Pressing on and on changes nothing for anybody.
    await inWaves(10, 5, () => signUp(home));
    expect(await count(`app-register-day:${home}`)).toBe(300);
    expect(await count("app-register-site-day")).toBe(1);
  });

  it("gives the last place of the apps' day to one of two that cross", async () => {
    await fill("app-register-site-day", "appRegisterSiteDaily", 19_999);
    const [a, b] = [connection(), connection()];
    const answers = await Promise.all([signUp(a), signUp(b)]);
    expect(answers.map((res) => res.status).sort()).toEqual([201, 429]);
    expect(await people()).toBe(1);
    expect(await count("app-register-site-day")).toBe(20_000);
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
    expect(await count(`app-register:${home}`)).toBe(2);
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
    const entered = await enterCode(homes[0]!, token, stage.resends[0]!.code);
    expect(entered.status).toBe(200);
    expect((await entered.json()).user.emailVerified).toBe(true);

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
  /** A hundred people on one connection: sixty have their email by itself, forty by Resend. */
  async function hundredMembers(hall: string) {
    stage.quickHash = true;
    const answers = await inWaves(100, 20, () => signUp(hall));
    expect(answers.map((res) => res.status)).toEqual(Array(100).fill(201));
    const bodies = await Promise.all(answers.map((res) => res.json()));
    const access = new Map<string, string>(
      bodies.map((body) => [body.user.id, body.tokens.accessToken]),
    );
    const without = bodies.filter((body) => !body.verificationEmailSent);
    const asked = await inWaves(without.length, 10, (n) =>
      resend(hall, without[n]!.tokens.accessToken),
    );
    expect(asked.map((res) => res.status)).toEqual(Array(40).fill(202));
    const emails = [...stage.welcomes, ...stage.resends];
    return emails.map((email) => ({ ...email, access: access.get(email.user.id)! }));
  }

  it("lets each of the hundred open the link in their email, twice, within the same hour", async () => {
    const hall = connection();
    const members = await hundredMembers(hall);
    const answers = await inWaves(200, 10, (n) =>
      verifyLinkPost(
        call("/api/v1/auth/verify-email-link", {
          ip: hall,
          body: { token: members[n % 100]!.token },
        }),
      ),
    );
    expect(answers.map((res) => res.status)).toEqual(Array(200).fill(200));
    expect(await verified()).toBe(100);
  }, 60_000);

  it("lets each of the hundred mistype the code and enter it again within the same quarter-hour", async () => {
    const hall = connection();
    const members = await hundredMembers(hall);
    const wrong = await inWaves(100, 10, (n) =>
      enterCode(hall, members[n]!.access, wrongOf(members[n]!.code)),
    );
    expect(wrong.map((res) => res.status)).toEqual(Array(100).fill(400));
    const right = await inWaves(100, 10, (n) =>
      enterCode(hall, members[n]!.access, members[n]!.code),
    );
    expect(right.map((res) => res.status)).toEqual(Array(100).fill(200));
    expect(await verified()).toBe(100);
  }, 60_000);
});

describe("what a script can send to strangers (real DB)", () => {
  const INSTALL = "a-scripts-own-install-01";
  const strangersAccount = (ip: string, email: string) =>
    signUp(ip, { email, device: { platform: "ios", installId: INSTALL } });

  /**
   * Asks for new passwords, and waits until each request has either sent its email or been
   * held: the answer is 202 for all of them, and the work goes on after it.
   */
  async function forgot(asked: Array<{ ip: string; email: string; installId?: string }>) {
    const ended = () =>
      stage.resets.length +
      lines("auth.password_reset.unverified_limited").length +
      lines("auth.password_reset.address_limited").length;
    const [sentBefore, endedBefore] = [stage.resets.length, ended()];
    const answers = await inWaves(asked.length, 10, (n) => {
      const { ip, email, installId } = asked[n]!;
      return forgotPost(
        call("/api/v1/auth/forgot-password", {
          ip,
          body: { email, ...(installId ? { device: { installId } } : {}) },
        }),
      );
    });
    expect(new Set(answers.map((res) => res.status))).toEqual(new Set([202]));
    await vi.waitFor(() => expect(ended()).toBe(endedBefore + asked.length), { timeout: 10_000 });
    return stage.resets.length - sentBefore;
  }

  /** An hour goes by: the links sent have run out, and so have the hour's counts. */
  async function anHourLater(ip: string) {
    await prisma.rateLimitBucket.deleteMany({
      where: {
        OR: [{ bucketKey: `forgot:${ip}` }, { bucketKey: { startsWith: "forgot-address:" } }],
      },
    });
    await prisma.passwordResetToken.updateMany({
      where: { user: { email: { startsWith: PREFIX } } },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
  }

  // Before this, the install that made an account was never held, so one machine sent one
  // stranger 480 reset emails in a day.
  it("one stranger: ten reset emails in a day from one machine, and the address's owner still has a way in", async () => {
    const [machine, home] = [connection(), connection()];
    const stranger = nextEmail();
    expect((await strangersAccount(machine, stranger)).status).toBe(201);
    let sent = 0;
    for (let hour = 0; hour < 24; hour += 1) {
      const asOwn = Array(10).fill({ ip: machine, email: stranger, installId: INSTALL });
      const asAnybody = Array(10).fill({ ip: machine, email: stranger });
      sent += await forgot([...asOwn, ...asAnybody]);
      await anHourLater(machine);
    }
    expect(sent).toBe(10);
    // From anywhere else the same address still gets its link.
    expect(await forgot([{ ip: home, email: stranger }])).toBe(1);
  }, 120_000);

  it("many strangers: two hundred reset emails in a day, however many accounts and machines", async () => {
    stage.quickHash = true;
    const strangers = Array.from({ length: 260 }, nextEmail);
    const made = await inWaves(260, 20, (n) => strangersAccount(connection(), strangers[n]!));
    expect(made.map((res) => res.status)).toEqual(Array(260).fill(201));
    const sent = await forgot(
      strangers.map((email) => ({ ip: connection(), email, installId: INSTALL })),
    );
    expect(sent).toBe(200);
    expect(await count("forgot-unverified-site-day")).toBe(200);
    expect(lines("auth.password_reset.unverified_limited")[0]).toMatchObject({
      level: "error",
      scope: "service",
    });
    // A member who has verified is not held by it, and Resend has a day of its own.
    await prisma.user.update({
      where: { email: strangers[259]! },
      data: { emailVerifiedAt: new Date() },
    });
    expect(await forgot([{ ip: connection(), email: strangers[259]! }])).toBe(1);
    expect(await count("verify-email-issue-site-day")).toBe(0);
  }, 120_000);

  // An account that is deleted and made again has an id of its own each time, so the limits
  // of an account never held this: one connection sent one stranger sixty welcomes a day, and
  // many connections hundreds of emails.
  it("one mailbox: thirty verification emails in a day, however the account is made again", async () => {
    const stranger = `${PREFIX}-stranger@integration.test`;
    const mailbox = verificationMailbox(stranger).key;
    for (let n = 0; n < 40; n += 1) {
      const ip = connection();
      // The same address again and again (its owner's password deletes the account, so it has
      // to be a real one), then the same inbox by other names.
      const again = n < 20;
      stage.quickHash = !again;
      const res = await signUp(ip, { email: again ? stranger : stranger.replace("@", `+${n}@`) });
      expect(res.status).toBe(201);
      if (!again) continue;
      const { tokens, user } = await res.json();
      const token = tokens.accessToken as string;
      deleted.push(user.id);
      const gone = await meDelete(
        call("/api/v1/me", { method: "DELETE", ip, token, body: { currentPassword: PASSWORD } }),
      );
      expect(gone.status).toBe(204);
    }
    expect(stage.welcomes).toHaveLength(30);
    expect(await count(mailbox)).toBe(30);
    expect(lines("auth.welcome.withheld")).toHaveLength(10);
    expect(lines("auth.welcome.withheld")[0]).toMatchObject({ reason: "mailbox_daily_emails" });
    // The apps' day lost nothing to the ten that were held.
    expect(await count("app-welcome-site-day")).toBe(30);
  }, 60_000);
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

    // The server's hourly look finds that the email went out, and sends nothing more.
    _resetSecurityEventDedupForTests();
    await warnIfNotYetTold();
    expect(stage.alerts).toHaveLength(1);
  }, 120_000);

  // The hundredth account of the day can be its hundredth email too, where an email service's
  // own daily limit refuses the next one. The day's one warning was then spent, and nobody told.
  it("is sent by the server's hourly look when it could not go out at the time, once", async () => {
    stage.quickHash = true;
    stage.alertsRefused = 2;
    await fill("new-accounts-day", "newAccountsAlarm", 98);
    for (let n = 0; n < 5; n += 1) expect((await signUp(connection())).status).toBe(201);
    await vi.waitFor(() => expect(stage.alertsRefused).toBe(1));
    const events = () =>
      prisma.securityEvent.findMany({
        where: { eventType: "many_new_accounts_in_a_day" },
        orderBy: { createdAt: "asc" },
      });
    const told = async () => (await events()).map((event) => event.emailSent);
    // Each look an hour after the last; the second finds the email service working again.
    for (const sent of [0, 1, 1, 1]) {
      _resetSecurityEventDedupForTests();
      await warnIfNotYetTold();
      expect(stage.alerts).toHaveLength(sent);
    }
    expect(await told()).toEqual([false, false, true]);
    expect(stage.alerts[0]!.summary).toContain("At least 100 new accounts");
  }, 60_000);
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
