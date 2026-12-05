/**
 * The app API's search (searchPublishedRanked): one list in the website's order, the
 * site's own pages first and the churches after them, each part exact titles first, and a
 * type filter. The indexed path needs Postgres, so what is pinned here is how a page of
 * results is cut from those two parts, the SQL each part is read with, and the unindexed
 * fallback's tiers. tests/integration/search-ranking.test.ts runs the SQL.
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
import { rankedSearchRuns, searchPublishedRanked } from "@/lib/data/published";

/**
 * The capability probe; then the count of each band (the rows given are all one band's);
 * no exact title; and the rows given for every part that is read.
 */
function withCapabilities(vector: boolean, rows: Array<{ contentType?: string }> = []) {
  queryRaw.mockImplementation((sql: { strings?: string[] }) => {
    const text = (sql.strings ?? []).join(" ");
    if (text.includes("information_schema.columns"))
      return Promise.resolve([{ vector, trigram: false }]);
    if (text.includes("AS parish")) {
      const parish = rows.every((row) => row.contentType === "PARISH");
      return Promise.resolve(rows.length ? [{ parish, total: BigInt(rows.length) }] : []);
    }
    if (text.includes("count(*)")) return Promise.resolve([{ total: 0n }]);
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
  it("reads each part in its band's order, the site's pages apart from the churches", async () => {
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
        starts: 0,
      },
    ]);
    const out = await searchPublishedRanked("rosary");
    const sql = rawSql();
    // Counted by band, the churches read on their own, with their own keys.
    expect(sql).toContain(`("contentType" = 'PARISH'::"ChecklistContentType") AS parish`);
    expect(sql).toMatch(/"contentType" = 'PARISH'::"ChecklistContentType"[^]*LIMIT/);
    expect(sql).toContain(`"foldedTitle" LIKE ANY(`);
    expect(sql).toMatch(/ORDER BY CASE WHEN "tier" = 0 THEN 0 ELSE 1 END/);
    expect(out.indexed).toBe(true);
    // A church whose name opens with the words is tier 1, as the API has always said.
    expect(out.hits[0]).toMatchObject({ contentType: "PARISH", tier: 1, typeLabel: "Parish" });
  });

  it("cuts a page from the site's pages, then the churches", () => {
    // "st joseph" in production: some 60 pages of the site, then 2,300 churches, 243 of
    // them called exactly "St. Joseph" or "St Joseph's", which used to come before the
    // Litany and the novenas.
    const counts = { site: 60, parishes: 2300 };
    expect(rankedSearchRuns(0, 30, counts)).toEqual([{ band: "site", start: 0, count: 30 }]);
    expect(rankedSearchRuns(45, 30, counts)).toEqual([
      { band: "site", start: 45, count: 15 },
      { band: "parishes", start: 0, count: 15 },
    ]);
    // Past the site's pages, only churches.
    expect(rankedSearchRuns(90, 30, counts)).toEqual([{ band: "parishes", start: 30, count: 30 }]);
    // Past the end, nothing.
    expect(rankedSearchRuns(5000, 30, counts)).toEqual([]);
    expect(rankedSearchRuns(0, 10, { site: 4, parishes: 9 })).toEqual([
      { band: "site", start: 0, count: 4 },
      { band: "parishes", start: 0, count: 6 },
    ]);
    expect(rankedSearchRuns(0, 10, { site: 0, parishes: 3 })).toEqual([
      { band: "parishes", start: 0, count: 3 },
    ]);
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
    // "A Rosary Prayer" opens with the words once its article is set aside.
    expect(out.hits.map((h) => [h.title, h.tier])).toEqual([
      ["Rosary", 0],
      ["Saint Rosary", 0],
      ["A Rosary Prayer", 1],
    ]);
  });

  it("keeps the churches after the site's pages on the unindexed path, exact or not", async () => {
    withCapabilities(false);
    const row = (id: string, contentType: string, title: string) => ({
      id,
      contentType,
      slug: id,
      title,
      subtitle: null,
      subtype: null,
    });
    findMany.mockImplementation((args: { take?: number }) =>
      Promise.resolve(
        args.take
          ? [
              row("p", "PARISH", "St Joseph"),
              row("s", "SAINT", "Saint Joseph"),
              row("l", "PRAYER", "Litany of Saint Joseph"),
            ]
          : [],
      ),
    );
    count.mockResolvedValue(3);
    const out = await searchPublishedRanked("st joseph");
    expect(out.hits.map((h) => [h.title, h.tier])).toEqual([
      ["Saint Joseph", 0],
      ["Litany of Saint Joseph", 2],
      ["St Joseph", 0],
    ]);
  });

  it("answers nothing for a query with no letters or digits", async () => {
    expect(await searchPublishedRanked("%%")).toEqual({ hits: [], total: 0, indexed: false });
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
