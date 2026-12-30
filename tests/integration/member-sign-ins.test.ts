// Integration: the log of members' sign-ins (migration 0201, src/lib/accounts/sign-ins.ts)
// against a real Postgres: what the migration works out for the accounts there already, that
// running it again adds nothing, that an app's login is written down and its token refresh is
// not, and that an account takes its rows with it.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { readFileSync } from "node:fs";

import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import {
  doorsForMembers,
  doorsInWords,
  listMemberSignIns,
  pruneOldSignIns,
  SIGN_IN_LOG_AGREEMENT,
} from "@/lib/accounts/sign-ins";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db/client";
import { showAppBadges } from "@/lib/email/app-badges";

const DOMAIN = "sign-ins.integration.example";
const PASSWORD = "Correct-horse-battery-9";
/** The statements that fill the table in, as the file has them. */
const BACKFILL =
  readFileSync("prisma/migrations/0201_member_sign_ins/migration.sql", "utf8")
    .replace(/^--.*$/gm, "")
    .match(/^(INSERT INTO|UPDATE)[\s\S]*?;/gm) ?? [];

const minutes = (at: Date, n: number) => new Date(at.getTime() + n * 60_000);
const MADE = new Date("2026-12-01T08:00:00.000Z");

// Agreement records stay behind: a trigger keeps them (migration 0188), and they hold an id alone.
async function cleanUp() {
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
}
beforeEach(cleanUp);
afterAll(cleanUp);

const member = (name: string, passwordHash = "not-a-hash") =>
  prisma.user.create({
    data: {
      email: `${name}@${DOMAIN}`,
      passwordHash,
      firstName: name,
      lastName: "Dawson",
      createdAt: MADE,
    },
  });

const accepted = (
  userId: string,
  method: string,
  platform: string,
  acceptedAt: Date,
  version = "2026-12-12",
) =>
  prisma.agreementAcceptance.create({
    data: {
      userId,
      method,
      platform,
      acceptedAt,
      version,
      sha256: "x",
      shownLocale: "en",
      shownSha256: "x",
      locale: "en",
      consents: {},
      appVersion: platform === "web" ? null : "1.5.1",
    },
  });

const webSession = (userId: string, createdAt: Date, expiresAt = minutes(createdAt, 20_000)) =>
  prisma.session.create({
    data: {
      userId,
      createdAt,
      tokenHash: `t-${userId}-${createdAt.getTime()}`,
      expiresAt,
      deviceLabel: "Safari on Mac",
    },
  });

const appSession = (
  userId: string,
  platform: string,
  createdAt: Date,
  refreshExpiresAt = minutes(createdAt, 20_000),
) =>
  prisma.appSession.create({
    data: {
      userId,
      platform,
      createdAt,
      deviceName: "Emma's phone",
      accessTokenHash: `a-${userId}-${createdAt.getTime()}`,
      refreshTokenHash: `r-${userId}-${createdAt.getTime()}`,
      accessExpiresAt: minutes(createdAt, 60),
      refreshExpiresAt,
    },
  });

const logOf = async (userId: string) =>
  (await prisma.memberSignIn.findMany({ where: { userId }, orderBy: { at: "asc" } })).map((r) => [
    r.kind,
    r.door,
    r.at.getTime(),
    r.deviceLabel,
    r.appVersion,
  ]);

async function backfill() {
  for (const statement of BACKFILL) await prisma.$executeRawUnsafe(statement);
}

describe("what migration 0201 knows of the sign-ins before it", () => {
  it("reads the sign-up, the open sign-ins and the acceptances, once each", async () => {
    expect(BACKFILL).toHaveLength(5);

    const web = await member("web");
    await accepted(web.id, "web-signup", "web", MADE);
    await webSession(web.id, minutes(MADE, 0.1));
    await webSession(web.id, minutes(MADE, 600));

    const app = await member("app");
    await accepted(app.id, "app-signup", "ios", MADE);
    await appSession(app.id, "ios", minutes(MADE, 0.1));

    // Signed up on the website, then in on Android, and logged out of it since.
    const both = await member("both");
    await accepted(both.id, "app-signin", "android", minutes(MADE, 60));

    // Accepted a new Agreement days after signing in: no second sign-in.
    const later = await member("later");
    await accepted(later.id, "web-signin", "web", minutes(MADE, 5000));

    await backfill();
    await backfill();

    const at = MADE.getTime();
    expect(await logOf(web.id)).toEqual([
      ["sign-up", "website", at, "Safari on Mac", null],
      ["sign-in", "website", minutes(MADE, 600).getTime(), "Safari on Mac", null],
    ]);
    expect(await logOf(app.id)).toEqual([["sign-up", "ios", at, "Emma's phone", "1.5.1"]]);
    expect(await logOf(both.id)).toEqual([
      ["sign-up", "website", at, null, null],
      ["sign-in", "android", minutes(MADE, 60).getTime(), null, "1.5.1"],
    ]);
    expect(await logOf(later.id)).toEqual([["sign-up", "website", at, null, null]]);

    const first = async (id: string) =>
      (await prisma.user.findUniqueOrThrow({ where: { id } })).firstAppSignInAt;
    expect(await first(web.id)).toBeNull();
    expect(await first(app.id)).toEqual(MADE);
    expect(await first(both.id)).toEqual(minutes(MADE, 60));

    const doors = await doorsForMembers([web.id, app.id, both.id]);
    expect([...doors.values()].map(doorsInWords)).toEqual(["Website", "App", "Website and App"]);
    expect(await showAppBadges({ userId: web.id })).toBe(true);
    expect(await showAppBadges({ email: both.email.toUpperCase() })).toBe(false);
  });
});

