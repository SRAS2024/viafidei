// Integration: the pages of the console's Accounts area against a real Postgres: who may
// open each, the door in words, every filter with its count, the search that is in no URL,
// the sign-in log by door, kind and day, an account's own page as each role sees it, and what
// each page says when there is nothing.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { randomBytes } from "node:crypto";

import { JSDOM } from "jsdom";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieJar, type FakeCookieJar } from "../helpers/cookies-mock";

vi.hoisted(() => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("options", "-c timezone=UTC");
  process.env.DATABASE_URL = url.toString();
});

let jar: FakeCookieJar = createCookieJar();
vi.mock("next/headers", () => ({ cookies: async () => jar, headers: async () => new Headers() }));

const mail: Mail[] = [];
vi.mock("@/lib/email/resend", async (original) => ({
  ...(await original<object>()),
  isEmailConfigured: () => true,
  sendTransactionalEmail: async (message: Mail) => {
    mail.push(message);
    return { ok: true, delivery: "sent" };
  },
}));
vi.mock("@/lib/admin-worker/request-defender", () => ({
  defendFailedAdminLogin: async () => undefined,
  defendConfirmedBruteForce: async () => undefined,
  defendUnauthorizedMutation: async () => undefined,
}));

import AccountPage from "@/app/admin/accounts/[userId]/page";
import HeldPage from "@/app/admin/accounts/held/page";
import ModerationPage, {
  generateMetadata as moderationTitle,
} from "@/app/admin/accounts/moderation/page";
import AccountsPage, { generateMetadata as accountsTitle } from "@/app/admin/accounts/page";
import SearchPage, { generateMetadata as searchTitle } from "@/app/admin/accounts/search/page";
import SignInsPage, { generateMetadata as signInsTitle } from "@/app/admin/accounts/sign-ins/page";
import AdminUserPage from "@/app/admin/admins/[id]/page";
import MePage from "@/app/admin/me/page";
import Dashboard from "@/app/admin/page";
import UsersPage from "@/app/admin/users/page";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as searchForm } from "@/app/api/admin/accounts/search/route";
import { holdMember, liftMemberHold } from "@/lib/accounts/holds";
import { countMembersByShow, listMembers, type MemberShow } from "@/lib/accounts/members";
import { prisma } from "@/lib/db/client";
import { emailForRisk, riskHash } from "@/lib/give/risk";
import {
  addAdmin,
  ADMIN_PASSWORD,
  clearAdmins,
  nextConnection,
  openPage,
  place,
  post,
  signInToConsole,
  stubOwner,
  type Mail,
} from "./console-helpers";
import { cleanDesk, ticket } from "./support-helpers";

/** A family name nobody else in the database has, so a search finds these members alone. */
const FAMILY = `Quill${randomBytes(4).toString("hex")}`;
const by = { id: "super", name: "Super Admin" };
const NOTE = "Wrote threats to a priest.";

type Query = Record<string, string>;
const asked = (query: Query = {}) => ({ searchParams: Promise.resolve(query) });
/** The page as a reader's browser has it. */
async function open(page: () => Promise<unknown>): Promise<Document> {
  const { html, to } = await openPage(page as Parameters<typeof openPage>[0]);
  if (html === undefined) throw new Error(`sent to ${to}`);
  return new JSDOM(html).window.document;
}
const accounts = (query?: Query) => open(() => AccountsPage(asked(query)));
const signIns = (query?: Query) => open(() => SignInsPage(asked(query)));
const accountOf = (userId: string, query?: Query) =>
  open(() => AccountPage({ params: Promise.resolve({ userId }), ...asked(query) }));

const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, " ").trim();
const rowsOf = (scope: ParentNode, table = "table") =>
  [...(scope.querySelector(table)?.querySelectorAll("tbody tr") ?? [])].map((row) =>
    [...row.children].map(text),
  );
