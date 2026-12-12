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
import { listJournalEntries, listJournalEntriesByDate } from "@/lib/data/journal";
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
    ...(["newest", "oldest", "favorite", "updated"] as const).map(
      (sort) =>
        [
          `the journal, ${sort}`,
          () => listJournalEntries("u1", { sort }),
          () => prismaMock.journalEntry.findMany,
        ] as const,
    ),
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

  it("the journal by date, which is put in order here: page after page, each entry once", async () => {
    const createdAt = new Date("2026-12-12T09:00:00Z");
    const rows = ["ja", "jb", "jc", "jd"].map((id) => ({ id, entryDate: null, createdAt }));
    let turn = 0;
    prismaMock.journalEntry.findMany.mockImplementation(
      async ({ where }: { where: { id?: { in: string[] } } }) => {
        const found = rows.filter((row) => !where.id || where.id.in.includes(row.id));
        // Each time in another order, as a database's rows may come.
        return turn++ % 4 < 2 ? found : found.reverse();
      },
    );
    const seen: string[] = [];
    for (const skip of [0, 2]) {
      const { entries } = await listJournalEntriesByDate("u1", { take: 2, skip });
      seen.push(...entries.map((entry) => entry.id));
    }
    expect(seen).toEqual(["jd", "jc", "jb", "ja"]);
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
