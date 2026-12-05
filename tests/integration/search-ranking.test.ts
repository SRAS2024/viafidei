// Integration: the order search results come in, against a real Postgres (owner's item
// 24, "exact matches and relevant results first"). The unit tests pin the SQL the data
// layer builds; this runs it. Every title is made up, so no other row can answer.
//
// Excluded from the default `npm test` run; runs under VITEST_INTEGRATION=1 against an
// isolated test database (see tests/setup.integration.ts).

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { memoClear } from "@/lib/cache/memo";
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
];

beforeAll(async () => {
  await prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });
  for (const row of ROWS) {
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
    // The exact saint and the next saint share their heading.
    expect(results.groups.map((g) => g.label)).toEqual(["Saint", "Prayer", "Parish"]);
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
    expect(osric.groups.map((g) => g.label)).toEqual(["Saint", "Doctor of the Church", "Saint"]);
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
  it("leads with every exact title, the site's before the churches', then the rest", async () => {
    memoClear();
    const { hits, total } = await searchPublishedRanked("st brennoch");
    expect(total).toBe(6);
    expect(hits.map((hit) => [hit.title, hit.tier])).toEqual([
      ["Saint Brennoch", 0],
      ["St Brennoch", 0],
      ["St. Brennoch's", 0],
      ["Saint Brennoch of Ardloe", 1],
      ["Litany of Saint Brennoch", 2],
      ["St. Brennoch Catholic Church", 1],
    ]);
    // A page cut from the middle comes from the same order.
    const second = await searchPublishedRanked("st brennoch", { page: 2, pageSize: 2 });
    expect(second.hits.map((hit) => hit.title)).toEqual([
      "St. Brennoch's",
      "Saint Brennoch of Ardloe",
    ]);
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

  it("lists the churches whose name is the name typed first, then those that open with it", async () => {
    const page = await listParishPage({ q: "st brennoch" });
    expect(page.items.map((item) => item.title)).toEqual([
      "St Brennoch",
      "St. Brennoch's",
      "St. Brennoch Catholic Church",
    ]);
  });
});