const headings = (page: Document) => [...page.querySelectorAll("h1, h2")].map(text);
const pagesOf = (page: Document) =>
  [...page.querySelectorAll('nav[aria-label="Pages"] > *')].map(text);
/** The heading that takes the focus as the page loads. */
const landing = (page: Document) => text(page.querySelector('h2[tabindex="-1"]'));
const section = (page: Document, heading: string) =>
  [...page.querySelectorAll("section")].find((one) => text(one.querySelector("h2")) === heading)!;

/** Types into the search box and gives back what the results' address carries. */
async function find(q: string, fields: Query = {}): Promise<Query> {
  const to = place(await searchForm(post("/api/admin/accounts/search", { q, ...fields })));
  if (q) expect(to).not.toContain(q);
  return Object.fromEntries(new URL(to, "http://x").searchParams);
}

const MINUTE = 60_000;
const NOW = Date.now();
type Row = { door: string; kind?: string; ago: number; device?: string; version?: string };

async function member(first: string, signInRows: Row[], over: Record<string, unknown> = {}) {
  const user = await prisma.user.create({
    data: {
      email: `${first.toLowerCase()}-${FAMILY.toLowerCase()}@integration.example`,
      passwordHash: "x",
      firstName: first,
      lastName: FAMILY,
      ...over,
    },
  });
  for (const row of signInRows) {
    await prisma.memberSignIn.create({
      data: {
        userId: user.id,
        door: row.door,
        kind: row.kind ?? "sign-in",
        at: new Date(NOW - row.ago * MINUTE),
        deviceLabel: row.device ?? null,
        appVersion: row.version ?? null,
      },
    });
  }
  return user;
}

const signUp = (door: string, ago: number, version?: string): Row => ({
  door,
  ago,
  kind: "sign-up",
  version,
});
let emma: Awaited<ReturnType<typeof member>>;
let web: typeof emma;
let ios: typeof emma;
let android: typeof emma;
let old: typeof emma;

beforeAll(async () => {
  // Made in this order, so the last is the first in the list.
  old = await member("Bruno", [signUp("website", 9_000_000)], {
    createdAt: new Date(NOW - 5 * MINUTE),
    // Used an app so long ago that the log no longer has it.
    firstAppSignInAt: new Date(NOW - 9_000_000 * MINUTE),
  });
  android = await member("Clare", [signUp("android", 40, "1.5.0")], {
    createdAt: new Date(NOW - 4 * MINUTE),
  });
  ios = await member("Dominic", [signUp("ios", 30, "1.5.1")], {
    createdAt: new Date(NOW - 3 * MINUTE),
  });
  web = await member("Agnes", [signUp("website", 20)], { createdAt: new Date(NOW - 2 * MINUTE) });
  emma = await member(
    "Emma",
    [
      signUp("website", 90),
      { door: "ios", ago: 60, device: "Emma’s iPhone", version: "1.5.1" },
      { door: "website", ago: 10, device: "Safari on Mac" },
    ],
    { createdAt: new Date(NOW - MINUTE), language: "tl" },
  );
});
beforeEach(async () => {
  stubOwner();
  nextConnection();
  await clearAdmins();
  await prisma.$executeRaw`TRUNCATE "MemberAction"`;
  await prisma.user.updateMany({ where: { lastName: FAMILY }, data: { heldAt: null } });
  jar = createCookieJar();
  await signInToConsole(mail);
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { lastName: FAMILY } });
  await prisma.donation.deleteMany({ where: { locale: FAMILY } });
  await prisma.$executeRaw`TRUNCATE "MemberAction"`;
  await clearAdmins();
  vi.unstubAllEnvs();
});

