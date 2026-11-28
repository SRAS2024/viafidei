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

const PREFIX = `int-accounts-${randomBytes(3).toString("hex")}`;
const EMAIL = `${PREFIX}@integration.test`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;
const NEW_PASSWORD = `Vf-${randomBytes(9).toString("base64url")}b2?`;
const device = { name: "Emma's iPhone", platform: "ios" as const };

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
    const missing = await settingsPatch(
      call("/api/v1/me/settings", {
        method: "PATCH",
        token: access,
        body: { myParish: { id: "no-such-parish-id" } },
      }),
    );
    expect(missing.status).toBe(422);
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
  });

  it("lists the member's devices and signs one out", async () => {
    const other = await loginPost(
      call("/api/v1/auth/login", {
        method: "POST",
        body: { email: EMAIL, password: PASSWORD, device: { name: "Pixel", platform: "android" } },
      }),
    );
    const otherAccess = (await other.json()).tokens.accessToken;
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
      prisma.goal.count({ where: { userId } }),
      prisma.userSavedContent.count({ where: { userId } }),
      prisma.appSession.count({ where: { userId } }),
      prisma.session.count({ where: { userId } }),
      prisma.profile.count({ where: { userId } }),
    ]) {
      expect(await count).toBe(0);
    }
    const record = await prisma.adminAuditLog.findFirst({
      where: { action: "member.account.deleted", entityId: userId },
    });
    expect(record?.actorUsername ?? null).toBeNull();
    expect(JSON.stringify(record)).not.toContain(EMAIL);
    expect((await meGet(call("/api/v1/me", { token: access }))).status).toBe(401);
  });
});
