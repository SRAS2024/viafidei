// Integration: what a member's requests do when they meet the deletion of the same account,
// against a real Postgres: a phone that saves something while the account is deleted on the
// website, or deletes it twice. Each request is seen waiting for the deletion before that is
// over, so every round is the crossing itself, never two requests one after the other. The
// member hears that they are logged out, never an error, and nothing of theirs is left.
//
// And an acceptance of the Agreement, recorded once however often it is sent.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

let cookieJar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: () => cookieJar, headers: () => new Headers() }));

import { POST as siteAccept } from "@/app/api/account/agreement/route";
import { POST as siteDelete } from "@/app/api/account/delete/route";
import { POST as sitePassword } from "@/app/api/account/password/route";
import { PATCH as siteStep } from "@/app/api/goals/[id]/checklist/[itemId]/route";
import { POST as siteAddStep } from "@/app/api/goals/[id]/checklist/route";
import { POST as siteComplete } from "@/app/api/goals/[id]/complete/route";
import { DELETE as siteGoalDelete, PATCH as siteGoalPatch } from "@/app/api/goals/[id]/route";
import { POST as siteFromTemplate } from "@/app/api/goals/from-template/route";
import { POST as siteGoal } from "@/app/api/goals/route";
import { POST as siteJournalFavorite } from "@/app/api/journal/[id]/favorite/route";
import { PATCH as siteJournalPatch } from "@/app/api/journal/[id]/route";
import { POST as siteJournal } from "@/app/api/journal/route";
import { POST as siteMilestone } from "@/app/api/milestones/route";
import { DELETE as sitePhotoDelete } from "@/app/api/profile/avatar/route";
import { PATCH as siteProfile } from "@/app/api/profile/route";
import { POST as sitePrayerSave } from "@/app/api/saved/prayers/route";
import { POST as appAccept } from "@/app/api/v1/agreement/accept/route";
import { POST as appLogin } from "@/app/api/v1/auth/login/route";
import { POST as appLogoutAll } from "@/app/api/v1/auth/logout-all/route";
import { PUT as appFavorite } from "@/app/api/v1/me/favorites/[type]/[slug]/route";
import { POST as appPassword } from "@/app/api/v1/me/password/route";
import { DELETE as appPhotoDelete, PUT as appPhoto } from "@/app/api/v1/me/photo/route";
import { PATCH as appPrayerDays } from "@/app/api/v1/me/prayer-days/route";
import { PUT as appReading } from "@/app/api/v1/me/readings/[date]/route";
import { DELETE as appDelete, PATCH as appMe } from "@/app/api/v1/me/route";
import { PATCH as appSettings } from "@/app/api/v1/me/settings/route";
import { getSession, hashPassword, recordUserSignIn } from "@/lib/auth";
import { eraseAccountRecords } from "@/lib/auth/account";
import { createAppSession } from "@/lib/auth/app-session";
import { createWebSession } from "@/lib/auth/web-session";
import { deleteGoal } from "@/lib/data/goals";
import { prisma } from "@/lib/db/client";
import { prepareAgreementAcceptance, recordAgreementAcceptance } from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";
import { AGREEMENT_SHA_FIELD, AGREEMENT_VERSION_FIELD, TERMS_FIELD } from "@/lib/legal/fields";
import { ask } from "../helpers/goals-api";

const PREFIX = `int-gone-${randomBytes(3).toString("hex")}`;
const PASSWORD = `Vf-${randomBytes(9).toString("base64url")}a1!`;
const PRAYER = `${PREFIX}-prayer`;

const accepted = {
  version: AGREEMENT_VERSION,
  sha256: englishAgreement().sha256,
  consents: { agreement: true, faith: true },
};

type Member = {
  id: string;
  email: string;
  token: string;
  browser: FakeCookieJar;
  goal: { id: string; stepId: string };
  entry: { id: string };
};

let passwordHash = "";
/** Every member made here: what a deletion queues for the support desk outlives them. */
const made: string[] = [];

