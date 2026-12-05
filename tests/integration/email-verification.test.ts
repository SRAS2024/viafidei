// Integration: verifying the email address against a real Postgres (migrations through
// 0094): the six-digit code typed in an app (POST /api/v1/auth/verify-email), its five tries
// (held even for requests sent together), the "Verify email" link the app was opened with
// (POST /api/v1/auth/verify-email-link) still working after the code has stopped, Resend, and
// what is stored (the code only as its keyed hash).
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). No email is sent: the test
// environment has no RESEND_API_KEY, so each code is taken from issueEmailVerificationToken,
// the call the sign-up and Resend paths make.

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Pin the Postgres SESSION timezone to UTC for this file, before the Prisma client is
 * made (`vi.hoisted` runs ahead of the imports below), as deployed Postgres runs. The rate
 * limiter writes its rows with raw SQL, where a `Date` becomes the session's local time,
 * and its background prune compares through Prisma in UTC; on a local Postgres that
 * inherited the Mac's zone (America/Denver) the prune now and then deletes live rows, and
 * the per-account limit this file checks loses its count (seen here, 1 run in 4).
 */
vi.hoisted(() => {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("options")) url.searchParams.set("options", "-c timezone=UTC");
    process.env.DATABASE_URL = url.toString();
  } catch {
    // Leave the URL alone; tests/setup.integration.ts already validated it.
  }
});

import { prisma } from "@/lib/db/client";
import { createAppSession } from "@/lib/auth/app-session";
import { emailCodeHash } from "@/lib/auth/email-code";
import { hashPassword } from "@/lib/auth/password";
import { issueEmailVerificationToken } from "@/lib/auth/tokens";

import { POST as verifyPost } from "@/app/api/v1/auth/verify-email/route";
import { POST as linkPost } from "@/app/api/v1/auth/verify-email-link/route";
import { POST as resendPost } from "@/app/api/v1/auth/resend-verification/route";
import { GET as meGet } from "@/app/api/v1/me/route";

const PREFIX = `int-verify-${randomBytes(3).toString("hex")}`;
const device = { name: "Emma's iPhone", platform: "ios" as const, appVersion: "1.0.0 (1)" };

/** A fresh client address per call, so the per-connection limits never meet. */
const address = () => `198.18.${randomBytes(1)[0]! % 250}.${(randomBytes(1)[0]! % 250) + 1}`;

