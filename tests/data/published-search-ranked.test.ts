/**
 * The app API's search (searchPublishedRanked): one list, exact titles first,
 * parishes ranked like everything else (never pushed after the site's pages),
 * and a type filter. The indexed path needs Postgres, so what is pinned here is
 * the SQL's order and the unindexed fallback's tiers.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const count = vi.fn();
const queryRaw = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: {
      findMany: (...args: unknown[]) => findMany(...args),
      findFirst: vi.fn(),
      count: (...args: unknown[]) => count(...args),
      groupBy: vi.fn(),
    },
    $queryRaw: (...args: unknown[]) => queryRaw(...args),
  },
}));

import { memoClear } from "@/lib/cache/memo";
import { searchPublishedRanked } from "@/lib/data/published";

function withCapabilities(vector: boolean, rows: unknown[] = []) {
  queryRaw.mockImplementation((sql: { strings?: string[] }) => {
    const text = (sql.strings ?? []).join(" ");
    if (text.includes("information_schema.columns"))
      return Promise.resolve([{ vector, trigram: false }]);
    if (text.includes("count(*)")) return Promise.resolve([{ total: BigInt(rows.length) }]);
    if (text.includes('AS "tier"')) return Promise.resolve(rows);
    return Promise.resolve([]);
  });
}

function rawSql(): string {
  return queryRaw.mock.calls
    .map((c) => ((c[0] as { strings?: string[] })?.strings ?? []).join(" "))
    .join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
  memoClear();
  findMany.mockResolvedValue([]);
  count.mockResolvedValue(0);
});

describe("searchPublishedRanked", () => {
  it("orders by exactness tier first and never puts parishes last", async () => {
    withCapabilities(true, [
      {
        id: "p1",
        contentType: "PARISH",
        slug: "rosary-chapel",
        title: "Rosary Chapel",
        subtitle: null,
        subtype: "chapel",
        rank: 1,
        tier: 1,
      },
    ]);
    const out = await searchPublishedRanked("rosary");
    const sql = rawSql();
    expect(sql).toMatch(/ORDER BY "tier" ASC, "rank" DESC/);
    expect(sql).not.toMatch(/ORDER BY CASE WHEN "contentType" = 'PARISH'/);
    expect(out.indexed).toBe(true);
    expect(out.total).toBe(1);
    expect(out.hits[0]).toMatchObject({ contentType: "PARISH", tier: 1, typeLabel: "Parish" });
  });

  it("narrows to the types asked for", async () => {
    withCapabilities(true);
    await searchPublishedRanked("mary", { types: ["PRAYER", "SAINT"] });
    const values = queryRaw.mock.calls.flatMap(
      (c) => (c[0] as { values?: unknown[] }).values ?? [],
    );
    expect(values).toContainEqual(["PRAYER", "SAINT"]);
  });

  it("puts an exact title first on the unindexed path too", async () => {
    withCapabilities(false);
    findMany.mockImplementation((args: { take?: number }) =>
      Promise.resolve(
        args.take
          ? [
              {
                id: "a",
                contentType: "PRAYER",
                slug: "a",
                title: "A Rosary Prayer",
                subtitle: null,
                subtype: null,
              },
              {
                id: "b",
                contentType: "GUIDE",
                slug: "b",
                title: "Rosary",
                subtitle: null,
                subtype: null,
              },
              {
                id: "c",
                contentType: "SAINT",
                slug: "c",
                title: "Saint Rosary",
                subtitle: null,
                subtype: null,
              },
            ]
          : [],
      ),
    );
    count.mockResolvedValue(3);
    const out = await searchPublishedRanked("rosary");
    expect(out.indexed).toBe(false);
    expect(out.hits.map((h) => [h.title, h.tier])).toEqual([
      ["Rosary", 0],
      ["Saint Rosary", 0],
      ["A Rosary Prayer", 3],
    ]);
  });

  it("answers nothing for a query with no letters or digits", async () => {
    expect(await searchPublishedRanked("%%")).toEqual({ hits: [], total: 0, indexed: false });
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
