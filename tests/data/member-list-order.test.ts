/**
 * Every list that is read in pages, or side by side on the website and in the apps, has an
 * order with no ties: the id settles what is alike in the rest. Two entries made in the same
 * moment (a set of goals from a template, an import) used to come in whatever order the
 * database found them, so one could show on two pages and another on none.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

/** Two queries the shared mock does not carry. */
const { more } = vi.hoisted(() => {
  const crud = () => ({ findMany: vi.fn(), count: vi.fn(async () => 0) });
  return { more: { userSavedReading: crud(), users: crud() } };
});
/** Declared, so that the mocks above the imports can call it. */
function db() {
  return {
    ...prismaMock,
    userSavedReading: more.userSavedReading,
    user: { ...prismaMock.user, ...more.users },
  };
}
vi.mock("@/lib/db", () => ({ prisma: db() }));
vi.mock("@/lib/db/client", () => ({ prisma: db() }));

import { listAppSessions } from "@/lib/auth/app-session";
import { listAdminUsers } from "@/lib/data/admin-users";
import { listAuditLogs, listRecentAuditLogs } from "@/lib/data/audit-log";
import { listGoals, pageOfGoals } from "@/lib/data/goals";
import {
  listJournalEntries,
  listJournalEntriesByDate,
  listJournalOfGoals,
} from "@/lib/data/journal";
import { listMilestones, pageOfMilestones } from "@/lib/data/milestones";
import { listBadgesForUser, listCompletedGoalsForUser } from "@/lib/data/profile";
import { listSavedContent } from "@/lib/data/saved";
import { listSavedReadings } from "@/lib/data/saved-readings";

type Order = Record<string, unknown> | Record<string, unknown>[];
/** The fields a query orders by, the last one last. */
const orderOf = (mock: { mock: { lastCall?: unknown[] } }) => {
  const { orderBy } = mock.mock.lastCall![0] as { orderBy: Order };
  return [orderBy].flat().flatMap((by) => Object.keys(by));
};

beforeEach(() => {
  resetPrismaMock();
});