/** A member logged in on an iPhone and in a browser, the Agreement accepted on both. */
async function member({ accepts = true } = {}): Promise<Member> {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}-${randomBytes(6).toString("hex")}@integration.test`,
      passwordHash,
      firstName: "Emma",
      lastName: "Dawson",
      credentialVersion: randomBytes(8).toString("hex"),
      goals: {
        create: { title: "Pray daily", checklist: { create: { label: "Kneel", sortOrder: 0 } } },
      },
      journalEntries: { create: { title: "Yesterday", body: "Peace." } },
    },
    include: { goals: { include: { checklist: true } }, journalEntries: true },
  });
  made.push(user.id);
  for (const platform of accepts ? (["ios", "web"] as const) : []) {
    await recordAgreementAcceptance({
      ...accepted,
      userId: user.id,
      locale: "en",
      method: platform === "web" ? "web-signin" : "app-signin",
      platform,
    });
  }
  const { tokens } = await createAppSession(user.id, { platform: "ios" });
  const browser = createCookieJar();
  cookieJar = browser;
  const session = await getSession();
  recordUserSignIn(
    session,
    user,
    await createWebSession(user.id, { userAgent: null, deviceCredential: null }),
  );
  await session.save();
  const [goal] = user.goals;
  return {
    id: user.id,
    email: user.email,
    token: tokens.accessToken,
    browser,
    goal: { id: goal!.id, stepId: goal!.checklist[0]!.id },
    entry: { id: user.journalEntries[0]!.id },
  };
}

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
  await prepareAgreementAcceptance();
  await prisma.publishedContent.create({
    data: {
      checklistItemId: PRAYER,
      contentType: "PRAYER",
      slug: PRAYER,
      title: "Prayer",
      payload: {},
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    },
  });
});
afterAll(async () => {
  await prisma.publishedContent.deleteMany({ where: { checklistItemId: PRAYER } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  // Left there, they would fill the batch that support-accounts.test.ts sends.
  await prisma.supportOutbox.deleteMany({ where: { userId: { in: made } } });
});

/** How many connections to this database wait for a lock that another one holds. */
async function waiting(): Promise<number> {
  const [row] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'`;
  return row!.n;
}

/** Starts each request in turn, and goes on once it waits in the database. */
async function startedAndWaiting<T>(requests: (() => Promise<T>)[]): Promise<Promise<T>[]> {
  const asked: Promise<T>[] = [];
  for (const request of requests) {
    const answer = request();
    // Looked at by the caller, all together; until then a refusal is not an unhandled one.
    answer.catch(() => undefined);
    asked.push(answer);
    const since = Date.now();
    while ((await waiting()) < asked.length) {
      if (Date.now() - since > 3_000) throw new Error(`Request ${asked.length} waits for nothing.`);
      await new Promise((next) => setTimeout(next, 2));
    }
  }
  return asked;
}

const erase = (tx: Prisma.TransactionClient, who: Member) =>
  eraseAccountRecords(tx, { id: who.id, email: who.email, avatarMediaId: null });

/** The answers to requests that are all on their way when the member's account is deleted. */
async function duringDeletion<T>(who: Member, requests: (() => Promise<T>)[]): Promise<T[]> {
  const asked = await prisma.$transaction(
    async (tx) => {
      await erase(tx, who);
      return { answers: await startedAndWaiting(requests) };
    },
    { timeout: 20_000 },
  );
  return Promise.all(asked.answers);
}

type Init = { method?: string; body?: unknown; type?: string; token?: string };

function request(path: string, { method = "POST", body, type, token }: Init = {}): NextRequest {
  const headers: Record<string, string> = {
    "x-forwarded-for": "198.18.9.9",
    "x-client": "viafidei-ios/14",
  };
  if (body !== undefined) headers["content-type"] = type ?? "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  return new NextRequest(
    new Request(`https://etviafidei.com${path}`, {
      method,
      headers,
      body: body instanceof Uint8Array ? (body as BodyInit) : JSON.stringify(body),
    }),
  );
}

const at = <P>(params: P) => ({ params: Promise.resolve(params) });

/** What is left of a member in the tables that hold what they saved. */
async function leftOf(userId: string) {
  const where = { where: { userId } };
  const [account, ...rows] = await Promise.all([
    prisma.user.count({ where: { id: userId } }),
    prisma.goal.count(where),
    prisma.milestone.count(where),
    prisma.journalEntry.count(where),
    prisma.userSavedContent.count(where),
    prisma.userSavedReading.count(where),
    prisma.userPrayerDay.count(where),
    prisma.profile.count(where),
    prisma.calendarPreference.count(where),
    prisma.session.count(where),
    prisma.appSession.count(where),
    prisma.agreementAcceptance.count({ where: { userId, accountDeletedAt: null } }),
  ]);
  return rows.reduce((sum, n) => sum + n, account);
}

