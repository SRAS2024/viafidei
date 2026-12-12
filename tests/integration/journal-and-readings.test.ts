// Integration: the journal's date order and saved readings against a real Postgres: the
// entry's date (given, else the day it was made), the DATE column keeping a calendar date
// exactly, one saved reading per day + Church + Mass + variant, and both going with the
// account. Runs under VITEST_INTEGRATION=1 on the isolated test database.

import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { JOURNAL_BODY_MAX, JOURNAL_TITLE_MAX } from "@/app/profile/journal/limits";
import { prisma } from "@/lib/db/client";
import {
  createJournalEntry,
  listJournalEntries,
  listJournalEntriesByDate,
  setJournalFavorite,
  updateJournalEntry,
} from "@/lib/data/journal";
import { journalDateOf } from "@/lib/data/journal-date";
import { listSavedReadings, saveReading, unsaveReading } from "@/lib/data/saved-readings";

const PREFIX = `int-journal-${randomBytes(3).toString("hex")}`;
let userId = "";

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      email: `${PREFIX}@integration.test`,
      passwordHash: "not-a-real-hash",
      firstName: "Emma",
      lastName: "Dawson",
    },
  });
  userId = user.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
});

describe("journal dates", () => {
  it("keeps the date as given, orders by it then by creation, and falls back to the day made", async () => {
    const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
    // createdAt keeps milliseconds: leave one between entries so "made later" is certain.
    const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
    await createJournalEntry({ userId, title: "old", body: "", entryDate: day("2026-01-02") });
    await tick();
    await createJournalEntry({ userId, title: "b", body: "", entryDate: day("2026-12-01") });
    await tick();
    await createJournalEntry({ userId, title: "c", body: "", entryDate: day("2026-12-01") });
    await tick();
    await createJournalEntry({ userId, title: "website", body: "" });

    const { entries, total } = await listJournalEntriesByDate(userId);
    expect(total).toBe(4);
    // "website" has no date: it is listed by the day it was made, which is the newest.
    expect(entries.map((e) => e.title)).toEqual(["website", "c", "b", "old"]);
    expect(entries.map(journalDateOf).slice(1)).toEqual(["2026-12-01", "2026-12-01", "2026-01-02"]);
    expect(entries[0]!.entryDate).toBeNull();
    expect(journalDateOf(entries[0]!)).toBe(entries[0]!.createdAt.toISOString().slice(0, 10));

    const page = await listJournalEntriesByDate(userId, { page: 2, pageSize: 2 });
    expect(page).toMatchObject({ total: 4, page: 2, pageCount: 2 });
    expect(page.entries.map((e) => e.title)).toEqual(["b", "old"]);
  });

  it("changes the date with an update", async () => {
    const entry = await createJournalEntry({ userId, title: "moved", body: "" });
    const result = await updateJournalEntry(entry.id, userId, {
      entryDate: new Date("1999-12-31T00:00:00Z"),
    });
    expect(result.ok && journalDateOf(result.entry)).toBe("1999-12-31");
  });
});

