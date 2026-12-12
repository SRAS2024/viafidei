import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";
import { rateLimitTable } from "../helpers/rate-limit-table";

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import {
  APP_REGISTRATION_MAX_AGE_MS,
  APP_REGISTRATION_MIN_MS,
  checkAppRegistrationToken,
  issueAppRegistrationToken,
  takeAppSignupAllowance,
  takeAppSignupTry,
  takeAppWelcomeAllowance,
  verificationMailbox,
} from "@/lib/auth/app-registration";
import { verifyAppAttestation } from "@/lib/auth/app-attestation";
import { RATE_POLICIES } from "@/lib/security/rate-limit";

describe("the app's registration note", () => {
  const now = Date.UTC(2026, 10, 28, 12);

  it("is accepted between its earliest and latest moments, with its nonce", () => {
    const note = issueAppRegistrationToken(now);
    const check = checkAppRegistrationToken(note.token, now + APP_REGISTRATION_MIN_MS);
    expect(check).toEqual({ ok: true, nonce: note.challenge });
    expect(new Date(note.notBefore).getTime()).toBe(now + APP_REGISTRATION_MIN_MS);
  });

  it("is refused sooner than a person could fill the screen in, or once it is old", () => {
    const { token } = issueAppRegistrationToken(now);
    expect(checkAppRegistrationToken(token, now + 500)).toEqual({ ok: false, reason: "too_fast" });
    expect(checkAppRegistrationToken(token, now + APP_REGISTRATION_MAX_AGE_MS + 1)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(checkAppRegistrationToken(token, now - 10 * 60_000)).toEqual({
      ok: false,
      reason: "from_future",
    });
  });

  it("is refused when forged or malformed", () => {
    const { token } = issueAppRegistrationToken(now);
    const forged = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    expect(checkAppRegistrationToken(forged, now + 5_000)).toEqual({ ok: false, reason: "forged" });
    expect(checkAppRegistrationToken("v1.whatever", now)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(checkAppRegistrationToken(42, now)).toEqual({ ok: false, reason: "malformed" });
  });
});

describe("the apps' own limits", () => {
  const HOUR = 60 * 60_000;
  const DAY = 24 * HOUR;
  const IP = "203.0.113.7";
  const EMMA = "emma@example.com";
  const EMMAS_MAILBOX = verificationMailbox(EMMA).key;

  beforeEach(() => resetPrismaMock());

  // Design D11 of 1.4: the apps open only with an account, so a parish on one Wi-Fi, a phone
  // carrier's shared address or one good day must not be refused.
  it("leave room for a parish on one Wi-Fi and for a good day", () => {
    expect(RATE_POLICIES.appRegister).toEqual({ windowMs: HOUR, max: 60 });
    expect(RATE_POLICIES.appRegisterDaily).toEqual({ windowMs: DAY, max: 300 });
    expect(RATE_POLICIES.appRegisterSiteDaily).toEqual({ windowMs: DAY, max: 20_000 });
    // The emails to addresses nobody has confirmed are what is held.
    expect(RATE_POLICIES.appWelcomeDaily).toEqual({ windowMs: DAY, max: 60 });
    expect(RATE_POLICIES.appWelcomeSiteDaily).toEqual({ windowMs: DAY, max: 300 });
    expect(RATE_POLICIES.emailVerificationMailboxDaily).toEqual({ windowMs: DAY, max: 30 });
    // A note is asked for whenever the page opens, and a phone that is refused one says that it
    // is offline (the apps before 1.4): all of the day's people may open the page three times
    // within one hour.
    expect(RATE_POLICIES.appRegistrationToken).toEqual({ windowMs: HOUR, max: 900 });
    expect(RATE_POLICIES.appRegistrationToken.max).toBe(3 * RATE_POLICIES.appRegisterDaily.max);
  });

  it("are the same whatever a device says about itself, for nothing checks it", async () => {
    const input = { platform: "ios", token: "an attestation", keyId: "k", challenge: "c" } as const;
    expect(await verifyAppAttestation(input)).toBe("unverified");
    expect(await verifyAppAttestation({ platform: "android", challenge: "c" })).toBe("unverified");
    expect(Object.keys(RATE_POLICIES).filter((name) => /^app.*verified/i.test(name))).toEqual([]);
  });

  it("count accounts and emails apart, by connection and then for the apps together", async () => {
    const table = rateLimitTable(prismaMock);
    expect((await takeAppSignupTry(IP)).ok).toBe(true);
    expect((await takeAppSignupAllowance(IP)).ok).toBe(true);
    expect((await takeAppWelcomeAllowance(IP, EMMA)).ok).toBe(true);
    expect(table.taken).toEqual([
      `app-register:${IP}`,
      `app-register-day:${IP}`,
      "app-register-site-day",
      `app-welcome-day:${IP}`,
      EMMAS_MAILBOX,
      "app-welcome-site-day",
    ]);
  });

  it("count an hour's try only for as long as nothing came of it", async () => {
    const table = rateLimitTable(prismaMock, {}, { [`app-register:${IP}`]: 1_200_000 });
    for (let n = 1; n <= 200; n += 1) {
      const made = await takeAppSignupTry(IP);
      expect(made.ok, `account ${n}`).toBe(true);
      if (made.ok) await made.giveBack();
    }
    expect(table.count(`app-register:${IP}`)).toBe(0);
    for (let n = 1; n <= RATE_POLICIES.appRegister.max; n += 1) {
      expect((await takeAppSignupTry(IP)).ok, `try ${n}`).toBe(true);
    }
    expect(await takeAppSignupTry(IP)).toEqual({
      ok: false,
      refusedBy: "appRegister",
      retryAfterSeconds: 1200,
    });
    // The refused one is not counted on top, so its end is the hour's end.
    expect(table.count(`app-register:${IP}`)).toBe(60);
  });

  // An account deleted and made again has an id of its own each time, and one person has as
  // many addresses as they can think of words after a plus sign.
  it("count one mailbox's emails once, whatever the accounts and the connections", async () => {
    const table = rateLimitTable(prismaMock);
    const names = [
      "emma+1@gmail.com",
      "e.m.m.a@gmail.com",
      " Emma+x+y@googlemail.com",
      "emma@gmail.com",
    ];
    for (const [n, email] of names.entries()) {
      expect((await takeAppWelcomeAllowance(`198.51.100.${n}`, email)).ok).toBe(true);
    }
    expect(table.count(verificationMailbox("emma@gmail.com").key)).toBe(names.length);
    // Elsewhere a dot is part of the name, and another name or domain is another inbox.
    const others = [
      "emma@example.com",
      "e.mma@example.com",
      "emma@example.org",
      "emma.b@gmail.com",
    ];
    expect(new Set(others.map((email) => verificationMailbox(email).key)).size).toBe(4);
    expect(verificationMailbox("emma+app@example.com").key).toBe(EMMAS_MAILBOX);
    // Never the address itself.
    expect(EMMAS_MAILBOX).toMatch(/^verify-email-mailbox-day:[0-9a-f]{32}$/);
  });

  it("take an IPv6 /64 as one connection, as sign-in does", async () => {
    const table = rateLimitTable(prismaMock);
    await takeAppSignupAllowance("2001:db8:1:2:aaaa:bbbb:cccc:dddd");
    await takeAppSignupAllowance("2001:db8:1:2:1111:2222:3333:4444");
    await takeAppWelcomeAllowance("2001:db8:1:2::9", EMMA);
    await takeAppSignupTry("2001:db8:1:2::9");
    expect(table.count("app-register-day:2001:db8:1:2::/64")).toBe(2);
    expect(table.count("app-welcome-day:2001:db8:1:2::/64")).toBe(1);
    expect(table.count("app-register:2001:db8:1:2::/64")).toBe(1);
  });

  it("say which one is full, and leave the other as it was", async () => {
    const table = rateLimitTable(prismaMock, {
      "app-register-site-day": RATE_POLICIES.appRegisterSiteDaily.max,
      [`app-welcome-day:${IP}`]: RATE_POLICIES.appWelcomeDaily.max,
    });
    expect(await takeAppSignupAllowance(IP)).toMatchObject({
      ok: false,
      refusedBy: "appRegisterSiteDaily",
    });
    expect(table.count(`app-register-day:${IP}`)).toBe(0);
    expect(await takeAppWelcomeAllowance(IP, EMMA)).toMatchObject({
      ok: false,
      refusedBy: "appWelcomeDaily",
    });
    expect(table.count("app-welcome-site-day")).toBe(0);
    expect(table.count(EMMAS_MAILBOX)).toBe(0);
  });

  it("stop at a full mailbox before the connection or the apps have lost anything", async () => {
    const table = rateLimitTable(prismaMock, {
      [EMMAS_MAILBOX]: RATE_POLICIES.emailVerificationMailboxDaily.max,
    });
    expect(await takeAppWelcomeAllowance(IP, EMMA)).toMatchObject({
      ok: false,
      refusedBy: "emailVerificationMailboxDaily",
    });
    expect(table.count(`app-welcome-day:${IP}`)).toBe(0);
    expect(table.count("app-welcome-site-day")).toBe(0);
    expect((await takeAppWelcomeAllowance(IP, "lucia@example.com")).ok).toBe(true);
  });
});