function call(path: string, init: { body?: unknown; token?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip ?? address() };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: init.body === undefined && path === "/api/v1/me" ? "GET" : "POST",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

/** A member signed in on an app, with no verification email yet. */
async function member(name: string) {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}-${name}@integration.test`,
      firstName: "Emma",
      lastName: "Dawson",
      passwordHash: await hashPassword(`Vf-${randomBytes(9).toString("base64url")}a1!`),
      language: "en",
    },
  });
  const { tokens } = await createAppSession(user.id, device);
  return { id: user.id, email: user.email, access: tokens.accessToken };
}

/** A code that is not the one issued (the first digit moved on by one). */
const wrong = (code: string) => `${(Number(code[0]) + 1) % 10}${code.slice(1)}`;

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.rateLimitBucket.deleteMany({ where: { bucketKey: { startsWith: "email-code" } } });
}

beforeAll(cleanup);
afterAll(cleanup);

describe("email verification (real DB)", () => {
  it("stores only the code's keyed hash, salted by the row, beside the hashed link", async () => {
    const m = await member("stored");
    const issued = await issueEmailVerificationToken(m.id);
    const row = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: m.id } });
    expect(issued.code).toMatch(/^[0-9]{6}$/);
    expect(row.codeHash).toBe(emailCodeHash(row.tokenHash, issued.code));
    expect(row.codeHash).not.toContain(issued.code);
    expect(row.tokenHash).not.toContain(issued.token);
    expect(row.codeAttempts).toBe(0);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 3600_000);
  });

  it("verifies with the right code typed in the app, and ends every other link and code", async () => {
    const m = await member("right");
    const first = await issueEmailVerificationToken(m.id);
    const second = await issueEmailVerificationToken(m.id);
    // The first email's code works too: every email still within its 24 hours does.
    const res = await verifyPost(
      call("/api/v1/auth/verify-email", {
        token: m.access,
        body: { code: `${first.code.slice(0, 3)} ${first.code.slice(3)}` },
      }),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).user).toMatchObject({ id: m.id, emailVerified: true });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: m.id } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    const open = await prisma.emailVerificationToken.count({
      where: { userId: m.id, usedAt: null },
    });
    expect(open).toBe(0);
    // The other email's link has nothing left to do, and says verified.
    const link = await linkPost(
      call("/api/v1/auth/verify-email-link", { body: { token: second.token } }),
    );
    expect(link.status).toBe(200);
    expect(await link.json()).toEqual({ verified: true });
    // The account reads as verified.
    const me = await meGet(call("/api/v1/me", { token: m.access }));
    expect((await me.json()).user.emailVerified).toBe(true);
    // A second right code changes nothing, and keeps the first verification's time.
    const again = await verifyPost(
      call("/api/v1/auth/verify-email", { token: m.access, body: { code: second.code } }),
    );
    expect(again.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: m.id } })).emailVerifiedAt).toEqual(
      user.emailVerifiedAt,
    );
  });

  it("stops the code after five wrong tries, and the link in the same email still works", async () => {
    const m = await member("five");
    const issued = await issueEmailVerificationToken(m.id);
    const reasons: string[] = [];
    const left: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await verifyPost(
        call("/api/v1/auth/verify-email", { token: m.access, body: { code: wrong(issued.code) } }),
      );
      expect(res.status).toBe(400);
      const { error } = await res.json();
      reasons.push(error.reason);
      if (error.triesLeft !== undefined) left.push(error.triesLeft);
    }
    expect(reasons).toEqual([
      "invalid_code",
      "invalid_code",
      "invalid_code",
      "invalid_code",
      "too_many_tries",
    ]);
    expect(left).toEqual([4, 3, 2, 1]);
    // Now even the right code no longer works …
    const right = await verifyPost(
      call("/api/v1/auth/verify-email", { token: m.access, body: { code: issued.code } }),
    );
    expect(right.status).toBe(400);
    expect((await right.json()).error.reason).toBe("too_many_tries");
    const row = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: m.id } });
    expect(row.codeAttempts).toBe(5);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: m.id } })).emailVerifiedAt,
    ).toBeNull();
    // … and the link does, with no sign-in.
    const link = await linkPost(
      call("/api/v1/auth/verify-email-link", { body: { token: issued.token } }),
    );
    expect(link.status).toBe(200);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: m.id } })).emailVerifiedAt,
    ).toBeInstanceOf(Date);
  });

  it("never gives requests sent together more than five tries at one code", async () => {
    const m = await member("burst");
    const issued = await issueEmailVerificationToken(m.id);
    const answers = await Promise.all(
      Array.from({ length: 9 }, () =>
        verifyPost(
          call("/api/v1/auth/verify-email", {
            token: m.access,
            body: { code: wrong(issued.code) },
          }),
        ),
      ),
    );
    const statuses = answers.map((r) => r.status);
    // Each is refused (a few may meet the account's limit first); none verifies.
    expect(statuses.every((s) => s === 400 || s === 429)).toBe(true);
    const row = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: m.id } });
    expect(row.codeAttempts).toBe(5);
  });

  it("does not count text that is not six digits", async () => {
    const m = await member("format");
    await issueEmailVerificationToken(m.id);
    const res = await verifyPost(
      call("/api/v1/auth/verify-email", { token: m.access, body: { code: "12345" } }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatchObject({ reason: "invalid_code", triesLeft: 5 });
    const row = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: m.id } });
    expect(row.codeAttempts).toBe(0);
  });

  it("reads full-width digits as the plain ones", async () => {
    const m = await member("fullwidth");
    const issued = await issueEmailVerificationToken(m.id);
    const wide = [...issued.code].map((d) => String.fromCharCode(0xff10 + Number(d))).join("");
    const res = await verifyPost(
      call("/api/v1/auth/verify-email", { token: m.access, body: { code: wide } }),
    );
    expect(res.status).toBe(200);
  });

  it("says expired once the code's 24 hours are over, and the link says so too", async () => {
    const m = await member("expired");
    const issued = await issueEmailVerificationToken(m.id);
    await prisma.emailVerificationToken.updateMany({
      where: { userId: m.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await verifyPost(
      call("/api/v1/auth/verify-email", { token: m.access, body: { code: issued.code } }),
    );
    expect((await res.json()).error.reason).toBe("expired");
    const link = await linkPost(
      call("/api/v1/auth/verify-email-link", { body: { token: issued.token } }),
    );
    expect(link.status).toBe(400);
    expect((await link.json()).error.reason).toBe("expired");
  });

  it("answers an unknown link as invalid_link", async () => {
    const res = await linkPost(
      call("/api/v1/auth/verify-email-link", {
        body: { token: randomBytes(32).toString("base64url") },
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.reason).toBe("invalid_link");
  });

  it("adds the member's standing to the link's answer only for the same member's bearer", async () => {
    const a = await member("link-a");
    const b = await member("link-b");
    const issued = await issueEmailVerificationToken(a.id);
    const res = await linkPost(
      call("/api/v1/auth/verify-email-link", { body: { token: issued.token }, token: b.access }),
    );
    expect(await res.json()).toEqual({ verified: true });
    const again = await issueEmailVerificationToken(b.id);
    const own = await linkPost(
      call("/api/v1/auth/verify-email-link", { body: { token: again.token }, token: b.access }),
    );
    expect((await own.json()).user).toMatchObject({ id: b.id, emailVerified: true });
  });

  it("Resend issues a new link and code; with no email service it says the email was not sent", async () => {
    const m = await member("resend");
    const before = await prisma.emailVerificationToken.count({ where: { userId: m.id } });
    const res = await resendPost(call("/api/v1/auth/resend-verification", { token: m.access }));
    // The test server has no RESEND_API_KEY: honest 503, never a claim of an email sent.
    expect(res.status).toBe(503);
    expect((await res.json()).error.reason).toBe("email_not_sent");
    expect(await prisma.emailVerificationToken.count({ where: { userId: m.id } })).toBe(before + 1);
    // A verified account is told so, and nothing is issued.
    await prisma.user.update({ where: { id: m.id }, data: { emailVerifiedAt: new Date() } });
    const verified = await resendPost(
      call("/api/v1/auth/resend-verification", { token: m.access }),
    );
    expect(verified.status).toBe(409);
    expect(await prisma.emailVerificationToken.count({ where: { userId: m.id } })).toBe(before + 1);
  });

  it("limits code tries per account across connections", async () => {
    const m = await member("limit");
    const issued = await issueEmailVerificationToken(m.id);
    // Make the code effectively unguessable-by-loop: spread over many tokens is not needed;
    // ten tries a quarter-hour per account, from any connections together.
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      // A fresh live code each round, so the five-try stop is not what refuses.
      if (i % 4 === 0) await issueEmailVerificationToken(m.id);
      const res = await verifyPost(
        call("/api/v1/auth/verify-email", { token: m.access, body: { code: wrong(issued.code) } }),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