describe("All accounts", () => {
  it("says the door in words, in the sign-up, the use and the last sign-in", async () => {
    const page = await accounts(await find(FAMILY, { from: "list" }));
    const rows = rowsOf(page).map((row) => [row[0], row[3], row[4], row[6]]);
    expect(rows).toEqual([
      [`Emma ${FAMILY}`, "Website", "Website and iPhone or iPad app", "Website"],
      [`Agnes ${FAMILY}`, "Website", "Website", "Website"],
      [`Dominic ${FAMILY}`, "iPhone or iPad app", "iPhone or iPad app", "iPhone or iPad app"],
      [`Clare ${FAMILY}`, "Android app", "Android app", "Android app"],
      [`Bruno ${FAMILY}`, "Website", "Website and App", "Website"],
    ]);
    expect(text(page.querySelector("caption"))).toBe(`Found for “${FAMILY}”, the newest first`);
  });

  it.each([
    ["website", ["Agnes"]],
    ["app", ["Dominic", "Clare"]],
    ["both", ["Emma", "Bruno"]],
    ["held", []],
  ] as [MemberShow, string[]][])("filters by %s, and counts what it shows", async (show, names) => {
    const query = await find(FAMILY, { from: "list", show });
    expect(query.show).toBe(show);
    const page = await accounts(query);
    expect(rowsOf(page).map((row) => row[0])).toEqual(names.map((name) => `${name} ${FAMILY}`));
    const tab = page.querySelector('nav [aria-current="page"]');
    expect(text(tab)).toMatch(new RegExp(` ${names.length}$`));
    // The focus lands on what was found, and on no other filter's page after that.
    const label = text(tab)!.replace(/ \d+$/, "");
    expect(landing(page)).toBe(`${label}, found for “${FAMILY}”: ${names.length}`);
    for (const link of page.querySelectorAll('nav[aria-label="Which accounts"] a')) {
      const to = Object.fromEntries(new URL(link.getAttribute("href")!, "http://x").searchParams);
      expect(to.find).toBe(query.find);
      expect(landing(await accounts(to))).toBeUndefined();
    }
    if (names.length === 0)
      expect(text(page.querySelector(".admin__empty"))).toBe("Nobody matches.");
  });

  it("shows fifty at a time, and a page past the last one shows the last", async () => {
    const crowd = `Crowd${randomBytes(4).toString("hex")}`;
    await prisma.user.createMany({
      data: Array.from({ length: 53 }, (_, n) => ({
        email: `${n}-${crowd.toLowerCase()}@integration.example`,
        passwordHash: "x",
        firstName: `Member ${n}`,
        lastName: crowd,
        createdAt: new Date(NOW - n * MINUTE),
      })),
    });
    const query = await find(crowd);
    const first = await open(() => SearchPage(asked(query)));
    expect(rowsOf(first)).toHaveLength(50);
    expect(pagesOf(first)).toEqual(["Page 1 of 2.", "Next page"]);
    const second = await open(() => SearchPage(asked({ ...query, page: "9" })));
    expect(rowsOf(second).map((row) => row[0])).toEqual(
      [50, 51, 52].map((n) => `Member ${n} ${crowd}`),
    );
    expect(pagesOf(second)).toEqual(["Page 2 of 2.", "Previous page"]);
    expect((await searchTitle(asked({ ...query, page: "2" }))).title).toBe(
      "Search results, page 2",
    );
    await prisma.user.deleteMany({ where: { lastName: crowd } });
  });

  it("names its filter in the title, which is what is said as a link moves to it", async () => {
    expect((await accountsTitle(asked())).title).toBe("All accounts");
    expect((await accountsTitle(asked({ show: "app", page: "3" }))).title).toBe("App only, page 3");
    expect((await accountsTitle(asked({ show: "nonsense" }))).title).toBe("All accounts");
  });

  it("counts every member and no admin", async () => {
    const before = await countMembersByShow(null);
    const admin = await prisma.user.create({
      data: {
        email: `admin-${FAMILY.toLowerCase()}@integration.example`,
        passwordHash: "x",
        firstName: "Old",
        lastName: FAMILY,
        role: "ADMIN",
      },
    });
    expect(await countMembersByShow(null)).toEqual(before);
    expect(before.website + before.app + before.both).toBeLessThanOrEqual(before.all);
    expect(
      (
        await openPage(() =>
          AccountPage({
            params: Promise.resolve({ userId: admin.id }),
            ...asked(),
          }),
        )
      ).to,
    ).toBe("404");
    await prisma.user.delete({ where: { id: admin.id } });
  });
});