/** A one-pixel JPEG. */
async function photo(): Promise<Uint8Array> {
  const { default: sharp } = await import("sharp");
  const colour = { r: randomBytes(1)[0]!, g: randomBytes(1)[0]!, b: randomBytes(1)[0]! };
  return new Uint8Array(
    await sharp({ create: { width: 64, height: 64, channels: 3, background: colour } })
      .jpeg()
      .toBuffer(),
  );
}

describe("an app's request that meets the deletion of its account", () => {
  const goals = (method: string, path: (who: Member) => string, body?: object) => (who: Member) =>
    ask(method, path(who), { token: who.token, body });
  const direct =
    (
      route: (req: NextRequest, at: never) => Promise<Response>,
      init: Omit<Init, "token">,
      params: object = {},
    ) =>
    async (who: Member) => {
      const res = await route(
        request("/api/v1", { ...init, token: who.token }),
        at(params) as never,
      );
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    };

  const day = "2026-12-12";
  const writes: [string, (who: Member) => Promise<{ status: number; body: any }>][] = [
    ["a new goal", goals("POST", () => "goals", { title: "Fast" })],
    [
      "a new goal with its steps",
      goals("POST", () => "goals", { title: "Fast", checklist: [{ label: "Friday" }] }),
    ],
    ["a goal's new title", goals("PATCH", (w) => `goals/${w.goal.id}`, { title: "Fast" })],
    ["a finished goal", goals("POST", (w) => `goals/${w.goal.id}/complete`)],
    ["a goal put away", goals("POST", (w) => `goals/${w.goal.id}/archive`)],
    ["a goal deleted", goals("DELETE", (w) => `goals/${w.goal.id}`)],
    ["a new step", goals("POST", (w) => `goals/${w.goal.id}/checklist`, { label: "Friday" })],
    [
      "a ticked step",
      goals("PATCH", (w) => `goals/${w.goal.id}/checklist/${w.goal.stepId}`, { isCompleted: true }),
    ],
    ["a removed step", goals("DELETE", (w) => `goals/${w.goal.id}/checklist/${w.goal.stepId}`)],
    [
      "a milestone",
      goals("POST", () => "milestones", { tier: "personal", slug: "personal-lent", title: "Lent" }),
    ],
    ["a journal entry", goals("POST", () => "journal", { title: "Today" })],
    ["an entry's new words", goals("PATCH", (w) => `journal/${w.entry.id}`, { body: "Grace." })],
    ["a new name", direct(appMe, { method: "PATCH", body: { firstName: "Emily" } })],
    ["a new language", direct(appMe, { method: "PATCH", body: { language: "pl" } })],
    ["a setting", direct(appSettings, { method: "PATCH", body: { theme: "dark" } })],
    [
      "the calendar's Church",
      direct(appSettings, { method: "PATCH", body: { church: "maronite" } }),
    ],
    ["the photo removed", direct(appPhotoDelete, { method: "DELETE" })],
    ["a favorite", direct(appFavorite, { method: "PUT" }, { type: "prayer", slug: PRAYER })],
    ["a day's readings", direct(appReading, { method: "PUT", body: {} }, { date: day })],
    ["a prayed day", direct(appPrayerDays, { method: "PATCH", body: { add: [day] } })],
    ["the prayer streak erased", direct(appPrayerDays, { method: "PATCH", body: { clear: true } })],
  ];

  it.each(writes)("%s: the app hears that its login has ended", async (_name, write) => {
    const who = await member();
    const [answer] = await duringDeletion(who, [() => write(who)]);
    expect([answer!.status, answer!.body?.error?.reason]).toEqual([401, "invalid_token"]);
    expect(await leftOf(who.id)).toBe(0);
  });

  it("a new photo: the same, and no picture is left behind", async () => {
    const who = await member();
    const before = await prisma.mediaAsset.count();
    const body = await photo();
    const send = direct(appPhoto, { method: "PUT", body, type: "image/jpeg" });
    const [answer] = await duringDeletion(who, [() => send(who)]);
    expect([answer!.status, answer!.body?.error?.reason]).toEqual([401, "invalid_token"]);
    expect(await leftOf(who.id)).toBe(0);
    expect(await prisma.mediaAsset.count()).toBe(before);
  });

  it("a new password: the same, and not that the old one is wrong", async () => {
    const who = await member();
    const body = { currentPassword: PASSWORD, newPassword: `${PASSWORD}-new` };
    const [answer] = await duringDeletion(who, [() => direct(appPassword, { body })(who)]);
    expect([answer!.status, answer!.body?.error?.reason]).toEqual([401, "invalid_token"]);
    expect(await leftOf(who.id)).toBe(0);
  });

  it("the Agreement: the same, and no acceptance is kept without the account's end on it", async () => {
    const who = await member({ accepts: false });
    const [answer] = await duringDeletion(who, [() => direct(appAccept, { body: accepted })(who)]);
    expect([answer!.status, answer!.body?.error?.reason]).toEqual([401, "invalid_token"]);
    expect(await prisma.agreementAcceptance.count({ where: { userId: who.id } })).toBe(0);
  });

  it("Log out of every device: done, for nobody is logged in any more", async () => {
    const who = await member();
    const [answer] = await duringDeletion(who, [() => direct(appLogoutAll, {})(who)]);
    expect(answer!.status).toBe(204);
  });

  it("a login: the address is nobody's now", async () => {
    const who = await member();
    const body = { email: who.email, password: PASSWORD, device: { platform: "ios" } };
    const [answer] = await duringDeletion(who, [
      async () => {
        const res = await appLogin(request("/api/v1/auth/login", { body }));
        return { status: res.status, body: await res.json() };
      },
    ]);
    expect([answer!.status, answer!.body?.error?.reason]).toEqual([401, "invalid_credentials"]);
    expect(await prisma.appSession.count({ where: { userId: who.id } })).toBe(0);
  });
});