describe("a list's order has no ties", () => {
  const page = { take: 2, skip: 0 };
  it.each([
    ["goals", () => listGoals("u1"), () => prismaMock.goal.findMany],
    [
      "a page of current goals",
      () => pageOfGoals("u1", "current", page),
      () => prismaMock.goal.findMany,
    ],
    [
      "a page of completed goals",
      () => pageOfGoals("u1", "completed", page),
      () => prismaMock.goal.findMany,
    ],
    [
      "completed goals, with their journal",
      () => listCompletedGoalsForUser("u1"),
      () => prismaMock.goal.findMany,
    ],
    ["milestones", () => listMilestones("u1"), () => prismaMock.milestone.findMany],
    ["badges", () => listBadgesForUser("u1"), () => prismaMock.milestone.findMany],
    [
      "a page of milestones",
      () => pageOfMilestones("u1", page),
      () => prismaMock.milestone.findMany,
    ],
    [
      "favorites",
      () => listSavedContent("u1", "PRAYER"),
      () => prismaMock.userSavedContent.findMany,
    ],
    ["saved readings", () => listSavedReadings("u1", page), () => more.userSavedReading.findMany],
    ["devices", () => listAppSessions("u1"), () => prismaMock.appSession.findMany],
    ["the admin's members", () => listAdminUsers({}), () => more.users.findMany],
    ["the admin's log", () => listAuditLogs(), () => prismaMock.adminAuditLog.findMany],
    [
      "the newest of the admin's log",
      () => listRecentAuditLogs(),
      () => prismaMock.adminAuditLog.findMany,
    ],
  ] as const)("%s", async (_name, ask, mock) => {
    const findMany = mock();
    findMany.mockResolvedValue([]);
    await ask();
    expect(orderOf(findMany).at(-1)).toBe("id");
  });

  describe("the journal, which is put in order here: page after page, each entry once", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 12, hour));
    const SMALL = { entryDate: null, createdAt: at(9), isFavorite: false, bytes: 10 };

    /** The entries as the database has them: each time in another order, as its rows may come. */
    function holds(rows: object[]) {
      const all = rows.map((row, n) => ({
        ...SMALL,
        id: `j${"abcdefgh"[n]}`,
        updatedAt: at(9),
        ...row,
      }));
      let turn = 0;
      const given = <T>(found: T[]) => (turn++ % 4 < 2 ? found : [...found].reverse());
      prismaMock.$queryRaw.mockImplementation(async () => given([...all]));
      prismaMock.journalEntry.findMany.mockImplementation(
        async ({ where }: { where: { id: { in: string[] } } }) =>
          given(all.filter((row) => where.id.in.includes(row.id))),
      );
    }
    /** Every answer's entries, from the first to the one that says there is no more. */
    async function answers(sort: "newest" | "oldest" | "favorite" | "updated", take: number) {
      const seen: string[][] = [];
      for (let skip: number | null = 0; skip !== null; ) {
        const part: Awaited<ReturnType<typeof listJournalEntries>> = await listJournalEntries(
          "u1",
          { sort, take, skip },
        );
        seen.push(part.entries.map((entry) => entry.id));
        skip = part.nextSkip;
      }
      return seen;
    }

    it("by date, in numbered pages, where all were made in one moment", async () => {
      holds([{}, {}, {}, {}]);
      const seen: string[] = [];
      for (const page of [1, 2]) {
        const answer = await listJournalEntriesByDate("u1", { page, pageSize: 2 });
        expect(answer).toMatchObject({ total: 4, page, pageCount: 2 });
        seen.push(...answer.entries.map((entry) => entry.id));
      }
      expect(seen).toEqual(["jd", "jc", "jb", "ja"]);
    });

    it.each(["newest", "oldest", "favorite", "updated"] as const)("%s", async (sort) => {
      holds([{}, {}, {}, {}]);
      const down = ["jd", "jc", "jb", "ja"];
      const order = sort === "oldest" ? down.reverse() : down;
      expect(await answers(sort, 2)).toEqual([order.slice(0, 2), order.slice(2)]);
    });

    it("by what each order is named for", async () => {
      holds([
        { entryDate: at(0), updatedAt: at(12) },
        { entryDate: new Date("2026-12-24T00:00:00Z"), updatedAt: at(10) },
        { entryDate: new Date("1999-12-24T00:00:00Z"), updatedAt: at(11), isFavorite: true },
      ]);
      expect(await answers("newest", 9)).toEqual([["jb", "ja", "jc"]]);
      expect(await answers("oldest", 9)).toEqual([["jc", "ja", "jb"]]);
      expect(await answers("updated", 9)).toEqual([["ja", "jc", "jb"]]);
      expect(await answers("favorite", 9)).toEqual([["jc", "ja", "jb"]]);
    });

    it("ends an answer where its entries are long, but never without one", async () => {
      const half = { bytes: 400 * 1024 };
      holds([half, half, half, {}, { bytes: 2 * 1024 * 1024 }, {}]);
      expect(await answers("newest", 200)).toEqual([["jf"], ["je"], ["jd", "jc", "jb"], ["ja"]]);
      const pages = [];
      for (const page of [1, 2, 3, 4, 5]) {
        const answer = await listJournalEntriesByDate("u1", { page });
        expect(answer).toMatchObject({ total: 6, page, pageCount: 4 });
        pages.push(answer.entries.map((entry) => entry.id));
      }
      expect(pages).toEqual([["jf"], ["je"], ["jd", "jc", "jb"], ["ja"], []]);
      // Or the last page there is, for one that has just gone.
      const last = await listJournalEntriesByDate("u1", { page: 9, lastIfPast: true });
      expect([last.page, last.entries.map((entry) => entry.id)]).toEqual([4, ["ja"]]);
    });

    // The page of finished goals shows every goal's journal, and is one answer too.
    it("beside each goal, the newest of all of them, and where each goal's others begin", async () => {
      const [long, short] = [{ bytes: 400 * 1024 }, { bytes: 1000 }];
      holds([
        { ...short, goalId: "g1" }, // ja: it would fit, but one before it did not
        { ...short, goalId: "g2" }, // jb: there is still room for this one
        { ...long, goalId: "g1" }, // jc: the third of 400 KB, and one answer holds 1 MB
        { ...short, goalId: "g1" }, // jd
        { ...long, goalId: "g1" }, // je
        { ...long, goalId: "g2" }, // jf
      ]);
      const journals = await listJournalOfGoals("u1", ["g1", "none", "g2"]);
      expect(
        journals.map(({ total, nextSkip, entries }) => [total, nextSkip, entries.map((e) => e.id)]),
      ).toEqual([
        [4, 2, ["je", "jd"]],
        [0, null, []],
        [2, null, ["jf", "jb"]],
      ]);
      prismaMock.$queryRaw.mockClear();
      expect(await listJournalOfGoals("u1", [])).toEqual([]);
      expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    });
  });
});

describe("the admin's log, page after page", () => {
  it("shows every row once, those of one moment too", async () => {
    const at = new Date("2026-12-12T09:00:00Z");
    const rows = ["l7", "l6", "l5", "l4", "l3", "l2", "l1"].map((id) => ({ id, createdAt: at }));
    prismaMock.adminAuditLog.findMany.mockImplementation(
      async ({
        take,
        skip = 0,
        cursor,
      }: {
        take: number;
        skip?: number;
        cursor?: { id: string };
      }) => {
        const from = cursor ? rows.findIndex((row) => row.id === cursor.id) : 0;
        return rows.slice(from + skip, from + skip + take);
      },
    );
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await listAuditLogs({ take: 3, cursor });
      seen.push(...page.items.map((row) => row.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen).toEqual(rows.map((row) => row.id));
  });
});