describe("Search", () => {
  it("finds by both names in any order, by part of the address, and by the ID", async () => {
    const names = async (words: string) =>
      (await listMembers({ show: "all", words, page: 1 })).rows.map((row) => row.name);
    expect(await names(`emma ${FAMILY.toLowerCase()}`)).toEqual([`Emma ${FAMILY}`]);
    expect(await names(`${FAMILY} Emma`)).toEqual([`Emma ${FAMILY}`]);
    expect(await names(`clare-${FAMILY.toLowerCase()}@`)).toEqual([`Clare ${FAMILY}`]);
    expect(await names(emma.id)).toEqual([`Emma ${FAMILY}`]);
    // Wildcards are letters like any other.
    expect(await names(`%${FAMILY}`)).toEqual([]);
    expect(await names(`${FAMILY}_`)).toEqual([]);
  });

  it("shows nobody before a search, says how many it found, and says when nobody matches", async () => {
    const blank = await open(() => SearchPage(asked()));
    expect(headings(blank)).toEqual(["Search"]);
    expect(blank.querySelector("table")).toBeNull();
    expect(blank.querySelector("label[for=accounts-search]")?.textContent).toBe(
      "Name, email address or account ID",
    );

    const found = await open(async () => SearchPage(asked(await find(`Emma ${FAMILY}`))));
    expect(landing(found)).toBe(`Found for “Emma ${FAMILY}”: 1`);
    const none = await open(async () => SearchPage(asked(await find("Nobody at all"))));
    expect(landing(none)).toBe("Found for “Nobody at all”: 0");
    expect(text(none.querySelector(".admin__empty"))).toBe("Nobody matches.");
  });

  it("asks for more than one letter, and says so when a search can no longer be read", async () => {
    const short = await find("%");
    expect(short).toEqual({ problem: "search" });
    const page = await open(() => SearchPage(asked(short)));
    expect(text(page.querySelector(".admin__error"))).toMatch(/^Type at least two letters/);
    const lost = await open(() => SearchPage(asked({ find: "not-a-token" })));
    expect(text(lost.querySelector(".admin__error"))).toMatch(/^That search can no longer be read/);
    // The empty box on the list shows everybody again.
    expect(await find("", { from: "list", show: "app" })).toEqual({ show: "app" });
  });
});

