// Integration: the journal's date order and saved readings against a real Postgres: the
// entry's date (given, else the day it was made), the DATE column keeping a calendar date
// exactly, one saved reading per day + Church + Mass + variant, and both going with the
// account. Runs under VITEST_INTEGRATION=1 on the isolated test database.

import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import {
  createJournalEntry,
  listJournalEntriesByDate,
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

    const page = await listJournalEntriesByDate(userId, { take: 2, skip: 1 });
    expect(page.entries.map((e) => e.title)).toEqual(["c", "b"]);
  });

  it("changes the date with an update", async () => {
    const entry = await createJournalEntry({ userId, title: "moved", body: "" });
    const result = await updateJournalEntry(entry.id, userId, {
      entryDate: new Date("1999-12-31T00:00:00Z"),
    });
    expect(result.ok && journalDateOf(result.entry)).toBe("1999-12-31");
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
