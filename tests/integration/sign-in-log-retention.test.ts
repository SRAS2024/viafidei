// Integration: how long the log of members' sign-ins is kept (pruneOldSignIns) against a real
// Postgres. The 400 days hold for a member who has accepted the version of the Agreement that
// names them. For everyone else the version before it still holds: a login's details last until
// the member logs out, at most 14 days on the website and 60 in an app.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  pruneOldSignIns,
  SIGN_IN_LOG_AGREED_SINCE,
  type SignInDoor,
  type SignInKind,
} from "@/lib/accounts/sign-ins";
import { prisma } from "@/lib/db/client";

const DOMAIN = "sign-in-log.integration.example";
const NOW = new Date("2027-03-01T12:00:00.000Z");
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

// Agreement records stay behind: a trigger keeps them (migration 0188), and they hold an id alone.
async function cleanUp() {
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
}
beforeEach(cleanUp);
afterAll(cleanUp);

const member = (name: string) =>
  prisma.user.create({
    data: {
      email: `${name}@${DOMAIN}`,
      passwordHash: "not-a-hash",
      firstName: name,
      lastName: "Dawson",
      createdAt: ago(450 * DAY),
    },
  });

const accept = (userId: string, version: string, platform = "web") =>
  prisma.agreementAcceptance.create({
    data: {
      userId,
      version,
      platform,
      method: "test",
      acceptedAt: ago(5 * DAY),
      sha256: "x",
      shownLocale: "en",
      shownSha256: "x",
      locale: "en",
      consents: {},
    },
  });

/** A row of the log; `appVersion` names it in the expectations. */
const logged = (userId: string, name: string, door: SignInDoor, at: Date, kind: SignInKind) =>
  prisma.memberSignIn.create({
    data: { userId, kind, door, at, deviceLabel: "Emma's device", appVersion: name },
  });

/** The login itself, as long as it lasts: a website session, or an app's. */
async function open(userId: string, door: SignInDoor, createdAt: Date, until: Date) {
  const key = `${userId}-${door}-${createdAt.getTime()}`;
  if (door === "website") {
    await prisma.session.create({
      data: { userId, createdAt, tokenHash: `t-${key}`, expiresAt: until },
    });
    return;
  }
  await prisma.appSession.create({
    data: {
      userId,
      platform: door,
      createdAt,
      deviceName: "Emma's device",
      accessTokenHash: `a-${key}`,
      refreshTokenHash: `r-${key}`,
      accessExpiresAt: until,
      refreshExpiresAt: until,
    },
  });
}

const left = async (userId: string) =>
  (await prisma.memberSignIn.findMany({ where: { userId }, orderBy: { at: "asc" } })).map(
    (row) => `${row.appVersion}${row.deviceLabel ? "" : ", no device"}`,
  );

describe("how long a sign-in stays in the log", () => {
  it("is 400 days for a member who has accepted the version that says so", async () => {
    const { id } = await member("emma");
    await accept(id, SIGN_IN_LOG_AGREED_SINCE, "android");
    await logged(id, "sign-up", "website", ago(450 * DAY), "sign-up");
    await logged(id, "401 days ago", "ios", ago(400 * DAY + HOUR), "sign-in");
    await logged(id, "399 days ago", "ios", ago(400 * DAY - HOUR), "sign-in");
    await logged(id, "logged out since", "website", ago(90 * DAY), "sign-in");

    expect(await pruneOldSignIns(NOW)).toBe(1);
    expect(await left(id)).toEqual(["sign-up", "399 days ago", "logged out since"]);
  });

  it("is no longer than the login itself, 14 or 60 days at most, until they accept it", async () => {
    const { id } = await member("marcus");
    await accept(id, "2026-12-12");
    await accept(id, "2026-12-12", "ios");
    const soon = new Date(NOW.getTime() + HOUR);
    const row = async (name: string, door: SignInDoor, at: Date, until?: Date) => {
      await logged(id, name, door, at, "sign-in");
      // The session is made a moment before its row.
      if (until) await open(id, door, new Date(at.getTime() - 2000), until);
    };
    await logged(id, "sign-up", "ios", ago(450 * DAY), "sign-up");
    await row("app, 61 days, in use", "ios", ago(60 * DAY + HOUR), soon);
    await row("app, 59 days, in use", "ios", ago(60 * DAY - HOUR), soon);
    await row("website, 15 days, open", "website", ago(14 * DAY + HOUR), soon);
    await row("website, 13 days, open", "website", ago(14 * DAY - HOUR), soon);
    await row("app, 9 days, run out", "android", ago(9 * DAY), ago(HOUR));
    await row("website, 8 days, run out", "website", ago(8 * DAY), ago(HOUR));
    await row("app, 7 days, logged out", "android", ago(7 * DAY));
    await row("website, yesterday, logged out", "website", ago(DAY));
    // Another door's login of the same minute does not keep a row.
    await open(id, "ios", ago(DAY), soon);
    await row("app, a minute ago", "android", ago(60_000), soon);

    expect(await pruneOldSignIns(NOW)).toBe(6);
    const kept = ["app, 59 days, in use", "website, 13 days, open", "app, a minute ago"];
    expect(await left(id)).toEqual(["sign-up, no device", ...kept]);

    // Once they have accepted it, what is there stays, logged out or not.
    await accept(id, SIGN_IN_LOG_AGREED_SINCE);
    await prisma.session.deleteMany({ where: { userId: id } });
    await prisma.appSession.deleteMany({ where: { userId: id } });
    expect(await pruneOldSignIns(NOW)).toBe(0);
    expect(await left(id)).toEqual(["sign-up, no device", ...kept]);
  });
});