describe("Sign-ins", () => {
  const mine = (query: Query = {}) => signIns({ account: emma.id, ...query });

  it("lists the newest first with the door, the device and the app's version", async () => {
    const page = await mine();
    expect(rowsOf(page).map((row) => row.slice(1))).toEqual([
      [`Emma ${FAMILY}${emma.email}`, "Sign-in", "Website", "Safari on Mac", "None"],
      [`Emma ${FAMILY}${emma.email}`, "Sign-in", "iPhone or iPad app", "Emma’s iPhone", "1.5.1"],
      [`Emma ${FAMILY}${emma.email}`, "Sign-up", "Website", "Not known", "None"],
    ]);
    expect(page.body.textContent).toContain(`Only those of Emma ${FAMILY}.`);
  });

  it.each([
    [{ door: "website" }, 2],
    [{ door: "ios" }, 1],
    [{ door: "android" }, 0],
    [{ door: "app" }, 1],
    [{ kind: "sign-up" }, 1],
    [{ kind: "sign-in" }, 2],
    [{ door: "website", kind: "sign-in" }, 1],
    [{ door: "constructor", kind: "nonsense" }, 3],
  ])("filters by %j", async (query, count) => {
    const page = await mine(query);
    expect(rowsOf(page)).toHaveLength(count);
    expect(headings(page)[1]).toMatch(new RegExp(`: ${count}$`));
    if (count === 0) expect(text(page.querySelector(".admin__empty"))).toBe("Nothing matches.");
    const chosen = page.querySelector<HTMLOptionElement>("#sign-ins-door option[selected]");
    expect(chosen?.value).toBe("door" in query && query.door !== "constructor" ? query.door : "");
  });

  it("filters by days in the reader's own zone", async () => {
    await prisma.memberSignIn.create({
      // Half past eight in the evening of the 10th in Denver, the 11th in UTC.
      data: {
        userId: ios.id,
        door: "ios",
        kind: "sign-in",
        at: new Date("2026-11-11T03:30:00Z"),
      },
    });
    const on = async (from: string, to: string, zone?: string) =>
      rowsOf(await signIns({ account: ios.id, from, to, ...(zone ? { zone } : {}) })).length;
    expect(await on("2026-11-10", "2026-11-10", "America/Denver")).toBe(1);
    expect(await on("2026-11-11", "2026-11-11", "America/Denver")).toBe(0);
    expect(await on("2026-11-10", "2026-11-10")).toBe(0);
    expect(await on("2026-11-11", "2026-11-11", "Nowhere/None")).toBe(1);
    const backwards = await signIns({ from: "2026-11-12", to: "2026-11-10" });
    expect(text(backwards.querySelector(".admin__error"))).toBe(
      "The last day is before the first day.",
    );
    expect(backwards.querySelector("table")).toBeNull();
    expect((await signInsTitle(asked({ door: "app", kind: "sign-in", page: "2" }))).title).toBe(
      "Sign-ins, Either app, page 2",
    );
  });

  it("keeps every filter on the way to the next page", async () => {
    await prisma.memberSignIn.createMany({
      data: Array.from({ length: 60 }, (_, n) => ({
        userId: web.id,
        door: "website",
        kind: "sign-in",
        at: new Date(NOW - (100 + n) * MINUTE),
      })),
    });
    const query = { account: web.id, door: "website", kind: "sign-in", from: "2020-01-01" };
    const page = await signIns(query);
    const next = page.querySelector('nav[aria-label="Pages"] a')!.getAttribute("href")!;
    const params = Object.fromEntries(new URL(next, "http://x").searchParams);
    expect(params).toEqual({ ...query, zone: "UTC", page: "2", fresh: "1" });
    const second = await signIns(params);
    expect(rowsOf(second)).toHaveLength(10);
    expect(landing(second)).toBe("Found: 60");
  });
});

