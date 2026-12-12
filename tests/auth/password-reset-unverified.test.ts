/**
 * Reset emails to an address nobody has verified (src/lib/auth/password-reset-request.ts
 * mayEmailUnverified; docs/api-v1.md §1.6).
 *
 * Anybody can sign up with a stranger's address, and the install that did so then counts as
 * one the member has used, which the cap on reset emails never held. So one script could send
 * a stranger 480 genuine reset emails in a day, and as many strangers as it had made accounts
 * for: far past the 300 welcome emails and 500 Resends a day that the sign-up is held to
 * (design D11 of 1.4). Such an address now has a day's reset emails, wide of what its member
 * needs, and nobody who keeps asking from one place can use up the member's own.
 *
 * tests/integration/app-signups.test.ts sends the same requests to a real database.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

const findUserByEmail = vi.fn();
const issuePasswordResetToken = vi.fn();
const withdrawPasswordResetToken = vi.fn();
vi.mock("@/lib/auth", () => ({
  findUserByEmail: (...a: unknown[]) => findUserByEmail(...a),
  issuePasswordResetToken: (...a: unknown[]) => issuePasswordResetToken(...a),
  // The links of the day have run out (they last fifteen minutes), so the quarter-hour's cap
  // holds nothing here: what does is what these tests are about.
  hasWorkingPasswordResetLink: async () => false,
  withdrawPasswordResetToken: (...a: unknown[]) => withdrawPasswordResetToken(...a),
}));

const sendPasswordResetEmail = vi.fn();
vi.mock("@/lib/email", () => ({
  sendPasswordResetEmail: (...a: unknown[]) => sendPasswordResetEmail(...a),
}));

const checkAuthTokenStorage = vi.fn();
vi.mock("@/lib/security/auth-storage", () => ({
  checkAuthTokenStorage: (...a: unknown[]) => checkAuthTokenStorage(...a),
}));

/** The installs that have signed in to an account, as `<user id>:<install id>`. */
const known = new Set<string>();
vi.mock("@/lib/auth/login-guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/login-guard")>();
  return {
    ...actual,
    isKnownDeviceForUser: async (userId: string, device: { installId?: string }) =>
      known.has(`${userId}:${device.installId}`),
  };
});

