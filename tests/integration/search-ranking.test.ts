// Integration: the order search results come in, against a real Postgres (owner's item
// 24, "exact matches and relevant results first"). The unit tests pin the SQL the data
// layer builds; this runs it. Every title is made up, so no other row can answer.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { memoClear } from "@/lib/cache/memo";
import { titleMatchTier, titleOpensWith } from "@/lib/content-shared/search-match";
import { prisma } from "@/lib/db/client";
import {
  listParishPage,
  listPublishedPage,
  searchPublishedPage,
  searchPublishedRanked,
  suggestPublished,
} from "@/lib/data/published";

const PREFIX = "integration-search-ranking";

const ROWS: Array<{ type: string; slug: string; title: string; summary?: string }> = [
  { type: "MARIAN_TITLE", slug: "our-lady-of-quornwick", title: "Our Lady of Quórnwick" },
  { type: "PRAYER", slug: "quornwick-prayer", title: "Quornwick Prayer (O Holy Quornwick)" },
  {
    type: "PRAYER",
    slug: "litany-of-our-lady-of-quornwick",
    title: "Litany of Our Lady of Quornwick",
  },
  {
    type: "DEVOTION",
    slug: "first-saturdays-of-quornwick",
    title: "The First Saturdays",
    summary: "Asked for at Quornwick.",
  },
  { type: "PARISH", slug: "quornwick-chapel-ardloe", title: "Quornwick" },
  { type: "PARISH", slug: "our-lady-of-quornwick-church", title: "Our Lady of Quornwick Church" },
  { type: "SAINT", slug: "saint-brennoch", title: "Saint Brennoch" },
  { type: "SAINT", slug: "saint-brennoch-of-ardloe", title: "Saint Brennoch of Ardloe" },
  { type: "PRAYER", slug: "litany-of-saint-brennoch", title: "Litany of Saint Brennoch" },
  { type: "PARISH", slug: "st-brennoch-kass", title: "St Brennoch" },
  { type: "PARISH", slug: "st-brennochs-dunmore", title: "St. Brennoch's" },
  {
    type: "PARISH",
    slug: "st-brennoch-catholic-church-ardloe",
    title: "St. Brennoch Catholic Church",
  },
  { type: "DEVOTION", slug: "the-velmorie", title: "The Velmorie" },
  { type: "SAINT", slug: "saint-velmorie-of-kass", title: "Saint Velmorie of Kass" },
  { type: "SAINT", slug: "saint-osric-thane", title: "Saint Osric Thane" },
  { type: "DOCTOR", slug: "saint-osric-thane-doctor", title: "Saint Osric Thane" },
  { type: "SAINT", slug: "saint-osric-of-thane-hill", title: "Saint Osric of Thane Hill" },
  { type: "SAINT", slug: "saint-quellanor", title: "Saint Quellanor" },
  { type: "SAINT", slug: "saint-quellan-of-ardo", title: "Saint Quellan of Ardo" },
];

/**
 * Saints the saint list names, under their own slugs (the list knows them by slug), and
 * the records whose bare name the exact-title rule reads as the same name: by that rule
 * alone "benedict" opened on a bare "Benedict" (d. 732), "mark" on Pope Mark and "francis"
 * on Pope Francis. A database that holds a named saint already keeps its own record.
 */
const NAMED_SAINTS: Array<{ slug: string; title: string }> = [
  { slug: "saint-benedict-of-nursia", title: "Saint Benedict of Nursia" },
  { slug: "saint-mark-the-evangelist", title: "Saint Mark the Evangelist" },
  { slug: "saint-francis-of-assisi", title: "Saint Francis of Assisi" },
  { slug: "saint-joseph", title: "Saint Joseph" },
];
const NAMESAKES: Array<{ type: string; slug: string; title: string }> = [
  { type: "SAINT", slug: "benedict", title: "Benedict" },
  { type: "POPE", slug: "pope-mark", title: "Pope Mark" },
  { type: "POPE", slug: "pope-francis", title: "Pope Francis" },
  { type: "PRAYER", slug: "litany-of-saint-joseph", title: "Litany of Saint Joseph" },
  { type: "PARISH", slug: "st-joseph-ardloe", title: "St Joseph" },
];