describe("the website's request that meets the deletion of its account", () => {
  const site =
    (
      route: (req: NextRequest, at: never) => Promise<Response>,
      init: Init,
      params: (who: Member) => object = () => ({}),
    ) =>
    (who: Member) => {
      cookieJar = who.browser;
      return route(request("/api", init), at(params(who)) as never);
    };
  const goal = (who: Member) => ({ id: who.goal.id });

  const writes: [string, (who: Member) => Promise<Response>][] = [
    ["a new goal", site(siteGoal, { body: { title: "Fast" } })],
    ["a ready-made goal", site(siteFromTemplate, { body: { templateSlug: "pray-rosary-daily" } })],
    ["a goal's new title", site(siteGoalPatch, { method: "PATCH", body: { title: "Fast" } }, goal)],
    ["a finished goal", site(siteComplete, {}, goal)],
    ["a goal deleted", site(siteGoalDelete, { method: "DELETE" }, goal)],
    ["a new step", site(siteAddStep, { body: { label: "Friday" } }, goal)],
    [
      "a ticked step",
      site(siteStep, { method: "PATCH", body: { isCompleted: true } }, (who) => ({
        id: who.goal.id,
        itemId: who.goal.stepId,
      })),
    ],
    [
      "a milestone",
      site(siteMilestone, { body: { tier: "SPIRITUAL", slug: "lent", title: "Lent" } }),
    ],
    ["a journal entry", site(siteJournal, { body: { title: "Today", body: "Grace." } })],
    [
      "an entry's new words",
      site(siteJournalPatch, { method: "PATCH", body: { body: "Grace." } }, (who) => who.entry),
    ],
    [
      "an entry marked as a favorite",
      site(siteJournalFavorite, { body: { isFavorite: true } }, (who) => who.entry),
    ],
    ["a setting", site(siteProfile, { method: "PATCH", body: { audioVoice: "male" } })],
    ["the photo removed", site(sitePhotoDelete, { method: "DELETE" })],
    ["a favorite", site(sitePrayerSave, { body: { id: PRAYER } })],
    [
      "a new password",
      site(sitePassword, {
        body: {
          currentPassword: PASSWORD,
          newPassword: `${PASSWORD}-new`,
          newPasswordConfirm: `${PASSWORD}-new`,
        },
      }),
    ],
  ];

  it.each(writes)("%s: the page hears that the login has ended", async (_name, write) => {
    const who = await member();
    const [answer] = await duringDeletion(who, [() => write(who)]);
    const body = await answer!.json();
    expect([answer!.status, body.error, body.message]).toEqual([401, "unauthorized", undefined]);
    expect(await leftOf(who.id)).toBe(0);
  });

  it("the Agreement: to the log-in page, and no acceptance is kept", async () => {
    const who = await member({ accepts: false });
    const form = new URLSearchParams({
      [AGREEMENT_VERSION_FIELD]: accepted.version,
      [AGREEMENT_SHA_FIELD]: accepted.sha256,
      [TERMS_FIELD]: "on",
    });
    const [answer] = await duringDeletion(who, [
      () => {
        cookieJar = who.browser;
        return siteAccept(
          new NextRequest("https://etviafidei.com/api/account/agreement", {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: form.toString(),
          }),
        );
      },
    ]);
    expect(answer!.status).toBe(303);
    expect(new URL(answer!.headers.get("location")!).pathname).toBe("/login");
    expect(await prisma.agreementAcceptance.count({ where: { userId: who.id } })).toBe(0);
  });
});

