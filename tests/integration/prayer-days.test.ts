// Integration: the days a member prayed (docs/api-v1.md §7.10) against a real Postgres:
// the DATE column keeping the date exactly as sent, changes that cross each other or the
// account's deletion, the migration run again, and the daily sweep, which deletes a streak
// whole once its last day is more than 60 days ago and keeps a running one however long it
// is. Runs under VITEST_INTEGRATION=1 on the isolated test database.

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, PATCH } from "@/app/api/v1/me/prayer-days/route";
import { createAppSession } from "@/lib/auth/app-session";
import { prisma } from "@/lib/db/client";
import { AccountGoneError } from "@/lib/db/member";
import { changePrayerDays, listPrayerDays, pruneEndedPrayerStreaks } from "@/lib/data/prayer-days";
import { runRetentionSweep } from "@/lib/data/retention";
import { prepareAgreementAcceptance, recordAgreementAcceptance } from "@/lib/legal/acceptance";
import { AGREEMENT_VERSION, englishAgreement } from "@/lib/legal/agreement";

const PREFIX = `int-prayer-days-${randomBytes(3).toString("hex")}`;
const DAY_MS = 24 * 60 * 60 * 1000;

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

let made = 0;
async function member(): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}-${made++}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
  return user.id;
}

async function members(count: number): Promise<string[]> {
  const from = made;
  made += count;
  await prisma.user.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      id: `${PREFIX}-m${from + i}`,
      email: `${PREFIX}-${from + i}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    })),
  });
  return Array.from({ length: count }, (_, i) => `${PREFIX}-m${from + i}`);
}

/** The dates a member has, as Postgres itself writes them, oldest first. */
async function stored(userId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ d: string }>>`
    SELECT "date"::text AS d FROM "UserPrayerDay" WHERE "userId" = ${userId} ORDER BY "date"`;
  return rows.map((row) => row.d);
}

afterEach(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
});

describe("changing the days", () => {
  it("keeps the dates exactly as sent, once each, newest first", async () => {
    const id = await member();
    const answer = await changePrayerDays(id, {
      clear: false,
      remove: [],
      add: [day("2026-11-01"), day("2026-12-11"), day("2026-12-31"), day("2024-02-29")],
    });
    // The database's own zone (the Mac's is America/Denver) moves no date.
    expect(await stored(id)).toEqual(["2024-02-29", "2026-11-01", "2026-12-11", "2026-12-31"]);
    expect(answer).toEqual(["2026-12-31", "2026-12-11", "2026-11-01", "2024-02-29"]);
    expect(await listPrayerDays(id)).toEqual(answer);
    // Sent again, nothing changes.
    expect(
      await changePrayerDays(id, { clear: false, remove: [], add: [day("2026-12-11")] }),
    ).toEqual(answer);
  });

  it("clears, then removes, then adds, and touches no other member", async () => {
    const [emma, marcus] = [await member(), await member()];
    const days = ["2026-12-08", "2026-12-09", "2026-12-10"].map(day);
    await changePrayerDays(emma, { clear: false, remove: [], add: days });
    await changePrayerDays(marcus, { clear: false, remove: [], add: days });

    expect(
      await changePrayerDays(emma, {
        clear: false,
        remove: [day("2026-12-09"), day("2026-01-01")],
        add: [],
      }),
    ).toEqual(["2026-12-10", "2026-12-08"]);
    expect(
      await changePrayerDays(emma, {
        clear: true,
        remove: [day("2026-12-11")],
        add: [day("2026-12-11")],
      }),
    ).toEqual(["2026-12-11"]);
    expect(await changePrayerDays(emma, { clear: true, remove: [], add: [] })).toEqual([]);
    expect(await changePrayerDays(emma, { clear: true, remove: [], add: [] })).toEqual([]);
    expect(await stored(marcus)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]);
  });

  it("takes 400 dates to remove and 400 to add at once", async () => {
    const id = await member();
    const span = (first: string) =>
      Array.from({ length: 400 }, (_, i) => new Date(day(first).getTime() + i * DAY_MS));
    await changePrayerDays(id, { clear: false, remove: [], add: span("2025-01-01") });
    const after = await changePrayerDays(id, {
      clear: false,
      remove: span("2025-01-01"),
      add: span("2025-11-07"),
    });
    expect(after).toHaveLength(400);
    expect(after!.at(-1)).toBe("2025-11-07");
    expect(after![0]).toBe("2026-12-11");
  });

  it("lets two phones send at once: both are kept, and the later answer has both", async () => {
    const id = await member();
    for (let i = 0; i < 10; i += 1) {
      const [a, b] = [day(`2026-11-${10 + i}`), day(`2026-10-${10 + i}`)];
      const answers = await Promise.all([
        changePrayerDays(id, { clear: false, remove: [], add: [a] }),
        changePrayerDays(id, { clear: false, remove: [], add: [b] }),
      ]);
      const both = (days: string[]) => days.includes(iso(a)) && days.includes(iso(b));
      expect(answers.some(both)).toBe(true);
      expect(both(await listPrayerDays(id))).toBe(true);
    }
    expect(await stored(id)).toHaveLength(20);
  });

  it("crosses the account's deletion: saved in time or refused, and nothing is left behind", async () => {
    for (let i = 0; i < 15; i += 1) {
      const id = await member();
      await changePrayerDays(id, { clear: false, remove: [], add: [day("2026-12-10")] });
      const [answer] = await Promise.all([
        changePrayerDays(id, {
          clear: false,
          remove: [day("2026-12-10")],
          add: [day("2026-12-11")],
        }).catch((error: unknown) => error),
        prisma.user.delete({ where: { id } }),
      ]);
      // Saved in time (and gone with the account since), or told that there is no account.
      if (!(answer instanceof AccountGoneError)) expect(answer).toEqual(["2026-12-11"]);
      expect(await stored(id)).toEqual([]);
      await expect(
        changePrayerDays(id, { clear: true, remove: [], add: [] }),
      ).rejects.toBeInstanceOf(AccountGoneError);
    }
  });

  it("goes with the account, and with no other", async () => {
    const [gone, stays] = [await member(), await member()];
    for (const id of [gone, stays]) {
      await changePrayerDays(id, { clear: false, remove: [], add: [day("2026-12-11")] });
    }
    await prisma.user.delete({ where: { id: gone } });
    expect(await stored(gone)).toEqual([]);
    expect(await stored(stays)).toEqual(["2026-12-11"]);
  });
});

describe("the API with the real database", () => {
  const call = (token: string, init: { method?: string; body?: unknown } = {}) =>
    new NextRequest("https://etviafidei.com/api/v1/me/prayer-days", {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${token}`,
        "x-forwarded-for": "198.18.7.7",
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

  it("adds only under the Agreement, erases always, and writes no date to a log or the audit", async () => {
    const id = await member();
    const { tokens } = await createAppSession(id, { name: "Emma's iPhone", platform: "ios" });
    const today = iso(new Date());
    const yesterday = iso(new Date(Date.now() - DAY_MS));
    const printed: string[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation((...args: unknown[]) => {
        printed.push(
          args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "),
        );
      }),
    );
    try {
      const refused = await PATCH(
        call(tokens.accessToken, { method: "PATCH", body: { add: [today] } }),
      );
      expect(refused.status).toBe(403);
      expect((await refused.json()).error.reason).toBe("agreement_required");
      expect(await stored(id)).toEqual([]);

      await prepareAgreementAcceptance();
      await recordAgreementAcceptance({
        userId: id,
        version: AGREEMENT_VERSION,
        sha256: englishAgreement().sha256,
        locale: "en",
        consents: { agreement: true, faith: true },
        method: "app-signin",
        platform: "ios",
      });
      const added = await PATCH(
        call(tokens.accessToken, { method: "PATCH", body: { add: [yesterday, today, today] } }),
      );
      expect(added.status).toBe(200);
      expect(await added.json()).toEqual({ days: [today, yesterday] });
      const read = await GET(call(tokens.accessToken));
      expect(read.headers.get("cache-control")).toBe("private, no-store");
      expect(await read.json()).toEqual({ days: [today, yesterday] });

      const cleared = await PATCH(
        call(tokens.accessToken, { method: "PATCH", body: { clear: true } }),
      );
      expect(await cleared.json()).toEqual({ days: [] });
      expect(await stored(id)).toEqual([]);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(printed.filter((line) => line.includes(yesterday))).toEqual([]);
    const audit = await prisma.adminAuditLog.findMany({ where: { entityId: id } });
    expect(JSON.stringify(audit)).not.toContain(yesterday);
    expect(JSON.stringify(audit)).not.toMatch(/prayer/i);
  });
});