/**
 * Titles and searches the two readings of a name must agree on: search-match.ts in memory
 * (the lists) and the SQL of the site search and the app (search-patterns.ts and the folds
 * in published.ts), with the tier each should give.
 */
const PARITY: Array<{ type: string; slug: string; title: string; query: string; tier: number }> = [
  // A possessive on a word before the last ("Saint Joseph's Table").
  {
    type: "DEVOTION",
    slug: "parity-quorran-table",
    title: "Saint Quorran's Table (Saint Quorran's Altar)",
    query: "saint quorran table",
    tier: 0,
  },
  // A letter written for two ("Ælfheah").
  {
    type: "SAINT",
    slug: "parity-aelfquorn",
    title: "Ælfquorn of Dunmarra",
    query: "aelfquorn of dunmarra",
    tier: 0,
  },
  {
    type: "SAINT",
    slug: "parity-quorranel",
    title: "Saint Quorranel, Bishop",
    query: "quorranel",
    tier: 0,
  },
  {
    type: "PRAYER",
    slug: "parity-quorrel",
    title: "Quorrel's Prayer (O Quorrel)",
    query: "o quorrel",
    tier: 0,
  },
  // A comma after a name that opens with no honorific is not the name's end.
  {
    type: "MARIAN_TITLE",
    slug: "parity-quornia",
    title: "Quornia, Undoer of Knots",
    query: "quornia",
    tier: 1,
  },
  // "Blessed" before a thing is part of its name, before a person an honorific.
  {
    type: "DEVOTION",
    slug: "parity-blessed-trinity",
    title: "Blessed Trinity",
    query: "trinity",
    tier: 2,
  },
  {
    type: "DEVOTION",
    slug: "parity-blessed-sacrament",
    title: "The Blessed Sacrament",
    query: "sacrament",
    tier: 2,
  },
  {
    type: "SAINT",
    slug: "parity-quorrina",
    title: "Blessed Quorrina Delvane",
    query: "quorrina delvane",
    tier: 0,
  },
  {
    type: "PARISH",
    slug: "parity-quorrick",
    title: "St. Quorrick's Well",
    query: "saint quorrick",
    tier: 1,
  },
];

/** The tier the app's API gives, as the lists read a title in memory. */
function tierInMemory(title: string, query: string): number {
  const inTitle = titleMatchTier(title, query);
  if (inTitle === 0) return 0;
  if (inTitle === 1 && titleOpensWith(title, query)) return 1;
  return inTitle === null ? 3 : 2;
}

