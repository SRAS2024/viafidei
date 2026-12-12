// Integration: the apps' account API (docs/api-v1.md §7) end to end against a real
// Postgres: register with a registration note, sign in, refresh with rotation and reuse
// detection, the account, settings and favorites of every type (keyed by id, so a slug
// change keeps them), old slugs answering 308, sign-out and deletion erasing everything.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts). No email is sent: the test
// environment has no RESEND_API_KEY, so the welcome email is skipped.

import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { issueAppRegistrationToken } from "@/lib/auth/app-registration";
import { REFRESH_RETRY_GRACE_MS } from "@/lib/auth/app-session";
import { recordMergedInto } from "@/lib/data/slug-aliases";

import { POST as registerPost } from "@/app/api/v1/auth/register/route";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { POST as refreshPost } from "@/app/api/v1/auth/refresh/route";
import { POST as logoutPost } from "@/app/api/v1/auth/logout/route";
import { POST as logoutAllPost } from "@/app/api/v1/auth/logout-all/route";
import { POST as forgotPost } from "@/app/api/v1/auth/forgot-password/route";
import { POST as tokenPost } from "@/app/api/v1/auth/registration-token/route";
import { DELETE as meDelete, GET as meGet, PATCH as mePatch } from "@/app/api/v1/me/route";
import { POST as passwordPost } from "@/app/api/v1/me/password/route";
import { GET as sessionsGet } from "@/app/api/v1/me/sessions/route";
import { DELETE as sessionDelete } from "@/app/api/v1/me/sessions/[id]/route";
import { GET as favoritesGet } from "@/app/api/v1/me/favorites/route";
import {
  DELETE as favoriteDelete,
  PUT as favoritePut,
} from "@/app/api/v1/me/favorites/[type]/[slug]/route";
import { GET as settingsGet, PATCH as settingsPatch } from "@/app/api/v1/me/settings/route";
import { GET as itemGet } from "@/app/api/v1/items/[type]/[slug]/route";
import { GET as byIdGet } from "@/app/api/v1/items/by-id/[id]/route";
import { GET as changesGet } from "@/app/api/v1/changes/route";
import { clearSignInFailures } from "@/lib/auth/login-guard";
import { privateKeyPart, RATE_POLICIES } from "@/lib/security/rate-limit";
import { AGREEMENT_VERSION, agreementTextFor, englishAgreement } from "@/lib/legal/agreement";
import { POST as acceptPost } from "@/app/api/v1/agreement/accept/route";

const PREFIX = `int-accounts-${randomBytes(3).toString("hex")}`;
const EMAIL = `${PREFIX}@integration.test`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;
const NEW_PASSWORD = `Vf-${randomBytes(9).toString("base64url")}b2?`;
const device = { name: "Emma's iPhone", platform: "ios" as const, appVersion: "1.0.0 (1)" };
const AGREEMENT = {
  version: AGREEMENT_VERSION,
  sha256: englishAgreement().sha256,
  consents: { agreement: true as const, faith: true as const },
};
/** An adult's month and year of birth (docs/api-v1.md §7.2, Age). */
const ADULT = { birthMonth: 3, birthYear: 1987 };

/** A fresh client address per call, so the per-connection limits never meet. */
const address = () => `198.18.${randomBytes(1)[0]! % 250}.${(randomBytes(1)[0]! % 250) + 1}`;