describe("one account's page", () => {
  const gift = (over: Record<string, unknown> = {}) =>
    prisma.donation.create({
      data: {
        id: randomBytes(16).toString("hex"),
        status: "succeeded",
        giftCents: 2500,
        feeCents: 0,
        totalCents: 2500,
        coverFee: false,
        method: "apple_pay",
        locale: FAMILY,
        ipHash: "x",
        networkHash: "x",
        deviceHash: "x",
        emailHash: riskHash("email", emailForRisk(emma.email)),
        succeededAt: new Date(NOW),
        ...over,
      },
    });

  it("shows the Super Admin all of it, under headings", async () => {
    await cleanDesk();
    const given = await gift({ refundedCents: 1000 });
    await gift({ status: "failed" });
    await gift({ emailHash: riskHash("email", emailForRisk("somebody@else.example")) });
    const filed = await ticket({ memberId: emma.id, subject: "My saved prayers" });
    await prisma.agreementAcceptance.create({
      data: {
        userId: emma.id,
        version: "2026-12-04",
        sha256: "x",
        shownLocale: "tl",
        shownSha256: "x",
        locale: "tl",
        consents: {},
        method: "app-signin",
        platform: "ios",
        appVersion: "1.5.1",
      },
    });
    const page = await accountOf(emma.id);
    expect(headings(page)).toEqual([
      `Emma ${FAMILY}`,
      "Open sessions: 0",
      "Sign-ups and sign-ins: 3",
      "Agreements accepted",
      "Support tickets",
      "Donations",
      "Notes, and what admins did",
      "Password reset link",
      "Put on hold",
      "Delete account",
    ]);
    const facts = Object.fromEntries(
      [...page.querySelectorAll("dl.admin__facts > div")].map((one) => [
        text(one.querySelector("dt")),
        text(one.querySelector("dd")),
      ]),
    );
    expect(facts).toMatchObject({
      Email: `${emma.email}Not confirmed`,
      "Signed up on": "Website",
      Uses: "Website and iPhone or iPad app",
      Language: "Filipino",
      "Account ID": emma.id,
    });
    expect(rowsOf(section(page, "Agreements accepted"))[0]!.filter((_, n) => n !== 1)).toEqual([
      "2026-12-04",
      "iPhone or iPad app",
      "1.5.1",
      "Filipino",
    ]);
    const tickets = section(page, "Support tickets");
    expect(rowsOf(tickets)[0]!.slice(1, 3)).toEqual(["My saved prayers", "Active"]);
    expect(tickets.querySelector("tbody a")!.getAttribute("aria-label")).toMatch(
      /^Ticket V\d+: My saved prayers$/,
    );
    expect(filed.memberId).toBe(emma.id);
    const gifts = section(page, "Donations");
    expect(rowsOf(gifts).map((row) => row.slice(1))).toEqual([
      ["$25.00", "$25.00", "$10.00", "Apple Pay"],
    ]);
    expect(gifts.querySelector("tbody a")!.getAttribute("href")).toBe(
      `/admin/finance/donations/${given.id}`,
    );
    // Nothing the member keeps is named, and no secret is anywhere on it.
    expect(page.body.textContent).not.toMatch(/passwordHash|tokenHash/);
  });

  it("says what is not there, for an account nothing has happened to", async () => {
    const page = await accountOf(web.id);
    const empty = (heading: string) => text(section(page, heading).querySelector(".admin__empty"));
    expect(empty("Open sessions: 0")).toBe(
      "Not signed in anywhere, on the website or in the apps.",
    );
    expect(empty("Agreements accepted")).toBe("No version of the Agreement accepted.");
    expect(empty("Support tickets")).toBe("No support tickets.");
    expect(empty("Donations")).toMatch(/^None with this email address\./);
    expect(empty("Notes, and what admins did")).toBe("Nothing has been done to this account.");
    // More sign-ins than the page shows: the rest are one link away.
    expect(section(page, "Sign-ups and sign-ins: 61").querySelectorAll("tbody tr")).toHaveLength(
      50,
    );
    expect(
      page.querySelector(`a[href="/admin/accounts/sign-ins?account=${web.id}"]`)?.textContent,
    ).toBe("Show all of them");
    expect(
      (
        await openPage(() =>
          AccountPage({
            params: Promise.resolve({ userId: "nobody" }),
            ...asked(),
          }),
        )
      ).to,
    ).toBe("404");
  });

  it("shows a Support Admin no money, no agreement record and no way to delete", async () => {
    const support = await addAdmin(mail, "SUPPORT");
    jar = createCookieJar();
    await signInToConsole(mail, support, ADMIN_PASSWORD);
    const page = await accountOf(emma.id);
    expect(headings(page)).not.toContain("Donations");
    expect(headings(page)).not.toContain("Agreements accepted");
    expect(page.body.textContent).not.toContain("$");
    const last = section(page, "Delete account");
    expect(last.querySelector("form")).toBeNull();
    expect(text(last.querySelector("p"))).toBe(
      "The Support Admin role does not include deleting accounts. Ask the Super Admin if you need it.",
    );
    expect(section(page, "Put on hold").querySelector("form")).not.toBeNull();
  });

  it("of a held account says who held it, when and why, and offers the lift", async () => {
    await holdMember({ userId: emma.id, reason: "harassment", note: NOTE, by });
    const page = await accountOf(emma.id, { done: "held" });
    expect(text(page.querySelector("h1"))).toBe(`Emma ${FAMILY} On hold`);
    expect(text(page.querySelector(".admin__notice"))).toMatch(/^On hold\. They are signed out/);
    const held = section(page, "On hold");
    expect(text(held.querySelector("p"))).toMatch(
      /^Held since .+ by Super Admin\. Harassment or threats\.$/,
    );
    expect(text(held.querySelector(".admin__note"))).toBe(NOTE);
    expect(held.querySelector("form")!.getAttribute("action")).toBe(
      `/api/admin/accounts/${emma.id}/lift`,
    );
    expect(headings(page)).not.toContain("Put on hold");
    expect(section(page, "Password reset link").querySelector("form")).toBeNull();
    const refused = await accountOf(emma.id, { problem: "note", at: "lift" });
    const note = refused.querySelector(`#lift-${emma.id}-note`)!;
    const why = refused.getElementById(note.getAttribute("aria-describedby")!);
    expect(text(why)).toBe("Write why, in at least 10 characters.");
    expect(refused.querySelectorAll(".admin__notice")).toHaveLength(1);
  });
});