import { deliverPasswordReset, type RecoveryUser } from "@/lib/auth/password-reset-request";
import { privateMailboxKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";

const member = (id: string, extra: Partial<RecoveryUser> = {}) =>
  ({
    id,
    email: `${id}@example.com`,
    firstName: "Maria",
    lastName: "Rossi",
    language: "it",
    role: "USER",
    emailVerifiedAt: null,
    ...extra,
  }) as RecoveryUser;

const MARIA = member("maria");
const HOME = "198.51.100.10";
const OUTSIDER = "203.0.113.66";
const PHONE = { kind: "app", installId: "marias-phone-0123456789" } as const;
const SERVICE = "forgot-unverified-site-day";
const OTHERS = `forgot-unverified-mailbox:${privateMailboxKeyPart(MARIA.email)}`;
const OWN = `forgot-unverified-own:${privateMailboxKeyPart(MARIA.email)}`;

/** Asks so many times, and says how many emails went out. */
async function ask(
  times: number,
  user: RecoveryUser,
  from: { ip: string; device?: typeof PHONE },
): Promise<number> {
  const before = sendPasswordResetEmail.mock.calls.length;
  for (let n = 0; n < times; n += 1) {
    await deliverPasswordReset(user, `req-${n}`, from.device, from.ip);
  }
  return sendPasswordResetEmail.mock.calls.length - before;
}

/** The warnings and errors written with this message. */
const logged = (msg: string) =>
  vi
    .mocked(console.error)
    .mock.calls.map((call) => String(call[0]))
    .filter((text) => text.includes(`"msg":"${msg}"`))
    .map((text) => JSON.parse(text) as Record<string, unknown>);
const limited = () => logged("auth.password_reset.unverified_limited");

beforeEach(() => {
  resetPrismaMock();
  vi.clearAllMocks();
  known.clear();
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
  issuePasswordResetToken.mockResolvedValue({
    token: "raw-token",
    expiresAt: new Date(Date.now() + 15 * 60_000),
  });
  withdrawPasswordResetToken.mockResolvedValue(undefined);
  sendPasswordResetEmail.mockResolvedValue({ ok: true, delivery: "sent" });
  checkAuthTokenStorage.mockResolvedValue({ ok: true });
});

describe("reset emails to an address nobody has verified", () => {
  it("stop at five a day for the install that made the account, whatever its connection", async () => {
    const table = rateLimitTable(prismaMock);
    known.add(`maria:${PHONE.installId}`);
    expect(await ask(40, MARIA, { ip: HOME, device: PHONE })).toBe(5);
    expect(await ask(40, MARIA, { ip: "198.51.100.11", device: PHONE })).toBe(0);
    expect(issuePasswordResetToken).toHaveBeenCalledTimes(5);
    expect(limited().at(-1)).toMatchObject({ level: "warn", userId: "maria", scope: "mailbox" });
    // What was refused took nothing from anybody.
    expect(table.count(SERVICE)).toBe(5);
    expect(table.count(OTHERS)).toBe(0);
  });

  // A cap must never keep a member from a link (password-reset-address-limit.test.ts).
  it("leave the member theirs, however often somebody else asks from one place", async () => {
    const table = rateLimitTable(prismaMock);
    known.add(`maria:${PHONE.installId}`);
    expect(await ask(200, MARIA, { ip: OUTSIDER })).toBe(5);
    expect(table.count(OTHERS)).toBe(5);
    expect(table.count(OWN)).toBe(0);
    // From the phone she signed up on, and from a new one at home.
    expect(await ask(1, MARIA, { ip: OUTSIDER, device: PHONE })).toBe(1);
    expect(await ask(1, MARIA, { ip: HOME })).toBe(1);
  });

  it("stop at twenty a day from many places together", async () => {
    rateLimitTable(prismaMock);
    let sent = 0;
    for (let n = 1; n <= 12; n += 1) sent += await ask(6, MARIA, { ip: `203.0.113.${n}` });
    expect(sent).toBe(RATE_POLICIES.passwordResetUnverifiedMailbox.max);
    expect(limited().at(-1)).toMatchObject({ scope: "mailbox" });
  });

  it("count one mailbox once, however many accounts name it", async () => {
    rateLimitTable(prismaMock);
    let sent = 0;
    for (let n = 1; n <= 8; n += 1) {
      const user = member(`m${n}`, { email: `maria+${n}@example.com` });
      known.add(`m${n}:${PHONE.installId}`);
      sent += await ask(3, user, { ip: HOME, device: PHONE });
    }
    expect(sent).toBe(5);
  });

  it("stop at thirty a day from one connection, an IPv6 /64 being one", async () => {
    const table = rateLimitTable(prismaMock);
    let sent = 0;
    for (let n = 1; n <= 40; n += 1) {
      const user = member(`stranger${n}`);
      known.add(`stranger${n}:${PHONE.installId}`);
      sent += await ask(2, user, { ip: `2001:db8:1:2::${n}`, device: PHONE });
    }
    expect(sent).toBe(RATE_POLICIES.passwordResetUnverifiedNetwork.max);
    expect(table.count("forgot-unverified-net:2001:db8:1:2::/64")).toBe(30);
    expect(table.count(SERVICE)).toBe(30);
    expect(limited().at(-1)).toMatchObject({ level: "warn", scope: "connection" });
    expect(await ask(1, MARIA, { ip: HOME })).toBe(1);
  });

  it("stop at two hundred a day for the service, and the operator's log says so as an error", async () => {
    const all = RATE_POLICIES.passwordResetUnverifiedSiteDaily.max;
    const table = rateLimitTable(prismaMock, { [SERVICE]: all - 1 });
    expect(await ask(1, member("lucia"), { ip: HOME })).toBe(1);
    expect(await ask(3, MARIA, { ip: OUTSIDER })).toBe(0);
    expect(limited().at(-1)).toMatchObject({ level: "error", userId: "maria", scope: "service" });
    // Maria's own allowances are whole for tomorrow.
    expect(table.count(OTHERS)).toBe(0);
    expect(table.count(`forgot-unverified-net:${OUTSIDER}`)).toBe(0);
    expect(table.count(SERVICE)).toBe(all);
    // Resend's day is another.
    expect(table.taken).not.toContain("verify-email-issue-site-day");
  });

  it.each([
    [
      "the email service refuses it",
      () => sendPasswordResetEmail.mockResolvedValue({ ok: false, reason: "delivery_failed" }),
    ],
    [
      "the email service cannot be reached",
      () => sendPasswordResetEmail.mockRejectedValue(new Error("socket hang up")),
    ],
    [
      "no email service is set up",
      () => sendPasswordResetEmail.mockResolvedValue({ ok: true, delivery: "skipped" }),
    ],
    [
      "no link can be made",
      () => issuePasswordResetToken.mockRejectedValue(new Error("deadlock detected")),
    ],
    [
      "the links' table is missing",
      () => checkAuthTokenStorage.mockResolvedValue({ ok: false, reason: "tables_missing" }),
    ],
  ])("count only what goes out: %s", async (_name, fails) => {
    const table = rateLimitTable(prismaMock);
    fails();
    await ask(7, MARIA, { ip: HOME });
    expect([OTHERS, `forgot-unverified-net:${HOME}`, SERVICE].map(table.count)).toEqual([0, 0, 0]);

    issuePasswordResetToken.mockReset().mockResolvedValue({ token: "t", expiresAt: new Date() });
    sendPasswordResetEmail.mockReset().mockResolvedValue({ ok: true, delivery: "sent" });
    checkAuthTokenStorage.mockReset().mockResolvedValue({ ok: true });
    expect(await ask(7, MARIA, { ip: HOME })).toBe(5);
  });
});

describe("who meets none of it", () => {
  it.each([
    ["a member who has verified the address", { emailVerifiedAt: new Date("2026-12-01") }],
    ["an administrator", { role: "ADMIN" as const }],
  ])("%s", async (_name, extra) => {
    const full = Object.fromEntries(
      [OTHERS, OWN, SERVICE, `forgot-unverified-net:${HOME}`].map((key) => [key, 9_999]),
    );
    const table = rateLimitTable(prismaMock, full);
    expect(await ask(30, member("maria", extra), { ip: HOME })).toBe(30);
    expect(table.taken.filter((key) => key.startsWith("forgot-unverified"))).toEqual([]);
  });
});

describe("the answer", () => {
  const post = (url: string, payload: unknown, ip: string) =>
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(payload),
    }) as unknown as NextRequest;

  it("is the same when the day is used up, when it is not, and for no account at all", async () => {
    const { POST: web } = await import("@/app/api/auth/forgot-password/route");
    const { POST: app } = await import("@/app/api/v1/auth/forgot-password/route");
    for (const [route, url] of [
      [web, "https://etviafidei.com/api/auth/forgot-password"],
      [app, "https://etviafidei.com/api/v1/auth/forgot-password"],
    ] as const) {
      const answers: Array<{ status: number; body: unknown; headers: string[] }> = [];
      const note = async (res: Response) =>
        answers.push({
          status: res.status,
          body: await res.json(),
          headers: [...res.headers.keys()].sort(),
        });

      rateLimitTable(prismaMock);
      findUserByEmail.mockResolvedValue(null);
      await note(await route(post(url, { email: "nobody@example.com" }, HOME)));
      findUserByEmail.mockResolvedValue(MARIA);
      sendPasswordResetEmail.mockClear();
      await note(await route(post(url, { email: MARIA.email }, HOME)));
      await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1));
      rateLimitTable(prismaMock, { [OTHERS]: 20 });
      const held = limited().length;
      await note(await route(post(url, { email: MARIA.email }, HOME)));
      await vi.waitFor(() => expect(limited()).toHaveLength(held + 1));

      expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[2]).toEqual(answers[0]);
    }
  });

  it("counts the connection the edge saw, an IPv6 /64 as one, on the website and in the apps", async () => {
    const { POST: web } = await import("@/app/api/auth/forgot-password/route");
    const { POST: app } = await import("@/app/api/v1/auth/forgot-password/route");
    const table = rateLimitTable(prismaMock);
    findUserByEmail.mockResolvedValue(MARIA);
    const forged = (n: number) => `192.0.2.${n}, 2001:db8:7:7::${n}`;
    await web(
      post("https://etviafidei.com/api/auth/forgot-password", { email: MARIA.email }, forged(1)),
    );
    await app(
      post("https://etviafidei.com/api/v1/auth/forgot-password", { email: MARIA.email }, forged(2)),
    );
    await vi.waitFor(() => expect(sendPasswordResetEmail).toHaveBeenCalledTimes(2));
    expect(table.count("forgot:2001:db8:7:7::/64")).toBe(2);
    expect(table.count("forgot-unverified-net:2001:db8:7:7::/64")).toBe(2);
    expect(table.taken.join(" ")).not.toContain("192.0.2.");
    expect(table.taken.join(" ")).not.toContain("maria");
  });
});