describe("the daily sweep", () => {
  const NOW = new Date("2026-12-11T15:30:00Z");
  /** `length` days in a row, the last one `ago` days before `now`, oldest first. */
  const streak = (length: number, ago: number, now = NOW) =>
    Array.from({ length }, (_, i) =>
      iso(new Date(day(iso(now)).getTime() - (ago + length - 1 - i) * DAY_MS)),
    );
  const keep = (userId: string, days: string[]) =>
    prisma.userPrayerDay.createMany({ data: days.map((d) => ({ userId, date: day(d) })) });

  it("keeps a streak whole while its last day is 60 days ago or less, and deletes it whole after", async () => {
    const lengths = [1, 2, 59, 60, 61, 400];
    const lastDays = [0, 1, 59, 60, 61, 62, 400];
    const cases = lengths.flatMap((length) => lastDays.map((ago) => ({ length, ago })));
    const ids = await members(cases.length);
    for (const [i, c] of cases.entries()) await keep(ids[i]!, streak(c.length, c.ago));

    const gone = cases.filter((c) => c.ago > 60);
    expect(gone).toHaveLength(18);
    expect(await pruneEndedPrayerStreaks(NOW)).toBe(gone.reduce((sum, c) => sum + c.length, 0));
    for (const [i, c] of cases.entries()) {
      expect({ ...c, days: await stored(ids[i]!) }).toEqual({
        ...c,
        days: c.ago > 60 ? [] : streak(c.length, c.ago),
      });
    }
    // Run again, on this server or another, there is nothing more to do.
    expect(await pruneEndedPrayerStreaks(NOW)).toBe(0);
  });

  it("tells one streak from the next by a gap of a single day", async () => {
    const [id, long] = await members(2);
    const old = streak(5, 100);
    const justEnded = streak(3, 62);
    const kept = [...streak(2, 59), ...streak(4, 20), ...streak(9, 0)];
    // The day 61 days ago is the gap: 62 ends one streak, 60 begins the next.
    expect(justEnded.at(-1)).toBe("2026-10-10");
    expect(kept[0]).toBe("2026-10-12");
    await keep(id!, [...old, ...justEnded, ...kept]);
    // Three years without a gap, then one missed day, then a running streak.
    await keep(long!, [...streak(1100, 45), ...streak(43, 1)]);

    expect(await pruneEndedPrayerStreaks(NOW)).toBe(old.length + justEnded.length);
    expect(await stored(id!)).toEqual(kept);
    expect(await stored(long!)).toHaveLength(1143);
  });

  it("counts the days over a leap day and the turn of the year", async () => {
    const [whole, broken, year] = await members(3);
    const leap = ["2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01", "2028-03-02"];
    await keep(whole!, leap);
    // February 29 missed: the first streak ended on the 28th.
    await keep(
      broken!,
      leap.filter((d) => d !== "2028-02-29"),
    );
    await keep(year!, ["2027-12-30", "2027-12-31", "2028-01-01"]);

    // March 2 is 60 days before May 1.
    expect(await pruneEndedPrayerStreaks(new Date("2028-05-01T23:59:00Z"))).toBe(2 + 3);
    expect(await stored(whole!)).toEqual(leap);
    expect(await stored(broken!)).toEqual(["2028-03-01", "2028-03-02"]);
    expect(await stored(year!)).toEqual([]);
    expect(await pruneEndedPrayerStreaks(new Date("2028-05-02T00:00:00Z"))).toBe(5 + 2);
    expect(await stored(whole!)).toEqual([]);
  });

  it("gives each of 300 members what the rule says, with two sweeps at once", async () => {
    // The rule written out plainly, to hold the SQL to: walk back from each day's streak end.
    const survivors = (days: string[]) => {
      const set = new Set(days);
      return days.filter((d) => {
        let last = day(d).getTime();
        while (set.has(iso(new Date(last + DAY_MS)))) last += DAY_MS;
        return last >= day("2026-12-11").getTime() - 60 * DAY_MS;
      });
    };
    // A fixed sequence, so a failure can be run again.
    let seed = 20261211;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const ids = await members(300);
    const given = ids.map(() => {
      const chance = random();
      const days: string[] = [];
      for (let ago = 180; ago >= 0; ago -= 1) if (random() < chance) days.push(streak(1, ago)[0]!);
      return days;
    });
    const rows = given.flatMap((days, i) => days.map((d) => ({ userId: ids[i]!, date: day(d) })));
    await prisma.userPrayerDay.createMany({ data: rows });

    const expected = given.map(survivors);
    const removed = rows.length - expected.reduce((sum, days) => sum + days.length, 0);
    expect(removed).toBeGreaterThan(1000);
    const counts = await Promise.all([pruneEndedPrayerStreaks(NOW), pruneEndedPrayerStreaks(NOW)]);
    // Each row goes once, whichever sweep took it; what one passed over, the next one takes.
    expect(counts[0] + counts[1] + (await pruneEndedPrayerStreaks(NOW))).toBe(removed);
    const left = await prisma.userPrayerDay.findMany({
      where: { userId: { in: ids } },
      orderBy: { date: "asc" },
    });
    const byMember = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const row of left) byMember.get(row.userId)!.push(iso(row.date));
    expect(ids.map((id) => byMember.get(id))).toEqual(expected);
  });

  it("never waits for a phone's change: a day being changed is passed over until the next run", async () => {
    const id = await member();
    const days = streak(3, 90);
    await keep(id, days);
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT 1 FROM "UserPrayerDay"
          WHERE "userId" = ${id} AND "date" = ${days[1]}::text::date FOR UPDATE`;
        // On another connection, while that day is held. Waiting for it would never end.
        expect(await pruneEndedPrayerStreaks(NOW)).toBe(2);
      },
      { timeout: 20_000 },
    );
    expect(await stored(id)).toEqual([days[1]]);
    expect(await pruneEndedPrayerStreaks(NOW)).toBe(1);
  });

  it("is part of the retention sweep, which says how many days went", async () => {
    const id = await member();
    const now = new Date();
    await keep(id, [...streak(3, 61, now), ...streak(2, 1, now)]);
    const report = await runRetentionSweep(now);
    expect(report.endedPrayerStreakDays).toBe(3);
    expect(await stored(id)).toEqual(streak(2, 1, now));
    expect((await runRetentionSweep(now)).endedPrayerStreakDays).toBe(0);
  });
});

describe("migration 0197", () => {
  const SQL = readFileSync("prisma/migrations/0197_prayer_days/migration.sql", "utf8");
  /** Its three statements: the lock timeout, the table, the guarded foreign key. */
  const statements = SQL.replace(/^--.*$/gm, "")
    .split(/;\n(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  const foreignKeys = (db: Pick<typeof prisma, "$queryRaw">) =>
    db.$queryRaw<Array<{ onDelete: string }>>`
      SELECT confdeltype::text AS "onDelete" FROM pg_constraint
      WHERE conrelid = '"UserPrayerDay"'::regclass AND contype = 'f'`;

  it("runs again over a database that has it, keeping every row", async () => {
    expect(statements).toHaveLength(3);
    const id = await member();
    await changePrayerDays(id, { clear: false, remove: [], add: [day("2026-12-11")] });
    for (let i = 0; i < 2; i += 1) {
      await prisma.$transaction(statements.map((sql) => prisma.$executeRawUnsafe(sql)));
    }
    expect(await stored(id)).toEqual(["2026-12-11"]);
    expect(await foreignKeys(prisma)).toEqual([{ onDelete: "c" }]);
  });

  it("finishes what an interrupted run left out, whatever that was", async () => {
    class Undo extends Error {}
    const run = prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `ALTER TABLE "UserPrayerDay" DROP CONSTRAINT "UserPrayerDay_userId_fkey"`,
      );
      for (const sql of statements) await tx.$executeRawUnsafe(sql);
      expect(await foreignKeys(tx)).toEqual([{ onDelete: "c" }]);
      await tx.$executeRawUnsafe(`DROP TABLE "UserPrayerDay"`);
      for (const sql of statements) await tx.$executeRawUnsafe(sql);
      expect(await foreignKeys(tx)).toEqual([{ onDelete: "c" }]);
      throw new Undo("the test's own database is left as it was");
    });
    await expect(run).rejects.toBeInstanceOf(Undo);
    expect(await foreignKeys(prisma)).toEqual([{ onDelete: "c" }]);
  });
});