describe("an account deleted twice at once", () => {
  const deletions = (userId: string) =>
    prisma.adminAuditLog.count({
      where: { action: "member.account.deleted", entityId: userId },
    });

  /** Both are held where each has read the account and checked the password. */
  async function heldTogether(who: Member, requests: (() => Promise<Response>)[]) {
    const asked = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${who.id} FOR UPDATE`;
        return { answers: await startedAndWaiting(requests) };
      },
      { timeout: 20_000 },
    );
    return Promise.all(asked.answers);
  }

  it("by an app asking again: both hear that it is deleted, and it is recorded once", async () => {
    const who = await member();
    const press = () =>
      appDelete(
        request("/api/v1/me", {
          method: "DELETE",
          token: who.token,
          body: { currentPassword: PASSWORD },
        }),
      );
    const answers = await heldTogether(who, [press, press]);
    expect(answers.map((a) => a.status)).toEqual([204, 204]);
    expect(await leftOf(who.id)).toBe(0);
    expect(await deletions(who.id)).toBe(1);
  });

  it("by a double press on the website: the same", async () => {
    const who = await member();
    const press = () => {
      cookieJar = who.browser;
      return siteDelete(request("/api/account/delete", { body: { currentPassword: PASSWORD } }));
    };
    const answers = await heldTogether(who, [press, press]);
    expect(await Promise.all(answers.map((a) => a.json()))).toEqual([
      { ok: true, deleted: true },
      { ok: true, deleted: true },
    ]);
    expect(await deletions(who.id)).toBe(1);
  });
});

describe("a goal deleted while its account is", () => {
  it("never waits in a circle with the deletion, whichever came first", async () => {
    for (let round = 0; round < 6; round++) {
      const who = await member();
      const entry = await prisma.journalEntry.create({
        data: { userId: who.id, title: "T", body: "", goalId: who.goal.id },
      });
      const gone = () => prisma.$transaction((tx) => erase(tx, who));
      const goal = () => deleteGoal(who.id, who.goal.id).catch((error: Error) => error.name);
      // Deleting the goal lets go of its journal entry, and deleting the account takes both:
      // with the entry held, each has taken what it takes first and waits for the next.
      const asked = await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "JournalEntry" WHERE "id" = ${entry.id} FOR UPDATE`;
          return {
            answers: await startedAndWaiting<unknown>(
              round % 2 === 0 ? [gone, goal] : [goal, gone],
            ),
          };
        },
        { timeout: 20_000 },
      );
      const answers = await Promise.all(asked.answers);
      const said = answers[round % 2 === 0 ? 1 : 0];
      expect(said === "AccountGoneError" || (said as { ok?: boolean }).ok).toBe(true);
      expect(await leftOf(who.id)).toBe(0);
    }
  });
});

describe("the Agreement, accepted once", () => {
  const records = (userId: string) =>
    prisma.agreementAcceptance.findMany({
      where: { userId },
      orderBy: { acceptedAt: "asc" },
      select: { platform: true, version: true },
    });

  async function phone(userId: string, platform: "ios" | "android") {
    const { tokens } = await createAppSession(userId, { platform });
    return async () => {
      const res = await appAccept(
        request("/api/v1/agreement/accept", { token: tokens.accessToken, body: accepted }),
      );
      return { status: res.status, body: await res.json() };
    };
  }

  it("two presses at the same moment leave one record, and both are told it holds", async () => {
    for (let round = 0; round < 8; round++) {
      const who = await member({ accepts: false });
      const press = await phone(who.id, "ios");
      const answers = await Promise.all([press(), press(), press()]);
      for (const { status, body } of answers) {
        expect([status, body.agreement.required]).toEqual([200, false]);
      }
      expect(await records(who.id)).toEqual([{ platform: "ios", version: AGREEMENT_VERSION }]);
    }
  });

  it("sent again by a phone after another phone's own, it is still on record", async () => {
    const who = await member({ accepts: false });
    const iphone = await phone(who.id, "ios");
    const android = await phone(who.id, "android");
    for (const press of [iphone, iphone, android, iphone]) {
      expect((await press()).body.agreement.required).toBe(false);
    }
    expect((await records(who.id)).map((r) => r.platform)).toEqual(["ios", "android"]);
  });
});