describe("Held accounts and the Moderation log", () => {
  it("say so when nothing is held, lifted or recorded", async () => {
    const held = await open(() => HeldPage(asked()));
    // Said once, in its own place, and not over the page as well.
    expect(held.querySelector(".admin__lede")).toBeNull();
    expect([...held.querySelectorAll(".admin__empty")].map(text)).toEqual([
      "No account is on hold.",
      "No hold has been lifted.",
    ]);
    const log = await open(() => ModerationPage(asked({ kind: "held" })));
    expect(headings(log)).toEqual(["Moderation log", "Everything: 0"]);
    expect(text(log.querySelector(".admin__empty"))).toBe("Nothing recorded.");
    expect(log.querySelector("nav")).toBeNull();
  });

  it("list who held, lifted and deleted whom, when and why", async () => {
    const gone = await member("Felix", []);
    await holdMember({ userId: ios.id, reason: "spam", note: "Sent adverts to parishes.", by });
    await holdMember({ userId: emma.id, reason: "harassment", note: NOTE, by });
    await holdMember({ userId: gone.id, reason: "other", note: "Not sure what this is.", by });
    await liftMemberHold({ userId: gone.id, note: "It was a mistake of ours.", by });
    await prisma.user.delete({ where: { id: gone.id } });

    const held = await open(() => HeldPage(asked()));
    expect(text(held.querySelector(".admin__lede"))).toBe("2 on hold, the one held longest first.");
    expect([...held.querySelectorAll("article h3")].map(text)).toEqual([
      `Dominic ${FAMILY} On hold`,
      `Emma ${FAMILY} On hold`,
    ]);
    expect(text(held.querySelector("article"))).toContain("Sent adverts to parishes.");
    expect(held.querySelectorAll("article form")).toHaveLength(2);
    expect(rowsOf(section(held, "Lifted")).map((row) => row.slice(1))).toEqual([
      ["Super Admin", "Hold lifted", `A deleted account${gone.id}`, "It was a mistake of ours."],
    ]);
    const refused = await open(() => HeldPage(asked({ problem: "note", account: emma.id })));
    const message = refused.querySelectorAll(".admin__notice");
    expect(message).toHaveLength(1);
    expect(text(message[0]!.closest("article")!.querySelector("h3"))).toBe(
      `Emma ${FAMILY} On hold`,
    );

    const log = await open(() => ModerationPage(asked()));
    expect(rowsOf(log).map((row) => [row[2], row[3]])).toEqual([
      ["Hold lifted", `A deleted account${gone.id}`],
      ["Put on hold", `A deleted account${gone.id}`],
      ["Put on hold", `Emma ${FAMILY}`],
      ["Put on hold", `Dominic ${FAMILY}`],
    ]);
    expect([...log.querySelectorAll('nav[aria-label="Action kind"] a')].map(text)).toEqual([
      "Everything",
      "Put on hold",
      "Hold lifted",
    ]);
    const lifted = await open(() => ModerationPage(asked({ kind: "lifted" })));
    expect(rowsOf(lifted)).toHaveLength(1);
    expect((await moderationTitle(asked({ kind: "lifted" }))).title).toBe(
      "Moderation log, Hold lifted",
    );
    // Read only: there is nothing on it to press.
    expect(log.querySelector("form, button")).toBeNull();
  });
});