beforeAll(async () => {
  await prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });
  for (const row of PARITY) {
    await prisma.publishedContent.create({
      data: {
        checklistItemId: `${PREFIX}-${row.slug}`,
        contentType: row.type as never,
        slug: `${row.slug}-${PREFIX}`,
        title: row.title,
        payload: { summary: `${row.title}.` },
        authorityLevel: "DIOCESAN",
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  }
  for (const saint of NAMED_SAINTS) {
    const existing = await prisma.publishedContent.findFirst({
      where: { contentType: "SAINT", slug: saint.slug },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.publishedContent.create({
      data: {
        checklistItemId: `${PREFIX}-${saint.slug}`,
        contentType: "SAINT",
        slug: saint.slug,
        title: saint.title,
        payload: { summary: `${saint.title}.` },
        authorityLevel: "DIOCESAN",
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  }
  for (const row of [...ROWS, ...NAMESAKES]) {
    await prisma.publishedContent.create({
      data: {
        checklistItemId: `${PREFIX}-${row.slug}`,
        contentType: row.type as never,
        slug: `${row.slug}-${PREFIX}`,
        title: row.title,
        payload: { summary: row.summary ?? `${row.title}.` },
        authorityLevel: "DIOCESAN",
        isPublished: true,
        publishedAt: new Date(),
      },
    });
  }
});

afterAll(async () => {
  await prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });
});

const titles = (hits: ReadonlyArray<{ title: string; contentType: string }>) =>
  hits.map((hit) => `${hit.contentType}: ${hit.title}`);

describe("the site search's order (real DB)", () => {
  it("finds a title written with accents by its words typed plain, and leads with it", async () => {
    memoClear();
    const results = await searchPublishedPage("quornwick");
    expect(results.indexed).toBe(true);
    // The nearest title first (the shortest that holds the word); the site's own pages,
    // then the churches.
    expect(titles(results.hits)).toEqual([
      "MARIAN_TITLE: Our Lady of Quórnwick",
      "PRAYER: Litany of Our Lady of Quornwick",
      "PRAYER: Quornwick Prayer (O Holy Quornwick)",
      "DEVOTION: The First Saturdays",
      "PARISH: Quornwick",
      "PARISH: Our Lady of Quornwick Church",
    ]);
  });

  it("reads St. as Saint, and keeps an exact church after the site's pages", async () => {
    memoClear();
    const results = await searchPublishedPage("st brennoch");
    // Of two titles as near, the one that opens with the words first.
    expect(titles(results.hits)).toEqual([
      "SAINT: Saint Brennoch",
      "SAINT: Saint Brennoch of Ardloe",
      "PRAYER: Litany of Saint Brennoch",
      "PARISH: St Brennoch",
      "PARISH: St. Brennoch's",
      "PARISH: St. Brennoch Catholic Church",
    ]);
    // The exact match under a heading of its own, then one group per kind.
    expect(results.groups.map((g) => [g.label, g.exact ?? false, g.total])).toEqual([
      ["Exact match", true, 1],
      ["Saint", false, 1],
      ["Prayer", false, 1],
      ["Parish", false, 3],
    ]);
  });

  it("sets aside a leading article, and leads with every exact match of every kind", async () => {
    memoClear();
    expect(titles((await searchPublishedPage("velmorie")).hits).slice(0, 2)).toEqual([
      "DEVOTION: The Velmorie",
      "SAINT: Saint Velmorie of Kass",
    ]);
    const osric = await searchPublishedPage("osric thane");
    expect(titles(osric.hits)).toEqual([
      "SAINT: Saint Osric Thane",
      "DOCTOR: Saint Osric Thane",
      "SAINT: Saint Osric of Thane Hill",
    ]);
    // Both exact matches under one heading, each row keeping its kind; the other saint in
    // the Saints' one group, counted without the exact one: never "Saint" twice, each "1
    // of 2 results".
    expect(
      osric.groups.map((g) => [g.label, g.total, g.items.map((item) => item.typeLabel)]),
    ).toEqual([
      ["Exact match", 2, ["Saint", "Doctor of the Church"]],
      ["Saint", 1, ["Saint"]],
    ]);
  });

  it("suggests the same order, a few of each kind", async () => {
    memoClear();
    const suggestions = await suggestPublished("st brenno", 2);
    expect(suggestions.map((s) => `${s.typeLabel}: ${s.label}`)).toEqual([
      "Saint: Saint Brennoch",
      "Saint: Saint Brennoch of Ardloe",
      "Prayer: Litany of Saint Brennoch",
      "Parish: St Brennoch",
      "Parish: St. Brennoch's",
    ]);
  });

  it("finds a typo only when nothing else answers", async () => {
    const trigram = await prisma.$queryRaw<Array<{ ok: boolean }>>`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') AS ok`;
    if (!trigram[0]?.ok) return;
    memoClear();
    const results = await searchPublishedPage("brennoc");
    expect(results.hits[0]?.title).toBe("Saint Brennoch");
  });
});

describe("the app's search order (real DB)", () => {
  it("leads with the site's pages, then the churches, each with its exact titles first", async () => {
    memoClear();
    const { hits, total } = await searchPublishedRanked("st brennoch");
    expect(total).toBe(6);
    // As on the website: in production, some 243 churches called "St. Joseph" stood
    // between Saint Joseph and the Litany of Saint Joseph.
    expect(hits.map((hit) => [hit.title, hit.tier])).toEqual([
      ["Saint Brennoch", 0],
      ["Saint Brennoch of Ardloe", 1],
      ["Litany of Saint Brennoch", 2],
      ["St Brennoch", 0],
      ["St. Brennoch's", 0],
      ["St. Brennoch Catholic Church", 1],
    ]);
    // A page cut from the middle comes from the same order.
    const second = await searchPublishedRanked("st brennoch", { page: 2, pageSize: 2 });
    expect(second.hits.map((hit) => hit.title)).toEqual([
      "Litany of Saint Brennoch",
      "St Brennoch",
    ]);
  });
});

describe("the saint a name means keeps first place (real DB)", () => {
  // Live: "benedict" opened on Saint Benedict of Nursia, "mark" on Saint Mark the
  // Evangelist; the exact-title rule alone put a bare "Benedict", Pope Mark and Pope
  // Francis first, on /search, in the suggestions and on /saints.
  it.each([
    ["benedict", "Saint Benedict of Nursia"],
    ["mark", "Saint Mark the Evangelist"],
    ["francis", "Saint Francis of Assisi"],
    ["st joseph", "Saint Joseph"],
  ])("opens %s on %s, as an exact match, everywhere", async (query, saint) => {
    memoClear();
    const results = await searchPublishedPage(query);
    expect(results.hits[0]?.title).toBe(saint);
    expect(results.groups[0]?.exact).toBe(true);
    expect(results.groups[0]?.items[0]?.title).toBe(saint);

    expect((await suggestPublished(query, 3))[0]).toMatchObject({ label: saint, exact: true });

    const app = await searchPublishedRanked(query);
    expect(app.hits[0]).toMatchObject({ title: saint, tier: 0 });

    const list = await listPublishedPage("SAINT", { q: query, order: "saints" });
    expect(list.items[0]?.title).toBe(saint);
  });

  it("keeps the bare namesakes among the exact matches, after the saint", async () => {
    memoClear();
    const mark = await searchPublishedPage("mark");
    const exact = mark.groups[0]!.items.map((item) => item.title);
    expect(exact[0]).toBe("Saint Mark the Evangelist");
    expect(exact).toContain("Pope Mark");
    const benedict = await listPublishedPage("SAINT", { q: "benedict", order: "saints" });
    const titlesFound = benedict.items.map((item) => item.title);
    expect(titlesFound.indexOf("Saint Benedict of Nursia")).toBeLessThan(
      titlesFound.indexOf("Benedict"),
    );
  });
});

describe("the lists' own searches (real DB)", () => {
  it("lists the saint that is the name typed first", async () => {
    memoClear();
    const page = await listPublishedPage("SAINT", { q: "brennoch", order: "saints" });
    expect(page.items.map((item) => item.title)).toEqual([
      "Saint Brennoch",
      "Saint Brennoch of Ardloe",
    ]);
  });

  // "anne" listed "Annemund" before "Anne-Marie Javouhey": the shorter title won, though
  // the word only started it.
  it("lists a name holding the word whole before one it only starts, in lists and suggestions", async () => {
    memoClear();
    const page = await listPublishedPage("SAINT", { q: "quellan", order: "saints" });
    expect(page.items.map((item) => item.title)).toEqual([
      "Saint Quellan of Ardo",
      "Saint Quellanor",
    ]);
    const suggestions = await suggestPublished("quellan", 3);
    expect(suggestions.map((s) => s.label)).toEqual(["Saint Quellan of Ardo", "Saint Quellanor"]);
  });

  it("lists the churches whose name is the name typed first, then those that open with it", async () => {
    const page = await listParishPage({ q: "st brennoch" });
    expect(page.items.map((item) => item.title)).toEqual([
      "St Brennoch",
      "St. Brennoch's",
      "St. Brennoch Catholic Church",
    ]);
  });
});

describe("the two readings of a name agree (real DB)", () => {
  it("reads each title in memory as intended", () => {
    for (const row of PARITY) {
      expect(tierInMemory(row.title, row.query), `${row.query} → ${row.title}`).toBe(row.tier);
    }
  });

  it.each(PARITY)("reads $title for $query in SQL as in memory", async (row) => {
    memoClear();
    const { hits } = await searchPublishedRanked(row.query, {
      pageSize: 100,
      types: [row.type as never],
    });
    const hit = hits.find((h) => h.slug === `${row.slug}-${PREFIX}`);
    expect(hit, `${row.query} finds ${row.title}`).toBeDefined();
    expect(hit!.tier).toBe(row.tier);
  });

  it("does not take a church called Blessed Sacrament for an exact Sacrament", async () => {
    memoClear();
    const { hits } = await searchPublishedRanked("sacrament", { pageSize: 100, types: ["PARISH"] });
    expect(hits.filter((h) => h.title === "Blessed Sacrament" && h.tier === 0)).toEqual([]);
  });
});
