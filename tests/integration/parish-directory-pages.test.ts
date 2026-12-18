// Integration: the parish directory chooses a page's ids first and reads only those rows
// (src/lib/data/published.ts listParishPage), so the index of migration 0199 can serve a deep
// page. Against a real Postgres, every page must hold the same parishes in the same order as
// the query it replaced, which ordered and offset the whole rows: page 1, deep pages, the last
// page and a page past the end, for the plain directory, a classification and searches.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";
import { listParishPage, parishDirectorySql } from "@/lib/data/published";

const PREFIX = "integration-parish-directory-pages";

/** Names as the directory meets them: other scripts, accents, digits, case, many repeats. */
const NAMES = [
  "Sacred Heart",
  "Sacred Heart",
  "Sacred Heart of Jesus",
  "St. Mary",
  "Saint Mary",
  "St. Mary's Catholic Church",
  "Our Lady of Fatima",
  "Church of Our Lady of Fatima",
  "St. Joseph",
  "Baruni St. Joseph Catholic Church",
  "église Saint-Pierre",
  "Église Notre-Dame",
  "eglise sainte anne",
  "1st Catholic Church",
  "'Holy Family'",
  "Holy Family",
  "holy family",
  "Zion Chapel",
  "Ávila Shrine",
  "명동 성당",
  "성 요셉 성당",
  "Церковь Святого Николая",
  "Ιερός Ναός Αγίου Νικολάου",
  "圣心堂",
  "St. Stanisław Kostka",
  "Święty Józef",
  "Hà Ẹ̀kọ́ Catholic Church",
];
const CITIES = ["Chicago", "Kraków", "Seoul", "Lyon", "Athens", "Lagos", "Ávila", "Quebec"];
const KINDS = ["parish", "chapel", "shrine", "oratory", "mission", null];

/** A fixed shuffle, so rows are not stored in the order the directory lists them. */
function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  let seed = 7;
  for (let i = out.length - 1; i > 0; i -= 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function rows(): Prisma.PublishedContentCreateManyInput[] {
  const out: Prisma.PublishedContentCreateManyInput[] = [];
  for (let i = 0; i < 3_600; i += 1) {
    const name = NAMES[i % NAMES.length]!;
    // Most names are shared by many parishes, so the id settles their order.
    const title = i % 3 === 0 ? name : `${name} ${(i % 41) + 1}`;
    const city = CITIES[i % CITIES.length]!;
    const isPublished = i % 10 !== 7;
    out.push({
      checklistItemId: `${PREFIX}-${i}`,
      contentType: "PARISH",
      slug: `${PREFIX}-${i}`,
      title,
      subtype: KINDS[i % KINDS.length],
      region: `Country/State/${city}`,
      // Only a confirmed postal code is searched (parishSearchSql).
      payload: {
        city,
        country: "Country",
        postalCode: `${10_000 + (i % 97)}`,
        ...(i % 2 === 0 ? { verifiedFields: ["postalCode"] } : {}),
      },
      authorityLevel: "DIOCESAN",
      isPublished,
      publishedAt: isPublished ? new Date() : null,
    });
  }
  // Other kinds of content with parish-like names are never in the directory.
  for (let i = 0; i < 200; i += 1) {
    out.push({
      checklistItemId: `${PREFIX}-other-${i}`,
      contentType: i % 2 ? "SAINT" : "DEVOTION",
      slug: `${PREFIX}-other-${i}`,
      title: NAMES[i % NAMES.length]!,
      payload: {},
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    });
  }
  return shuffled(out);
}

const cleanUp = () =>
  prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });

beforeAll(async () => {
  await cleanUp();
  const all = rows();
  for (let i = 0; i < all.length; i += 500) {
    await prisma.publishedContent.createMany({ data: all.slice(i, i + 500) });
  }
}, 120_000);

afterAll(cleanUp);

type Filter = { q?: string | null; class?: string | ReadonlyArray<string> | null };