function call(
  path: string,
  init: { method?: string; body?: unknown; token?: string; ip?: string } = {},
): NextRequest {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip ?? address() };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  return new NextRequest(`https://etviafidei.com${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const params = <P>(value: P) => ({ params: Promise.resolve(value) });

async function seedItem(contentType: "PRAYER" | "GUIDE" | "PARISH" | "POPE", slug: string) {
  return prisma.publishedContent.create({
    data: {
      checklistItemId: `${PREFIX}-${contentType}-${slug}`,
      contentType,
      slug,
      title: `${contentType} ${slug}`,
      payload: contentType === "PARISH" ? { city: "Jacksonville", country: "USA" } : {},
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    },
  });
}

async function cleanup() {
  const items = await prisma.publishedContent.findMany({
    where: { checklistItemId: { startsWith: PREFIX } },
    select: { id: true },
  });
  await prisma.contentSlugAlias.deleteMany({
    where: { contentId: { in: items.map((i) => i.id) } },
  });
  await prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

beforeAll(cleanup);
afterAll(cleanup);

describe("the apps' account API (real DB)", () => {
  let access = "";
  let refresh = "";
  let userId = "";

  it("hands out a registration note, and refuses one used too soon", async () => {
    const res = await tokenPost(call("/api/v1/auth/registration-token", { method: "POST" }));
    expect(res.status).toBe(201);
    const note = await res.json();
    expect(note.token).toMatch(/^r1\./);
    const tooSoon = await registerPost(
      call("/api/v1/auth/register", {
        method: "POST",
        body: {
          email: EMAIL,
          password: PASSWORD,
          firstName: "Emma",
          lastName: "Dawson",
          registrationToken: note.token,
          device,
          agreement: AGREEMENT,
          ...ADULT,
        },
      }),
    );
    expect(tooSoon.status).toBe(403);
    expect((await tooSoon.json()).error.reason).toBe("too_fast");
  });

  it("creates the account and signs the device in", async () => {
    const note = issueAppRegistrationToken(Date.now() - 5_000);
    const body = {
      email: EMAIL,
      password: PASSWORD,
      firstName: "Emma",
      lastName: "Dawson",
      language: "es",
      registrationToken: note.token,
      device,
      agreement: AGREEMENT,
      ...ADULT,
    };
    const res = await registerPost(call("/api/v1/auth/register", { method: "POST", body }));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.user).toMatchObject({ email: EMAIL, firstName: "Emma", language: "es" });
    expect(json.tokens.accessToken).toMatch(/^vfa_/);
    expect(json.tokens.refreshToken).toMatch(/^vfr_/);
    userId = json.user.id;
    // The server keeps hashes only.
    const row = await prisma.appSession.findFirstOrThrow({ where: { userId } });
    expect(row.accessTokenHash).not.toContain(json.tokens.accessToken.slice(4));
    expect(row.deviceName).toBe("Emma's iPhone");
    // The account and its acceptance of the Agreement were made together.
    expect(json.agreement).toMatchObject({ required: false, acceptedOnThisPlatform: true });
    const accepted = await prisma.agreementAcceptance.findMany({ where: { userId } });
    expect(accepted).toHaveLength(1);
    // The app named no shown language, so the record takes the member's: Spanish, which has
    // had its own text since the translations, while the hash agreed to is the English one.
    expect(accepted[0]).toMatchObject({
      version: AGREEMENT_VERSION,
      sha256: englishAgreement().sha256,
      shownLocale: "es",
      shownSha256: agreementTextFor("es")!.sha256,
      locale: "es",
      method: "app-signup",
      platform: "ios",
      appVersion: "1.0.0 (1)",
      consents: { agreement: true, faith: true },
    });
    expect(accepted[0]!.ipHmac).toMatch(/^[0-9a-f]{64}$/);
    const stored = await prisma.agreementVersion.findUniqueOrThrow({
      where: { version_locale: { version: AGREEMENT_VERSION, locale: "en" } },
    });
    expect(stored.sha256).toBe(englishAgreement().sha256);
    expect(stored.body).toBe(englishAgreement().body);
    // Evidence is append-only: the database refuses to change a version or an acceptance.
    await expect(
      prisma.agreementVersion.update({ where: { id: stored.id }, data: { title: "x" } }),
    ).rejects.toThrow(/cannot be changed/);
    await expect(
      prisma.agreementAcceptance.update({
        where: { id: accepted[0]!.id },
        data: { platform: "web" },
      }),
    ).rejects.toThrow(/cannot be changed/);
    await expect(
      prisma.agreementAcceptance.delete({ where: { id: accepted[0]!.id } }),
    ).rejects.toThrow(/kept until 5 years/);

    // The same note cannot make a second account.
    const again = await registerPost(
      call("/api/v1/auth/register", {
        method: "POST",
        body: { ...body, email: `${PREFIX}-2@integration.test` },
      }),
    );
    expect(again.status).toBe(403);
    expect((await again.json()).error.reason).toBe("registration_token_used");
  });

  it("refuses registration with a stale Agreement before spending the note", async () => {
    const note = issueAppRegistrationToken(Date.now() - 5_000);
    const res = await registerPost(
      call("/api/v1/auth/register", {
        method: "POST",
        body: {
          email: `${PREFIX}-stale@integration.test`,
          password: PASSWORD,
          firstName: "Marcus",
          lastName: "Bryan",
          registrationToken: note.token,
          device,
          agreement: { ...AGREEMENT, sha256: "0".repeat(64) },
          ...ADULT,
        },
      }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error.reason).toBe("agreement_outdated");
    expect(await prisma.user.count({ where: { email: `${PREFIX}-stale@integration.test` } })).toBe(
      0,
    );
  });

  // The age question (owner, 2026-12-04): refused before the note is spent, nothing made,
  // and nothing about the age kept anywhere when an account is made.
  it("makes no account under 13, and asks 13 to 17 for a parent's agreement", async () => {
    const year = new Date().getUTCFullYear();
    const month = new Date().getUTCMonth() + 1;
    const bornYearsAgo = (years: number) =>
      month > 1
        ? { birthMonth: 1, birthYear: year - years }
        : { birthMonth: 12, birthYear: year - years - 1 };
    const note = issueAppRegistrationToken(Date.now() - 5_000);
    const young = `${PREFIX}-young@integration.test`;
    const base = {
      email: young,
      password: PASSWORD,
      firstName: "Marcus",
      lastName: "Bryan",
      registrationToken: note.token,
      device,
      agreement: AGREEMENT,
    };
    const refused = async (extra: Record<string, unknown>, reason: string) => {
      const res = await registerPost(
        call("/api/v1/auth/register", { method: "POST", body: { ...base, ...extra } }),
      );
      expect(res.status).toBe(400);
      expect((await res.json()).error.reason).toBe(reason);
    };
    await refused({}, "birth_date_required");
    await refused({ ...bornYearsAgo(12), parentConsent: true }, "age_too_young");
    await refused(bornYearsAgo(15), "parent_consent_required");
    expect(await prisma.user.count({ where: { email: young } })).toBe(0);

    // The same note was never spent, so the corrected answer goes through with it.
    const res = await registerPost(
      call("/api/v1/auth/register", {
        method: "POST",
        body: { ...base, ...bornYearsAgo(15), parentConsent: true },
      }),
    );
    expect(res.status).toBe(201);
    const created = await prisma.user.findUniqueOrThrow({ where: { email: young } });
    const accepted = await prisma.agreementAcceptance.findMany({ where: { userId: created.id } });
    expect(accepted).toHaveLength(1);
    expect(accepted[0]!.consents).toEqual({ agreement: true, faith: true });
    // Nothing about the age is in the account or the Agreement record.
    const stored = JSON.stringify([created, accepted]);
    expect(stored).not.toMatch(/birth|parent/i);
    expect(stored).not.toContain(String(bornYearsAgo(15).birthYear));
  });

  it("asks again on the first sign-in from Android, and records it", async () => {
    const android = { name: "Pixel", platform: "android" as const };
    const login = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: PASSWORD, device: android },
      }),
    );
    expect(login.status).toBe(200);
    const signedIn = await login.json();
    expect(signedIn.agreement).toMatchObject({ required: true, acceptedOnThisPlatform: false });
    const token = signedIn.tokens.accessToken as string;
    const blocked = await favoritePut(
      call("/api/v1/me/favorites/prayer/none", { method: "PUT", token }),
      { params: Promise.resolve({ type: "prayer", slug: "none" }) },
    );
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).error.reason).toBe("agreement_required");
    const accept = await acceptPost(
      call("/api/v1/agreement/accept", { method: "POST", token, body: AGREEMENT }),
    );
    expect(accept.status).toBe(200);
    expect((await accept.json()).agreement).toMatchObject({ required: false });
    const me = await (await meGet(call("/api/v1/me", { token }))).json();
    expect(me.agreement.required).toBe(false);
    expect(await prisma.agreementAcceptance.count({ where: { userId, platform: "android" } })).toBe(
      1,
    );
    await logoutPost(call("/api/v1/auth/logout", { method: "POST", token }));
  });

  it("answers a wrong password and an unknown address the same way", async () => {
    const wrong = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: "Not-the-password-1!", device },
      }),
    );
    const unknown = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: `${PREFIX}-nobody@integration.test`, password: PASSWORD, device },
      }),
    );
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it("signs in, and the token reaches the member's own endpoints", async () => {
    const res = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL.toUpperCase(), password: PASSWORD, device },
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    access = json.tokens.accessToken;
    refresh = json.tokens.refreshToken;
    const me = await meGet(call("/api/v1/me", { token: access }));
    expect(me.status).toBe(200);
    expect(me.headers.get("cache-control")).toBe("private, no-store");
    expect((await me.json()).user.email).toBe(EMAIL);
    const anonymous = await meGet(call("/api/v1/me"));
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("www-authenticate")).toContain("Bearer");
    const bogus = await meGet(call("/api/v1/me", { token: `vfa_${"x".repeat(43)}` }));
    expect(bogus.status).toBe(401);
    expect((await bogus.json()).error.reason).toBe("invalid_token");
  });

  it("rotates on refresh, forgives a quick retry, and ends the session on later reuse", async () => {
    const first = await refreshPost(
      call("/api/v1/auth/refresh", { method: "POST", body: { refreshToken: refresh } }),
    );
    expect(first.status).toBe(200);
    const rotated = (await first.json()).tokens;
    expect(rotated.refreshToken).not.toBe(refresh);
    // The old access token no longer works; the new one does.
    expect((await meGet(call("/api/v1/me", { token: access }))).status).toBe(401);
    expect((await meGet(call("/api/v1/me", { token: rotated.accessToken }))).status).toBe(200);

    // A lost answer: the app asks again with the same old token, within the grace.
    const retry = await refreshPost(
      call("/api/v1/auth/refresh", { method: "POST", body: { refreshToken: refresh } }),
    );
    expect(retry.status).toBe(200);
    const retried = (await retry.json()).tokens;

    // Later, the old token again: two holders of one token, so the session ends.
    await prisma.appSession.updateMany({
      where: { userId },
      data: { rotatedAt: new Date(Date.now() - REFRESH_RETRY_GRACE_MS - 1_000) },
    });
    const reuse = await refreshPost(
      call("/api/v1/auth/refresh", { method: "POST", body: { refreshToken: refresh } }),
    );
    expect(reuse.status).toBe(401);
    expect((await meGet(call("/api/v1/me", { token: retried.accessToken }))).status).toBe(401);

    const login = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: PASSWORD, device },
      }),
    );
    const tokens = (await login.json()).tokens;
    access = tokens.accessToken;
    refresh = tokens.refreshToken;
  });

  it("forgives one quick retry only, and knows the pair a retry replaced", async () => {
    const signIn = async () =>
      (
        await (
          await loginPost(
            call("/api/v1/auth/login", {
              method: "POST",
              body: { email: EMAIL, password: PASSWORD, device },
            }),
          )
        ).json()
      ).tokens;
    const refreshWith = (refreshToken: string) =>
      refreshPost(call("/api/v1/auth/refresh", { method: "POST", body: { refreshToken } }));

    // A second retry with the replaced token: a copy, so the session ends.
    const a = await signIn();
    expect((await refreshWith(a.refreshToken)).status).toBe(200);
    const aRetry = await refreshWith(a.refreshToken);
    expect(aRetry.status).toBe(200);
    const aRetried = (await aRetry.json()).tokens;
    const aAgain = await refreshWith(a.refreshToken);
    expect(aAgain.status).toBe(401);
    expect((await aAgain.json()).error.reason).toBe("invalid_token");
    expect((await meGet(call("/api/v1/me", { token: aRetried.accessToken }))).status).toBe(401);

    // The pair a retry replaced coming back (the real device, after a copy retried): ends it.
    const b = await signIn();
    const bFirst = (await (await refreshWith(b.refreshToken)).json()).tokens;
    const bRetried = (await (await refreshWith(b.refreshToken)).json()).tokens;
    const bStale = await refreshWith(bFirst.refreshToken);
    expect(bStale.status).toBe(401);
    expect((await meGet(call("/api/v1/me", { token: bRetried.accessToken }))).status).toBe(401);

    // The retry does not renew the window: after it, the replaced token is reuse.
    const c = await signIn();
    const cFirst = (await (await refreshWith(c.refreshToken)).json()).tokens;
    const cNext = (await (await refreshWith(cFirst.refreshToken)).json()).tokens;
    expect((await meGet(call("/api/v1/me", { token: cNext.accessToken }))).status).toBe(200);
    await logoutPost(call("/api/v1/auth/logout", { method: "POST", token: cNext.accessToken }));
  });

  it("holds an account after many wrong passwords, except for installs that signed in before", async () => {
    const known = { ...device, installId: `known-${randomBytes(12).toString("hex")}` };
    const stranger = { ...device, installId: `stranger-${randomBytes(12).toString("hex")}` };
    const login = (body: object) => loginPost(call("/api/v1/auth/login", { method: "POST", body }));
    const ok1 = await login({ email: EMAIL, password: PASSWORD, device: known });
    expect(ok1.status).toBe(200);
    await logoutPost(
      call("/api/v1/auth/logout", {
        method: "POST",
        token: (await ok1.json()).tokens.accessToken,
      }),
    );
    // A guessing run from many addresses fills the account's wrong-password count.
    const bucketKey = `login-account:${privateKeyPart(EMAIL)}`;
    await prisma.rateLimitBucket.upsert({
      where: { bucketKey },
      create: {
        bucketKey,
        policy: "loginAccount",
        count: RATE_POLICIES.loginAccount.max,
        resetAt: new Date(Date.now() + 10 * 60_000),
      },
      update: {
        count: RATE_POLICIES.loginAccount.max,
        resetAt: new Date(Date.now() + 10 * 60_000),
      },
    });
    // A new install is held, even with the right password, and told so.
    const held = await login({ email: EMAIL, password: PASSWORD, device: stranger });
    expect(held.status).toBe(429);
    expect((await held.json()).error.reason).toBe("account_locked");
    expect(Number(held.headers.get("retry-after"))).toBeGreaterThan(0);
    // The member's own install still signs in.
    const mine = await login({ email: EMAIL, password: PASSWORD, device: known });
    expect(mine.status).toBe(200);
    await logoutPost(
      call("/api/v1/auth/logout", {
        method: "POST",
        token: (await mine.json()).tokens.accessToken,
      }),
    );
    // A correct password never adds to the count; a reset empties it.
    const row = await prisma.rateLimitBucket.findUnique({ where: { bucketKey } });
    expect(row?.count).toBe(RATE_POLICIES.loginAccount.max);
    await clearSignInFailures(EMAIL);
    const after = await login({ email: EMAIL, password: PASSWORD, device: stranger });
    expect(after.status).toBe(200);
    await logoutPost(
      call("/api/v1/auth/logout", {
        method: "POST",
        token: (await after.json()).tokens.accessToken,
      }),
    );
  });

  it("keeps the member's Church and country for the calendar", async () => {
    const res = await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { church: "ukrainian", country: "ua" },
      }),
    );
    expect(res.status).toBe(200);
    const settings = await (
      await settingsGet(call("/api/v1/me/settings", { token: access }))
    ).json();
    expect(settings).toMatchObject({ church: "ukrainian", country: "UA" });
    const bad = await settingsPatch(
      call("/api/v1/me/settings", { method: "PATCH", token: access, body: { church: "klingon" } }),
    );
    expect(bad.status).toBe(400);
  });

  it("keeps the member's settings, and their parish by id", async () => {
    const parish = await seedItem("PARISH", `${PREFIX}-blessed-trinity`);
    const patch = await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: {
          language: "it",
          prayerLanguage: "la",
          theme: "system",
          audioVoice: "male",
          audioRate: 1.25,
          myParish: { id: parish.id },
        },
      }),
    );
    expect(patch.status).toBe(200);
    const settings = await (
      await settingsGet(call("/api/v1/me/settings", { token: access }))
    ).json();
    expect(settings).toMatchObject({
      language: "it",
      prayerLanguage: "la",
      theme: "system",
      audioVoice: "male",
      audioRate: 1.25,
    });
    expect(settings.myParish.id).toBe(parish.id);
    const bad = await settingsPatch(
      call("/api/v1/me/settings", { method: "PATCH", token: access, body: { theme: "neon" } }),
    );
    expect(bad.status).toBe(400);
    // The last two the database refuses outright: they are no parish either, not a 500.
    for (const id of ["no-such-parish-id", "parish\0id", "parish\ud83did"]) {
      const missing = await settingsPatch(
        call("/api/v1/me/settings", {
          method: "PATCH",
          token: access,
          body: { myParish: { id } },
        }),
      );
      expect(missing.status, JSON.stringify(id)).toBe(422);
    }
  });

  it("saves favorites of any type, keyed by id, through a slug change", async () => {
    const guide = await seedItem("GUIDE", `${PREFIX}-rosary-guide`);
    const pope = await seedItem("POPE", `${PREFIX}-pope-leo`);
    const put = await favoritePut(
      call(`/api/v1/me/favorites/guide/${guide.slug}`, { method: "PUT", token: access }),
      params({ type: "guide", slug: guide.slug }),
    );
    expect(put.status).toBe(200);
    const again = await favoritePut(
      call(`/api/v1/me/favorites/guide/${guide.slug}`, { method: "PUT", token: access }),
      params({ type: "guide", slug: guide.slug }),
    );
    expect((await again.json()).favoriteId).toBe((await put.json()).favoriteId);
    await favoritePut(
      call(`/api/v1/me/favorites/pope/${pope.slug}`, { method: "PUT", token: access }),
      params({ type: "pope", slug: pope.slug }),
    );

    // The worker renames the guide: the trigger keeps the old slug as an alias.
    const renamed = `${PREFIX}-how-to-pray-the-rosary`;
    await prisma.publishedContent.update({ where: { id: guide.id }, data: { slug: renamed } });
    const alias = await prisma.contentSlugAlias.findFirst({ where: { slug: guide.slug } });
    expect(alias).toMatchObject({ contentId: guide.id, reason: "renamed" });

    const list = await (await favoritesGet(call("/api/v1/me/favorites", { token: access }))).json();
    expect(list.page.total).toBe(2);
    const listedGuide = list.items.find((i: { item: { id: string } }) => i.item.id === guide.id);
    expect(listedGuide.item.slug).toBe(renamed);
    const stored = await prisma.userSavedContent.findFirstOrThrow({
      where: { contentId: guide.id },
    });
    expect(stored.contentSlug).toBe(renamed);

    // The old slug answers 308 to the current one.
    const moved = await itemGet(
      call(`/api/v1/items/guide/${guide.slug}`),
      params({ type: "guide", slug: guide.slug }),
    );
    expect(moved.status).toBe(308);
    expect(moved.headers.get("location")).toBe(`/api/v1/items/guide/${renamed}`);

    const del = await favoriteDelete(
      call(`/api/v1/me/favorites/pope/${pope.slug}`, { method: "DELETE", token: access }),
      params({ type: "pope", slug: pope.slug }),
    );
    expect(del.status).toBe(204);
    const after = await (
      await favoritesGet(call("/api/v1/me/favorites?type=pope", { token: access }))
    ).json();
    expect(after.items).toHaveLength(0);
  });

  it("moves favorites of a merged duplicate to the row kept", async () => {
    const dup = await seedItem("PARISH", `${PREFIX}-st-mary-dup`);
    const kept = await seedItem("PARISH", `${PREFIX}-st-mary`);
    await favoritePut(
      call(`/api/v1/me/favorites/parish/${dup.slug}`, { method: "PUT", token: access }),
      params({ type: "parish", slug: dup.slug }),
    );
    await prisma.publishedContent.update({ where: { id: dup.id }, data: { isPublished: false } });
    await recordMergedInto({
      contentType: "PARISH",
      fromId: dup.id,
      fromSlug: dup.slug,
      toId: kept.id,
    });
    const saves = await prisma.userSavedContent.findMany({
      where: { userId, contentType: "PARISH" },
    });
    expect(saves.map((s) => s.contentId)).toContain(kept.id);
    expect(saves.map((s) => s.contentId)).not.toContain(dup.id);
    const moved = await itemGet(
      call(`/api/v1/items/parish/${dup.slug}`),
      params({ type: "parish", slug: dup.slug }),
    );
    expect(moved.status).toBe(308);
    // By id too: 308 to the kept row's id, as /i/{id} does.
    const byId = await byIdGet(call(`/api/v1/items/by-id/${dup.id}`), params({ id: dup.id }));
    expect(byId.status).toBe(308);
    expect(byId.headers.get("location")).toBe(`/api/v1/items/by-id/${kept.id}`);
    expect((await byId.json()).moved.id).toBe(kept.id);
    // The change feed says "moved", with the row kept, not "withdrawn".
    const feed = await (await changesGet(call("/api/v1/changes?types=parish&limit=1000"))).json();
    const entry = feed.changes.find((c: { id: string }) => c.id === dup.id);
    expect(entry).toMatchObject({ status: "moved", movedTo: { id: kept.id, slug: kept.slug } });
  });

  it("keeps a member's parish through a duplicate merge", async () => {
    const dup = await seedItem("PARISH", `${PREFIX}-holy-family-dup`);
    const kept = await seedItem("PARISH", `${PREFIX}-holy-family`);
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: dup.id } },
      }),
    );
    await prisma.publishedContent.update({ where: { id: dup.id }, data: { isPublished: false } });
    await recordMergedInto({
      contentType: "PARISH",
      fromId: dup.id,
      fromSlug: dup.slug,
      toId: kept.id,
    });
    const settings = await (
      await settingsGet(call("/api/v1/me/settings", { token: access }))
    ).json();
    expect(settings.myParish?.id).toBe(kept.id);
    const profile = await prisma.profile.findUnique({ where: { userId } });
    expect(profile?.myParishId).toBe(kept.id);
  });

  it("tells a member their parish is no longer listed, with the reason, after a withdrawal", async () => {
    const parish = await seedItem("PARISH", `${PREFIX}-st-pius-chapel`);
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: parish.id } },
      }),
    );
    // Withdrawn on official evidence (as migration 0161 does): a ParishRemoval row, then unpublished.
    await prisma.parishRemoval.create({
      data: {
        contentId: parish.id,
        slug: parish.slug,
        title: parish.title,
        reason: "not_in_communion",
        evidenceUrl: "https://example.org/",
        backup: {},
        removedBy: "test",
      },
    });
    await prisma.publishedContent.update({
      where: { id: parish.id },
      data: { isPublished: false },
    });
    const settings = await (
      await settingsGet(call("/api/v1/me/settings", { token: access }))
    ).json();
    expect(settings.myParish).toBeNull();
    expect(settings.myParishWithdrawn).toMatchObject({ id: parish.id, reason: "not_in_communion" });
    const gone = await byIdGet(call(`/api/v1/items/by-id/${parish.id}`), params({ id: parish.id }));
    expect(gone.status).toBe(410);
    expect((await gone.json()).error).toMatchObject({
      code: "withdrawn",
      reason: "not_in_communion",
    });
    await prisma.parishRemoval.delete({ where: { contentId: parish.id } });
  });

  it("keeps the withdrawn-parish notice through an echoed null, until chosen or dismissed", async () => {
    const parish = await seedItem("PARISH", `${PREFIX}-st-gone`);
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: parish.id } },
      }),
    );
    await prisma.parishRemoval.create({
      data: {
        contentId: parish.id,
        slug: parish.slug,
        title: parish.title,
        reason: "closed",
        evidenceUrl: "https://example.org/",
        backup: {},
        removedBy: "test",
      },
    });
    await prisma.publishedContent.update({
      where: { id: parish.id },
      data: { isPublished: false },
    });
    const read = async () =>
      (await (await settingsGet(call("/api/v1/me/settings", { token: access }))).json()) as {
        myParish: { id: string } | null;
        myParishWithdrawn: {
          id: string;
          reason: string | null;
          nameOriginal: string | null;
        } | null;
      };
    // An app's later settings change echoes myParish: null: the notice stays.
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { theme: "dark", myParish: null },
      }),
    );
    expect((await read()).myParishWithdrawn).toMatchObject({ id: parish.id, reason: "closed" });
    // Dismissed: gone.
    const dismiss = await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParishWithdrawn: null },
      }),
    );
    expect(dismiss.status).toBe(200);
    expect((await read()).myParishWithdrawn).toBeNull();
    // A favorite of it is listed, marked, not dropped.
    await prisma.userSavedContent.create({
      data: { userId, contentType: "PARISH", contentId: parish.id, contentSlug: parish.slug },
    });
    const favs = (await (
      await favoritesGet(call("/api/v1/me/favorites?type=parish", { token: access }))
    ).json()) as {
      items: Array<{ item: { id: string }; withdrawn?: { reason: string | null } }>;
    };
    expect(favs.items.find((f) => f.item.id === parish.id)?.withdrawn).toEqual({
      reason: "closed",
    });
    // An unknown reason never reaches an app.
    await prisma.parishRemoval.update({
      where: { contentId: parish.id },
      data: { reason: "internal note" },
    });
    const gone = await byIdGet(call(`/api/v1/items/by-id/${parish.id}`), params({ id: parish.id }));
    expect(gone.status).toBe(410);
    expect((await gone.json()).error.reason).toBeUndefined();
    await prisma.userSavedContent.deleteMany({ where: { userId, contentId: parish.id } });
    await prisma.parishRemoval.delete({ where: { contentId: parish.id } });
  });

  it("clears the notice on dismiss without an echoed myParish, and when a parish is chosen", async () => {
    const parish = await seedItem("PARISH", `${PREFIX}-st-dismiss`);
    const other = await seedItem("PARISH", `${PREFIX}-st-chosen`);
    const read = async () =>
      (await (await settingsGet(call("/api/v1/me/settings", { token: access }))).json()) as {
        myParish: { id: string } | null;
        myParishWithdrawn: { id: string } | null;
      };
    const withdraw = async () => {
      await settingsPatch(
        call("/api/v1/me/settings", {
          method: "PATCH",
          token: access,
          body: { myParish: { id: parish.id } },
        }),
      );
      await prisma.publishedContent.update({
        where: { id: parish.id },
        data: { isPublished: false },
      });
      expect((await read()).myParishWithdrawn?.id).toBe(parish.id);
    };
    await withdraw();
    // Dismiss alone (no myParish in the PATCH): gone, and it stays gone.
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParishWithdrawn: null },
      }),
    );
    expect(await read()).toMatchObject({ myParish: null, myParishWithdrawn: null });
    // Choosing a parish clears it too.
    await prisma.publishedContent.update({ where: { id: parish.id }, data: { isPublished: true } });
    await withdraw();
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: other.id } },
      }),
    );
    expect(await read()).toMatchObject({ myParish: { id: other.id }, myParishWithdrawn: null });
  });

  it("lets a member remove a withdrawn favorite, and follows a removal's successor in favorites", async () => {
    const gone = await seedItem("PARISH", `${PREFIX}-st-fav-gone`);
    const old = await seedItem("PARISH", `${PREFIX}-st-fav-old`);
    const next = await seedItem("PARISH", `${PREFIX}-st-fav-next`);
    for (const p of [gone, old]) {
      await prisma.userSavedContent.create({
        data: { userId, contentType: "PARISH", contentId: p.id, contentSlug: `${p.slug}-stale` },
      });
    }
    await prisma.publishedContent.updateMany({
      where: { id: { in: [gone.id, old.id] } },
      data: { isPublished: false },
    });
    await prisma.parishRemoval.create({
      data: {
        contentId: old.id,
        slug: old.slug,
        title: old.title,
        reason: "closed",
        mergedIntoId: next.id,
        evidenceUrl: "https://example.org/",
        backup: {},
        removedBy: "test",
      },
    });
    const list = async () =>
      (await (
        await favoritesGet(call("/api/v1/me/favorites?type=parish", { token: access }))
      ).json()) as {
        items: Array<{ item: { id: string; slug: string }; withdrawn?: unknown }>;
      };
    const first = await list();
    expect(first.items.find((f) => f.item.id === next.id)?.withdrawn).toBeUndefined();
    const withdrawn = first.items.find((f) => f.item.id === gone.id)!;
    expect(withdrawn.withdrawn).toBeDefined();
    const del = await favoriteDelete(
      call(`/api/v1/me/favorites/parish/${withdrawn.item.slug}`, {
        method: "DELETE",
        token: access,
      }),
      params({ type: "parish", slug: withdrawn.item.slug }),
    );
    expect(del.status).toBe(204);
    expect((await list()).items.some((f) => f.item.id === gone.id)).toBe(false);
    await prisma.parishRemoval.delete({ where: { contentId: old.id } });
    await prisma.userSavedContent.deleteMany({
      where: { userId, contentId: { in: [next.id, old.id] } },
    });
  });

  it("PATCH myParish: null clears a parish shown from the kept withdrawn parish (restored or succeeded)", async () => {
    for (const mode of ["restored", "successor"] as const) {
      const x = await seedItem("PARISH", `${PREFIX}-st-x-${mode}`);
      const z = await seedItem("PARISH", `${PREFIX}-st-z-${mode}`);
      const patch = (body: unknown) =>
        settingsPatch(call("/api/v1/me/settings", { method: "PATCH", token: access, body }));
      const read = async () =>
        (await (await settingsGet(call("/api/v1/me/settings", { token: access }))).json()) as {
          myParish: { id: string } | null;
          myParishWithdrawn: unknown;
        };
      await patch({ myParish: { id: x.id } });
      await prisma.publishedContent.update({ where: { id: x.id }, data: { isPublished: false } });
      await patch({ theme: "dark", myParish: null }); // the app's echo: the notice is kept
      if (mode === "restored") {
        await prisma.publishedContent.update({ where: { id: x.id }, data: { isPublished: true } });
      } else {
        await prisma.parishRemoval.create({
          data: {
            contentId: x.id,
            slug: x.slug,
            title: x.title,
            reason: "closed",
            mergedIntoId: z.id,
            evidenceUrl: "https://example.org/",
            backup: {},
            removedBy: "test",
          },
        });
      }
      expect((await read()).myParish?.id).toBe(mode === "restored" ? x.id : z.id);
      const cleared = (await (await patch({ myParish: null })).json()) as {
        myParish: unknown;
        myParishWithdrawn: unknown;
      };
      expect(cleared).toMatchObject({ myParish: null, myParishWithdrawn: null });
      expect(await read()).toMatchObject({ myParish: null, myParishWithdrawn: null });
      if (mode === "successor") await prisma.parishRemoval.delete({ where: { contentId: x.id } });
    }
  });

  it("sends a withdrawn parish whose removal names a live successor there (308), not 410", async () => {
    const gone = await seedItem("PARISH", `${PREFIX}-st-old`);
    const next = await seedItem("PARISH", `${PREFIX}-st-new`);
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: gone.id } },
      }),
    );
    await prisma.parishRemoval.create({
      data: {
        contentId: gone.id,
        slug: gone.slug,
        title: gone.title,
        reason: "closed",
        mergedIntoId: next.id,
        evidenceUrl: "https://example.org/",
        backup: {},
        removedBy: "test",
      },
    });
    await prisma.publishedContent.update({ where: { id: gone.id }, data: { isPublished: false } });
    const byId = await byIdGet(call(`/api/v1/items/by-id/${gone.id}`), params({ id: gone.id }));
    expect(byId.status).toBe(308);
    expect((await byId.json()).moved.id).toBe(next.id);
    const settings = (await (
      await settingsGet(call("/api/v1/me/settings", { token: access }))
    ).json()) as {
      myParish: { id: string } | null;
      myParishWithdrawn: unknown;
    };
    expect(settings.myParish?.id).toBe(next.id);
    expect(settings.myParishWithdrawn).toBeNull();
    await prisma.parishRemoval.delete({ where: { contentId: gone.id } });
  });

  it("keeps a member's parish and old links through a chain of merges (A→B, then B→C)", async () => {
    const a = await seedItem("PARISH", `${PREFIX}-st-anne-a`);
    const b = await seedItem("PARISH", `${PREFIX}-st-anne-b`);
    const c = await seedItem("PARISH", `${PREFIX}-st-anne-c`);
    await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: a.id } },
      }),
    );
    await prisma.publishedContent.update({ where: { id: a.id }, data: { isPublished: false } });
    await recordMergedInto({ contentType: "PARISH", fromId: a.id, fromSlug: a.slug, toId: b.id });
    await prisma.publishedContent.update({ where: { id: b.id }, data: { isPublished: false } });
    await recordMergedInto({ contentType: "PARISH", fromId: b.id, fromSlug: b.slug, toId: c.id });
    const profile = await prisma.profile.findUnique({ where: { userId } });
    expect(profile?.myParishId).toBe(c.id);
    const aliases = await prisma.contentSlugAlias.findMany({
      where: { contentType: "PARISH", slug: { in: [a.slug, b.slug] } },
    });
    expect(aliases.map((x) => x.contentId)).toEqual([c.id, c.id]);
  });

  it("lists the member's devices and signs one out", async () => {
    const other = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: PASSWORD, device: { name: "Pixel", platform: "android" } },
      }),
    );
    const otherAccess = (await other.json()).tokens.accessToken;
    // A sign-in whose refresh token ran out is not a device any more.
    await prisma.appSession.create({
      data: {
        userId,
        accessTokenHash: `expired-a-${PREFIX}`,
        accessExpiresAt: new Date(Date.now() - 86_400_000),
        refreshTokenHash: `expired-r-${PREFIX}`,
        refreshExpiresAt: new Date(Date.now() - 1_000),
        deviceName: "Old iPad",
        platform: "ios",
      },
    });
    const list = await (await sessionsGet(call("/api/v1/me/sessions", { token: access }))).json();
    // The install that registered, this sign-in and the Pixel.
    expect(list.sessions.length).toBe(3);
    expect(list.sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    const pixel = list.sessions.find((s: { platform: string }) => s.platform === "android");
    const res = await sessionDelete(
      call(`/api/v1/me/sessions/${pixel.id}`, { method: "DELETE", token: access }),
      params({ id: pixel.id }),
    );
    expect(res.status).toBe(204);
    expect((await meGet(call("/api/v1/me", { token: otherAccess }))).status).toBe(401);
    const notMine = await sessionDelete(
      call("/api/v1/me/sessions/nope", { method: "DELETE", token: access }),
      params({ id: "nope" }),
    );
    expect(notMine.status).toBe(404);
  });

  it("changes the password: this device stays, every other one ends", async () => {
    const other = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: PASSWORD, device },
      }),
    );
    const otherAccess = (await other.json()).tokens.accessToken;
    const wrong = await passwordPost(
      call("/api/v1/me/password", {
        method: "POST",
        token: access,
        body: { currentPassword: "Wrong-password-1!", newPassword: NEW_PASSWORD },
      }),
    );
    expect(wrong.status).toBe(401);
    const weak = await passwordPost(
      call("/api/v1/me/password", {
        method: "POST",
        token: access,
        body: { currentPassword: PASSWORD, newPassword: "short" },
      }),
    );
    expect(weak.status).toBe(422);
    const ok = await passwordPost(
      call("/api/v1/me/password", {
        method: "POST",
        token: access,
        body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      }),
    );
    expect(ok.status).toBe(204);
    expect((await meGet(call("/api/v1/me", { token: access }))).status).toBe(200);
    expect((await meGet(call("/api/v1/me", { token: otherAccess }))).status).toBe(401);
  });

  it("changes the name, and refuses the placeholder name", async () => {
    const res = await mePatch(
      call("/api/v1/me", { method: "PATCH", token: access, body: { firstName: "Emma Rose" } }),
    );
    expect((await res.json()).user.firstName).toBe("Emma Rose");
    const refused = await mePatch(
      call("/api/v1/me", {
        method: "PATCH",
        token: access,
        body: { firstName: "Test", lastName: "User" },
      }),
    );
    expect(refused.status).toBe(422);
  });

  it("answers forgot-password the same, account or not", async () => {
    const known = await forgotPost(
      call("/api/v1/auth/forgot-password", { method: "POST", body: { email: EMAIL } }),
    );
    const unknown = await forgotPost(
      call("/api/v1/auth/forgot-password", {
        method: "POST",
        body: { email: `${PREFIX}-nobody@integration.test` },
      }),
    );
    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(await known.json()).toEqual(await unknown.json());
  });

  it("signs out this device, then everywhere", async () => {
    const res = await logoutPost(call("/api/v1/auth/logout", { method: "POST", token: access }));
    expect(res.status).toBe(204);
    expect((await meGet(call("/api/v1/me", { token: access }))).status).toBe(401);

    const a = (
      await (
        await loginPost(
          call("/api/v1/auth/login", {
            method: "POST",
            body: { email: EMAIL, password: NEW_PASSWORD, device },
          }),
        )
      ).json()
    ).tokens.accessToken;
    const b = (
      await (
        await loginPost(
          call("/api/v1/auth/login", {
            method: "POST",
            body: { email: EMAIL, password: NEW_PASSWORD, device },
          }),
        )
      ).json()
    ).tokens.accessToken;
    await prisma.session.create({
      data: { userId, tokenHash: `web-${PREFIX}`, expiresAt: new Date(Date.now() + 60_000) },
    });
    expect(
      (await logoutAllPost(call("/api/v1/auth/logout-all", { method: "POST", token: a }))).status,
    ).toBe(204);
    expect((await meGet(call("/api/v1/me", { token: b }))).status).toBe(401);
    expect(await prisma.session.count({ where: { userId } })).toBe(0);
    access = (
      await (
        await loginPost(
          call("/api/v1/auth/login", {
            method: "POST",
            body: { email: EMAIL, password: NEW_PASSWORD, device },
          }),
        )
      ).json()
    ).tokens.accessToken;
  });

  it("deletes the account and everything that is the member's, at once", async () => {
    await prisma.journalEntry.create({ data: { userId, title: "Advent", body: "A private note" } });
    await prisma.goal.create({ data: { userId, title: "Pray the Rosary daily" } });
    await prisma.userSavedReading.create({
      data: {
        userId,
        date: new Date("2026-12-06T00:00:00Z"),
        church: "roman",
        title: "Second Sunday of Advent",
      },
    });
    await prisma.userPrayerDay.create({
      data: { userId, date: new Date("2026-12-11T00:00:00Z") },
    });
    const wrong = await meDelete(
      call("/api/v1/me", { method: "DELETE", token: access, body: { currentPassword: PASSWORD } }),
    );
    expect(wrong.status).toBe(401);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(1);

    const res = await meDelete(
      call("/api/v1/me", {
        method: "DELETE",
        token: access,
        body: { currentPassword: NEW_PASSWORD },
      }),
    );
    expect(res.status).toBe(204);
    expect(await prisma.user.count({ where: { id: userId } })).toBe(0);
    for (const count of [
      prisma.journalEntry.count({ where: { userId } }),
      prisma.userSavedReading.count({ where: { userId } }),
      prisma.userPrayerDay.count({ where: { userId } }),
      prisma.goal.count({ where: { userId } }),
      prisma.userSavedContent.count({ where: { userId } }),
      prisma.appSession.count({ where: { userId } }),
      prisma.session.count({ where: { userId } }),
      prisma.profile.count({ where: { userId } }),
    ]) {
      expect(await count).toBe(0);
    }
    // The Agreement records stay, by id alone, with the 5-year clock started.
    const kept = await prisma.agreementAcceptance.findMany({ where: { userId } });
    expect(kept.length).toBeGreaterThanOrEqual(1);
    for (const r of kept) expect(r.accountDeletedAt).not.toBeNull();
    const record = await prisma.adminAuditLog.findFirst({
      where: { action: "member.account.deleted", entityId: userId },
    });
    expect(record?.actorUsername ?? null).toBeNull();
    expect(JSON.stringify(record)).not.toContain(EMAIL);
    expect((await meGet(call("/api/v1/me", { token: access }))).status).toBe(401);
  });
});