describe("from then on", () => {
  const post = (path: string, body: unknown) =>
    new NextRequest(`https://etviafidei.com/api/v1/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("an app's login is a row and its token refresh is not; both go with the account", async () => {
    const user = await member("emma", await hashPassword(PASSWORD));
    const answer = await login(
      post("login", {
        email: user.email,
        password: PASSWORD,
        device: { name: "Emma's iPhone", platform: "ios", appVersion: "1.5.1" },
      }),
      { params: Promise.resolve({}) } as never,
    );
    expect(answer.status).toBe(200);
    const { tokens } = await answer.json();
    const renewed = await refresh(post("refresh", { refreshToken: tokens.refreshToken }), {
      params: Promise.resolve({}),
    } as never);
    expect(renewed.status).toBe(200);

    const { rows, total } = await listMemberSignIns({ userId: user.id, door: "app" });
    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({
      kind: "sign-in",
      door: "ios",
      deviceLabel: "Emma's iPhone",
      appVersion: "1.5.1",
      member: { email: user.email },
    });
    expect(await showAppBadges({ userId: user.id })).toBe(false);

    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.memberSignIn.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("how long a sign-in is kept", () => {
  it("a member's history begins when they accept the version that says so; before that, a sign-in ends with its login", async () => {
    const now = new Date("2027-02-01T03:00:00.000Z");
    const [agreed, earlier] = [await member("agreed"), await member("earlier")];
    await accepted(agreed.id, "web-signin", "web", MADE, SIGN_IN_LOG_AGREEMENT);
    await accepted(earlier.id, "web-signup", "web", MADE);
    const day = (n: number) => minutes(now, -n * 24 * 60);
    // An hour either way: a clock read in another time zone would be hours out.
    const [open, runOut] = [minutes(now, 60), minutes(now, -60)];
    const row = (userId: string, door: string, at: Date, kind = "sign-in") =>
      prisma.memberSignIn.create({ data: { userId, door, at, kind, deviceLabel: "A device" } });
    // Accepted: kept for 400 days, logged out or not.
    await row(agreed.id, "website", MADE, "sign-up");
    await row(agreed.id, "website", day(399));
    await row(agreed.id, "ios", day(401));
    // Not accepted: a website login and an iPhone in use since long ago are still open.
    await row(earlier.id, "website", MADE, "sign-up");
    await row(earlier.id, "website", day(13));
    await webSession(earlier.id, day(13), open);
    await row(earlier.id, "ios", day(90));
    await appSession(earlier.id, "ios", day(90), open);
    // One of each has run out, and another website login was logged out of.
    await row(earlier.id, "website", day(14));
    await webSession(earlier.id, day(14), runOut);
    await row(earlier.id, "android", day(61));
    await appSession(earlier.id, "android", day(61), runOut);
    await row(earlier.id, "website", day(5));
    // A login of the same moment at another door does not keep this one.
    await row(earlier.id, "android", day(2));
    await appSession(earlier.id, "ios", day(2), open);
    const kept = async (userId: string) =>
      (await prisma.memberSignIn.findMany({ where: { userId } }))
        .map((entry) => `${entry.kind} ${entry.door}${entry.deviceLabel ? "" : ", no device"}`)
        .sort();

    expect(await pruneOldSignIns(now)).toBe(5);
    expect(await kept(agreed.id)).toEqual(["sign-in website", "sign-up website"]);
    expect(await kept(earlier.id)).toEqual([
      "sign-in ios",
      "sign-in website",
      "sign-up website, no device",
    ]);

    // Logged out of the website: its sign-in goes with it, the sign-up stays with the account.
    await prisma.session.deleteMany({ where: { userId: earlier.id } });
    expect(await pruneOldSignIns(now)).toBe(1);
    expect(await kept(earlier.id)).toEqual(["sign-in ios", "sign-up website, no device"]);

    // And once they accept, what they do from then on is kept like anybody's.
    await accepted(earlier.id, "app-signin", "ios", now, SIGN_IN_LOG_AGREEMENT);
    await prisma.appSession.deleteMany({ where: { userId: earlier.id } });
    expect(await pruneOldSignIns(now)).toBe(0);
    expect(await kept(earlier.id)).toEqual(["sign-in ios", "sign-up website, no device"]);
  });
});