describe("a journal of entries as long as they may be", () => {
  const SORTS = ["newest", "oldest", "updated", "favorite"] as const;
  let writer = "";
  let goalId = "";

  // 100,000 Korean letters: 300 KB as the database counts them, so three to a megabyte.
  beforeAll(async () => {
    const member = await prisma.user.create({
      data: {
        email: `${PREFIX}-long@integration.test`,
        passwordHash: "x",
        firstName: "Marcus",
        lastName: "Bryan",
        goals: { create: { title: "Write every day" } },
      },
      include: { goals: true },
    });
    writer = member.id;
    goalId = member.goals[0]!.id;
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      const { id } = await createJournalEntry({
        userId: writer,
        title: `${n}${"기".repeat(JOURNAL_TITLE_MAX - 1)}`,
        body: "기도".repeat(JOURNAL_BODY_MAX / 2),
        entryDate: new Date(`2026-01-0${n}T00:00:00Z`),
        goalId: n % 2 ? goalId : null,
      });
      if (n > 3) await setJournalFavorite(id, writer, true);
    }
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: writer } });
  });

  const numbers = (entries: { title: string; body: string }[]) =>
    entries.map(({ title, body }) => {
      expect([title.length, body.length]).toEqual([JOURNAL_TITLE_MAX, JOURNAL_BODY_MAX]);
      return Number(title[0]);
    });

  it("has pages of about a megabyte, with every entry on one of them", async () => {
    for (const [filter, pages] of [
      [{}, [[7, 6, 5], [4, 3, 2], [1]]],
      [{ favoritesOnly: true }, [[7, 6, 5], [4]]],
      [{ goalId }, [[7, 5, 3], [1]]],
      [{ goalId, favoritesOnly: true }, [[7, 5]]],
    ] as [object, number[][]][]) {
      const total = pages.flat().length;
      for (const [index, page] of pages.entries()) {
        const answer = await listJournalEntriesByDate(writer, { ...filter, page: index + 1 });
        expect(answer).toMatchObject({ total, page: index + 1, pageCount: pages.length });
        expect(numbers(answer.entries)).toEqual(page);
      }
    }
  });

  it.each(SORTS)("is read to its end in parts: %s", async (sort) => {
    const seen: number[] = [];
    for (let skip: number | null = 0; skip !== null; ) {
      const part: Awaited<ReturnType<typeof listJournalEntries>> = await listJournalEntries(
        writer,
        { sort, take: 200, skip },
      );
      expect(part.entries.length).toBeLessThanOrEqual(3);
      seen.push(...numbers(part.entries));
      skip = part.nextSkip;
    }
    const down = [7, 6, 5, 4, 3, 2, 1];
    expect(seen).toEqual(sort === "oldest" ? down.reverse() : down);
  });
});

describe("saved readings", () => {
  const key = (over: Partial<Parameters<typeof saveReading>[0]> = {}) => ({
    userId,
    date: new Date("2026-12-06T00:00:00Z"),
    church: "roman",
    mass: "",
    variant: "",
    ...over,
  });

  it("holds one row per day, Church, Mass and variant, and updates its title", async () => {
    const first = await saveReading(key(), "Second Sunday of Advent");
    const again = await saveReading(key(), "Advent II");
    expect(again.id).toBe(first.id);
    expect(again.createdAt).toEqual(first.createdAt);
    await saveReading(key({ mass: "vigil" }), "Vigil");
    await saveReading(key({ church: "byzantine" }), "Byzantine");
    const { rows, total } = await listSavedReadings(userId, { take: 10, skip: 0 });
    expect(total).toBe(3);
    expect(rows.find((r) => r.id === first.id)).toMatchObject({
      title: "Advent II",
      date: new Date("2026-12-06T00:00:00Z"),
    });
    expect(rows.map((r) => r.title)).toEqual(["Byzantine", "Vigil", "Advent II"]);
  });

  it("removes one, and removing it again does nothing", async () => {
    await unsaveReading(key({ mass: "vigil" }));
    await unsaveReading(key({ mass: "vigil" }));
    expect((await listSavedReadings(userId, { take: 10, skip: 0 })).total).toBe(2);
  });

  it("goes with the account", async () => {
    const other = await prisma.user.create({
      data: {
        email: `${PREFIX}-gone@integration.test`,
        passwordHash: "x",
        firstName: "Gone",
        lastName: "Member",
      },
    });
    await saveReading({ ...key(), userId: other.id }, "Soon gone");
    await createJournalEntry({ userId: other.id, title: "Soon gone", body: "" });
    await prisma.user.delete({ where: { id: other.id } });
    expect(await prisma.userSavedReading.count({ where: { userId: other.id } })).toBe(0);
    expect(await prisma.journalEntry.count({ where: { userId: other.id } })).toBe(0);
  });
});