describe("the Dashboard", () => {
  it("counts the members, and those on hold, and leads to each", async () => {
    await holdMember({ userId: emma.id, reason: "harassment", note: NOTE, by });
    const { all, held } = await countMembersByShow(null);
    const page = await open(() => Dashboard());
    const tile = (label: string) => {
      const one = [...page.querySelectorAll("a.admin__stat")].find(
        (link) => text(link.querySelector(".admin__stat-label")) === label,
      )!;
      return [text(one.querySelector(".admin__stat-value")), one.getAttribute("href")];
    };
    expect(tile("Accounts")).toEqual([all.toLocaleString("en-US"), "/admin/accounts"]);
    expect(tile("Held accounts")).toEqual([held.toLocaleString("en-US"), "/admin/accounts/held"]);
  });
});

describe("who may open the pages", () => {
  const pages: [string, () => Promise<unknown>][] = [
    ["All accounts", () => AccountsPage(asked())],
    [
      "one account",
      () => AccountPage({ params: Promise.resolve({ userId: emma.id }), ...asked() }),
    ],
    ["Search", () => SearchPage(asked())],
    ["Sign-ins", () => SignInsPage(asked())],
    ["Held accounts", () => HeldPage(asked())],
    ["Moderation log", () => ModerationPage(asked())],
  ];
  const visit = (page: () => Promise<unknown>) => openPage(page as Parameters<typeof openPage>[0]);

  it("nobody who is not signed in", async () => {
    jar = createCookieJar();
    for (const [name, page] of [...pages, ["the older address", () => UsersPage()] as const]) {
      expect((await visit(page)).to, name).toBe("/admin/login");
    }
  });

  it.each(["ADMIN", "SUPPORT"] as const)("each of them for the role %s", async (role) => {
    const email = await addAdmin(mail, role);
    jar = createCookieJar();
    await signInToConsole(mail, email, ADMIN_PASSWORD);
    for (const [name, page] of pages) {
      expect((await visit(page)).html, name).toContain("<h1");
    }
    expect((await visit(() => UsersPage())).to).toBe("/admin/accounts");
  });

  it("the Sign-in history of an admin to that admin, and to the Super Admin on their page", async () => {
    const email = await addAdmin(mail, "SUPPORT");
    const owner = jar;
    jar = createCookieJar();
    await login(
      post("/api/admin/login", { email: email.toUpperCase(), password: "wrong password" }),
    );
    await signInToConsole(mail, email, ADMIN_PASSWORD);
    const tries = [
      "Signed in",
      "Password accepted, code asked for",
      "Refused: wrong password or address",
    ];
    const history = (page: Document) =>
      rowsOf(page, '[aria-labelledby="sign-in-history"] table').map((row) => row[1]);
    expect(history(await open(() => MePage(asked())))).toEqual(tries);
    const { id } = await prisma.adminUser.findFirstOrThrow({ where: { email } });
    jar = owner;
    const params = { params: Promise.resolve({ id }), ...asked() };
    expect(history(await open(() => AdminUserPage(params)))).toEqual(tries);
  });
});
