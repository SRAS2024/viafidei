/**
 * Paged, projected reads (src/lib/data/published.ts).
 *
 * These replace the "load the whole content type and slice in JS" pattern the
 * public list pages used. What matters here is the SHAPE of the query the data
 * layer builds — skip/take, the projection, the indexed order and the indexed
 * filter — because that is what stops /saints and /parishes from materialising
 * the whole table on every request.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const count = vi.fn();
const groupBy = vi.fn();
const queryRaw = vi.fn();
const findFirst = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: {
      findMany: (...args: unknown[]) => findMany(...args),
      count: (...args: unknown[]) => count(...args),
      groupBy: (...args: unknown[]) => groupBy(...args),
      findFirst: (...args: unknown[]) => findFirst(...args),
    },
    $queryRaw: (...args: unknown[]) => queryRaw(...args),
  },
}));

import { memoClear } from "@/lib/cache/memo";
import {
  countPublishedBySubtype,
  getPublishedBySlug,
  listFeaturedPrayers,
  listPublishedBySlugs,
  listPublishedPage,
  listSaintsForFeast,
  DEFAULT_PAGE_SIZE,
} from "@/lib/data/published";

function saintRow(over: Record<string, unknown> = {}) {
  return {
    id: "id-1",
    checklistItemId: "ci-1",
    contentType: "SAINT",
    slug: "agnes-of-rome",
    title: "Agnes of Rome",
    subtitle: "Virgin and martyr",
    subtype: "martyr",
    payload: { deathDate: "304" },
    authorityLevel: "MAGISTERIAL",
    version: 1,
    publishedAt: new Date("2026-01-01"),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  memoClear();
});

describe("listPublishedPage", () => {
  it("pages in SQL with a projection instead of loading the type", async () => {
    count.mockResolvedValue(1896);
    findMany.mockResolvedValue([saintRow()]);

    const page = await listPublishedPage("SAINT", { page: 3, pageSize: 30 });

    const args = findMany.mock.calls[0][0] as Record<string, unknown>;
    expect(args.skip).toBe(60);
    expect(args.take).toBe(30);
    // A projection, and specifically NOT the payload.
    expect(Object.keys(args.select as object).sort()).toEqual([
      "contentType",
      "id",
      "slug",
      "subtitle",
      "subtype",
      "title",
    ]);
    expect(page.total).toBe(1896);
    expect(page.pageCount).toBe(Math.ceil(1896 / 30));
    expect(page.items[0].href).toBe("/saints/agnes-of-rome");
  });

  it("orders chronologically on the indexed sortYear column, undated last", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("SAINT", { order: "chronological" });
    const args = findMany.mock.calls[0][0] as { orderBy: unknown[] };
    expect(args.orderBy).toEqual([
      { sortYear: { sort: "asc", nulls: "last" } },
      { title: "asc" },
      { id: "asc" },
    ]);
  });

  it("orders by the indexed feast columns for the feast order", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("SAINT", { order: "feast" });
    const args = findMany.mock.calls[0][0] as { orderBy: Array<Record<string, unknown>> };
    expect(args.orderBy.flatMap((by) => Object.keys(by))).toEqual([
      "feastMonth",
      "feastDayOfMonth",
      "title",
      "id",
    ]);
  });

  it("settles entries of one name by their id, so no page repeats one and drops another", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("PRAYER", { page: 2 });
    expect((findMany.mock.calls[0][0] as { orderBy: unknown }).orderBy).toEqual([
      { title: "asc" },
      { id: "asc" },
    ]);
  });

  it("filters on the indexed subtype column, one value or several", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("GUIDE", { subtype: "sacrament" });
    expect((findMany.mock.calls[0][0] as { where: Record<string, unknown> }).where).toMatchObject({
      subtype: { in: ["sacrament"] },
    });

    findMany.mockClear();
    await listPublishedPage("GUIDE", { subtype: ["sacrament", "prayer"] });
    expect((findMany.mock.calls[0][0] as { where: Record<string, unknown> }).where).toMatchObject({
      subtype: { in: ["sacrament", "prayer"] },
    });
  });

  it("clamps hostile paging input rather than trusting the query string", async () => {
    count.mockResolvedValue(10);
    findMany.mockResolvedValue([]);
    const page = await listPublishedPage("SAINT", { page: -4, pageSize: 100_000 });
    const args = findMany.mock.calls[0][0] as { skip: number; take: number };
    expect(args.skip).toBe(0);
    expect(args.take).toBe(100);
    expect(page.page).toBe(1);
  });

  it("answers a page past the end with the last page, not an empty list", async () => {
    count.mockResolvedValue(61);
    findMany.mockImplementation(async (args: { skip: number }) =>
      args.skip === 60 ? [saintRow()] : [],
    );
    const page = await listPublishedPage("SAINT", { page: 54, pageSize: 30 });
    expect(page.page).toBe(3);
    expect(page.pageCount).toBe(3);
    expect(page.items).toHaveLength(1);
    expect((findMany.mock.calls.at(-1)![0] as { skip: number }).skip).toBe(60);
  });

  it("reads once when the page asked for is within the list", async () => {
    count.mockResolvedValue(61);
    findMany.mockResolvedValue([saintRow()]);
    await listPublishedPage("SAINT", { page: 3, pageSize: 30 });
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("stays on page one when the list is empty, however far the link pointed", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    const page = await listPublishedPage("SAINT", { page: 54, pageSize: 30 });
    expect(page.total).toBe(0);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("never hands the database an offset it would refuse", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("SAINT", { page: 99999999999999999999, pageSize: 100 });
    const { skip } = findMany.mock.calls[0][0] as { skip: number };
    expect(skip).toBeLessThan(2 ** 53);
    expect(Number.isSafeInteger(skip)).toBe(true);
  });

  it("defaults to thirty rows a page", async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);
    await listPublishedPage("PARISH");
    expect((findMany.mock.calls[0][0] as { take: number }).take).toBe(DEFAULT_PAGE_SIZE);
    expect(DEFAULT_PAGE_SIZE).toBe(30);
  });
});

describe("countPublishedBySubtype", () => {
  it("returns counts per subtype for filter-chip presence, and memoises them", async () => {
    groupBy.mockResolvedValue([
      { subtype: "martyr", _count: { _all: 407 } },
      { subtype: null, _count: { _all: 3 } },
    ]);
    expect(await countPublishedBySubtype("SAINT")).toEqual({ martyr: 407 });
    // Second call is served from the memo — chips do not need to be live.
    await countPublishedBySubtype("SAINT");
    expect(groupBy).toHaveBeenCalledTimes(1);
  });
});

describe("listSaintsForFeast", () => {
  it("queries the indexed feast columns", async () => {
    findMany.mockResolvedValue([saintRow()]);
    const saints = await listSaintsForFeast(1, 21);
    expect((findMany.mock.calls[0][0] as { where: unknown }).where).toEqual({
      contentType: "SAINT",
      isPublished: true,
      feastMonth: 1,
      feastDayOfMonth: 21,
    });
    expect(saints).toHaveLength(1);
  });

  it("falls back to the legacy payload.feastDay string when the columns find nothing", async () => {
    findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([saintRow()]);
    const saints = await listSaintsForFeast(1, 21);
    expect((findMany.mock.calls[1][0] as { where: { payload: unknown } }).where.payload).toEqual({
      path: ["feastDay"],
      equals: "01-21",
    });
    expect(saints).toHaveLength(1);
  });

  it("rejects impossible dates without touching the database", async () => {
    expect(await listSaintsForFeast(13, 1)).toEqual([]);
    expect(await listSaintsForFeast(2, 40)).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("orders the saints at the head of the list first (the site's saint order)", async () => {
    findMany.mockResolvedValue([
      saintRow({ id: "b", slug: "later", title: "Later Saint", payload: { deathDate: "1900" } }),
      saintRow({ id: "a", slug: "saint-peter", title: "Peter", payload: { saintType: "apostle" } }),
    ]);
    const saints = await listSaintsForFeast(6, 29);
    expect(saints.map((s) => s.slug)).toEqual(["saint-peter", "later"]);
  });
});

describe("listFeaturedPrayers", () => {
  it("rotates deterministically by day and never loads prayer bodies", async () => {
    queryRaw.mockResolvedValue([
      { id: "1", slug: "act-of-faith", title: "Act of Faith", subtype: "act", category: null },
    ]);
    const items = await listFeaturedPrayers("2026-09-07");
    const sql = queryRaw.mock.calls[0][0] as { strings?: string[]; values: unknown[] };
    const text = (sql.strings ?? []).join("?");
    expect(text).toContain("md5");
    expect(text).not.toContain("payload->>'body'");
    expect(sql.values).toContain("2026-09-07");
    // Acts of Faith/Hope/Love are their own category, not Penitential.
    expect(items[0].category).toBe("act");
    expect(items[0].categoryLabel).toBe("Acts");
    expect(items[0].href).toBe("/prayers/act-of-faith");
  });

  it("memoises per day key, so a burst of homepage views costs one query", async () => {
    queryRaw.mockResolvedValue([]);
    await listFeaturedPrayers("2026-09-07");
    await listFeaturedPrayers("2026-09-07");
    expect(queryRaw).toHaveBeenCalledTimes(1);
    await listFeaturedPrayers("2026-09-08");
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });
});

describe("listPublishedBySlugs", () => {
  const prayerRow = (slug: string) =>
    saintRow({ contentType: "PRAYER", slug, title: slug, subtype: null, payload: { body: slug } });

  it("reads a set of prayers in ONE query, in the order asked, dropping the unpublished", async () => {
    // A guide's prayer list used to be one query per prayer.
    findMany.mockResolvedValue([prayerRow("hail-mary"), prayerRow("our-father")]);
    const items = await listPublishedBySlugs("PRAYER", [
      "our-father",
      "not-published",
      "hail-mary",
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0]).toEqual({
      where: {
        contentType: "PRAYER",
        slug: { in: ["our-father", "not-published", "hail-mary"] },
        isPublished: true,
      },
    });
    expect(items.map((i) => i.slug)).toEqual(["our-father", "hail-mary"]);
  });

  it("collapses duplicates, memoises the set, and skips the query for an empty list", async () => {
    findMany.mockResolvedValue([prayerRow("our-father")]);
    await listPublishedBySlugs("PRAYER", ["our-father", "our-father"]);
    await listPublishedBySlugs("PRAYER", ["our-father"]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(await listPublishedBySlugs("PRAYER", [])).toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});

describe("the line kept with an entry", () => {
  it("is read without the half of a bracket it was derived with", async () => {
    const cut = "Religious, patron of Chastity (warfare against the flesh · Feast April 1";
    const whole = "Bishop, patron of Naples (co-patron) · Feast January 1";
    findMany.mockResolvedValue([
      saintRow({ id: "a", subtitle: cut }),
      saintRow({ id: "b", subtitle: whole }),
    ]);
    count.mockResolvedValue(2);
    const page = await listPublishedPage("SAINT", { page: 1 });
    expect(page.items.map((item) => item.subtitle)).toEqual([
      "Religious, patron of Chastity · Feast April 1",
      whole,
    ]);

    findFirst.mockResolvedValue(saintRow({ subtitle: cut }));
    expect((await getPublishedBySlug("SAINT", "mary-of-egypt"))!.subtitle).toBe(
      "Religious, patron of Chastity · Feast April 1",
    );
  });
});