/** A page as the directory read it before: the whole rows ordered, offset and limited. */
async function pageTheOldWay(filter: Filter, page: number, pageSize: number) {
  const { where, order } = parishDirectorySql(filter);
  const [count] = await prisma.$queryRaw<Array<{ total: bigint }>>(
    Prisma.sql`SELECT count(*)::bigint AS total FROM "PublishedContent" WHERE ${where}`,
  );
  const rows = await prisma.$queryRaw<Array<{ id: string; title: string }>>(
    Prisma.sql`SELECT "id", "slug", "title", "subtitle", "subtype",
                      payload->>'city' AS "city", payload->'verifiedFields' AS "verifiedFields"
               FROM "PublishedContent" WHERE ${where}
               ORDER BY ${order}
               LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
  );
  return { total: Number(count!.total), ids: rows.map((r) => r.id) };
}

async function expectSamePage(filter: Filter, page: number, pageSize: number) {
  const now = await listParishPage({ ...filter, page, pageSize });
  // A page past the end is read at the last page, as before.
  const before = await pageTheOldWay(filter, now.page, pageSize);
  expect(now.total, JSON.stringify({ filter, page, pageSize })).toBe(before.total);
  expect(
    now.items.map((item) => item.id),
    JSON.stringify({ filter, page, pageSize }),
  ).toEqual(before.ids);
  return now;
}

describe("the parish directory's pages", () => {
  it("are the same as before at the first page, deep pages and the last", async () => {
    const first = await expectSamePage({}, 1, 30);
    expect(first.items).toHaveLength(30);
    expect(first.total).toBeGreaterThanOrEqual(3_240);
    // The test's own parishes fill the deep pages too.
    const lastPage = first.pageCount;
    for (const page of [2, 3, 50, 100, lastPage - 1, lastPage]) {
      await expectSamePage({}, page, 30);
    }
    for (const page of [1, 2, 1_500, 3_000, first.total]) await expectSamePage({}, page, 1);
    for (const page of [1, 17, 33]) await expectSamePage({}, page, 100);
  });

  it("read a page past the end at the last page, as before", async () => {
    const past = await expectSamePage({}, 1_000_000, 30);
    expect(past.page).toBe(past.pageCount);
    expect(past.items.length).toBeGreaterThan(0);
  });

  it("list names in the Latin alphabet first and settle repeated names by id", async () => {
    const all: Array<{ id: string; title: string }> = [];
    const first = await listParishPage({ page: 1, pageSize: 100 });
    for (let page = 1; page <= first.pageCount; page += 1) {
      all.push(...(await listParishPage({ page, pageSize: 100 })).items);
    }
    expect(all).toHaveLength(first.total);
    expect(new Set(all.map((p) => p.id)).size).toBe(first.total);
    const latin = all.findIndex((p) => !/^[A-Za-z]/.test(p.title));
    expect(latin).toBeGreaterThan(0);
    expect(all.slice(latin).every((p) => !/^[A-Za-z]/.test(p.title))).toBe(true);
  });

  it("are the same as before for a classification, and for several", async () => {
    for (const filter of [{ class: "chapel" }, { class: ["chapel", "oratory"] }]) {
      const first = await expectSamePage(filter, 1, 30);
      for (const page of [2, 10, first.pageCount, first.pageCount + 5]) {
        await expectSamePage(filter, page, 30);
      }
    }
  });

  it("are the same as before for searches by name, place and postal code", async () => {
    for (const q of ["sacred heart", "st mary", "st joseph", "Krakow", "eglise", "10042", "성당"]) {
      const first = await expectSamePage({ q }, 1, 30);
      expect(first.total, q).toBeGreaterThan(0);
      for (const page of [2, first.pageCount, first.pageCount + 1]) {
        await expectSamePage({ q }, page, 30);
      }
      await expectSamePage({ q }, Math.ceil(first.total / 2), 1);
    }
    await expectSamePage({ q: "holy family", class: ["parish", "shrine"] }, 2, 7);
  });
});
