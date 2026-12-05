/**
 * Search (src/lib/data/published.ts).
 *
 * The indexed path needs a real Postgres, so what is pinned here is
 * everything that can go wrong WITHOUT one: the tsquery the data layer builds,
 * that a database with no searchVector column degrades to the old predicate
 * instead of throwing, that results carry human type labels rather than raw
 * enums, and that suggestions are balanced per group (the old implementation
 * took the alphabetically first 120 matches, so small groups never appeared).
 */
import { ChecklistContentType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const findFirst = vi.fn();
const count = vi.fn();
const queryRaw = vi.fn();

vi.mock("@/lib/db/client", () => ({
  prisma: {
    publishedContent: {
      findMany: (...args: unknown[]) => findMany(...args),
      findFirst: (...args: unknown[]) => findFirst(...args),
      count: (...args: unknown[]) => count(...args),
      groupBy: vi.fn(),
    },
    $queryRaw: (...args: unknown[]) => queryRaw(...args),
  },
}));

import { memoClear } from "@/lib/cache/memo";
import {
  translateTypeLabel,
  typeLabelTranslations,
} from "@/lib/content-shared/content-type-labels";
import { createTranslator } from "@/lib/i18n/translator";
import {
  contentTypeLabel,
  searchPublished,
  searchPublishedPage,
  suggestPublished,
  toTsQueryText,
} from "@/lib/data/published";
import {
  exactParishPattern,
  exactTitlePattern,
  phraseTitlePattern,
} from "@/lib/data/search-patterns";

/** The capability probe is the first raw query every search makes. */
function withCapabilities(vector: boolean, trigram = vector) {
  queryRaw.mockImplementation((sql: { strings?: string[] }) => {
    const text = (sql.strings ?? []).join(" ");
    if (text.includes("information_schema.columns")) {
      return Promise.resolve([{ vector, trigram }]);
    }
    return Promise.resolve([]);
  });
}

/**
 * The capability probe, then these counts for the GROUP BY, and no rows: enough for the
 * results page to ask for its rows (with no count it tries the query as a typo instead).
 */
function withCounts(counts: Array<{ contentType: string; subtype: string | null; total: bigint }>) {
  queryRaw.mockImplementation((sql: { strings?: string[] }) => {
    const text = (sql.strings ?? []).join(" ");
    if (text.includes("information_schema.columns")) {
      return Promise.resolve([{ vector: true, trigram: true }]);
    }
    return Promise.resolve(text.includes("GROUP BY") ? counts : []);
  });
}

/** Every parameter value the data layer interpolated into a raw query. */
function rawValues(): unknown[] {
  return queryRaw.mock.calls.flatMap((c) => (c[0] as { values?: unknown[] })?.values ?? []);
}

/** The queries for rows to show, leaving out the lookup of which saints are duplicates. */
function rowQueries(): Array<Record<string, unknown>> {
  return findMany.mock.calls
    .map(([args]) => args as Record<string, unknown>)
    .filter((args) => "take" in args);
}

/** The SQL text of every raw query the data layer issued. */
function rawSql(): string {
  return queryRaw.mock.calls
    .map((c) => ((c[0] as { strings?: string[] })?.strings ?? []).join(" "))
    .join("\n");
}

beforeEach(() => {
  vi.clearAllMocks();
  memoClear();
});

describe("a search with no letters or digits in it", () => {
  it.each(["%", "_", "%%", "__", "!!", "-", "%_%"])("finds nothing for %s", async (q) => {
    withCapabilities(true);
    const results = await searchPublishedPage(q);
    expect(results.total).toBe(0);
    expect(results.hits).toEqual([]);
    // It never reaches a pattern, where these two mean "anything".
    expect(queryRaw).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("asks nothing of the database for suggestions either", async () => {
    withCapabilities(true);
    await expect(suggestPublished("%%")).resolves.toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
  });
});

describe("LIKE wildcards in a search with words in it", () => {
  it("are literal in the indexed path's title prefix", async () => {
    withCapabilities(true);
    await searchPublishedPage("50%_off");
    expect(rawValues()).toContain("50\\%\\_off%");
    expect(rawValues()).not.toContain("50%_off%");
  });

  it("are literal in the fallback, for the rows and the count alike", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    await searchPublishedPage("50%_off");
    for (const args of [rowQueries()[0]!, count.mock.calls[0]![0]]) {
      expect((args as { where: { OR: unknown[] } }).where.OR).toEqual([
        { title: { contains: "50\\%\\_off", mode: "insensitive" } },
        { slug: { contains: "50\\%\\_off", mode: "insensitive" } },
      ]);
    }
  });
});

describe("a saint published twice", () => {
  /** The canonical records are live, so every duplicate of them is hidden. */
  function withLiveCanonicals() {
    findMany.mockImplementation(async (args: { take?: number }) =>
      args.take === undefined
        ? [
            { slug: "saint-dismas", title: "Saint Dismas, the Good Thief" },
            { slug: "saint-penitent-thief", title: "Penitent Thief" },
            { slug: "saint-peter-liu", title: "Saint Peter Liu" },
          ]
        : [],
    );
  }

  /**
   * Every array of slugs handed to the SQL, leaving out the saint list's own order, which
   * names every ranked saint, duplicates included, to keep the list's precedence in search.
   */
  const slugLists = () =>
    (rawValues().filter(Array.isArray) as string[][]).filter(
      (slugs) => slugs[0] !== "saint-blessed-virgin-mary",
    );

  it("is left out of a search, its count and its groups", async () => {
    withCapabilities(true);
    withLiveCanonicals();
    await searchPublishedPage("good thief");
    expect(rawSql()).toContain("\"contentType\" = 'SAINT'");
    expect(rawSql()).toContain('"slug" = ANY(');
    // The filter and the rows use one predicate: a count that held him would lie.
    const hidden = slugLists().filter((slugs) => slugs.includes("saint-penitent-thief"));
    expect(hidden.length).toBeGreaterThanOrEqual(2);
    for (const slugs of hidden) expect(slugs).toContain("saint-peter-lieou");
  });

  it("still leads a search for his name to the saint, first of all", async () => {
    withCounts([{ contentType: "SAINT", subtype: null, total: 1n }]);
    withLiveCanonicals();
    await searchPublishedPage("Penitent Thief");
    expect(slugLists().filter((slugs) => slugs.includes("saint-dismas")).length).toBeGreaterThan(0);
    // Named whole, he is an exact match: the first branch of the ranking's tier.
    expect(rawSql()).toMatch(
      /\(CASE\s+WHEN \("contentType" = 'SAINT'::"ChecklistContentType" AND "slug" = ANY\(.*\)\) THEN 0/s,
    );
  });

  it("is reached by part of his name, as it is typed", async () => {
    withCapabilities(true);
    withLiveCanonicals();
    await suggestPublished("penitent th");
    expect(slugLists().some((slugs) => slugs.includes("saint-dismas"))).toBe(true);
  });

  it("is not reached by a word that is not in his name", async () => {
    withCapabilities(true);
    withLiveCanonicals();
    await searchPublishedPage("thieves");
    expect(slugLists().some((slugs) => slugs.includes("saint-dismas"))).toBe(false);
  });

  it("leads the fallback to the saint too", async () => {
    withCapabilities(false);
    withLiveCanonicals();
    count.mockResolvedValue(0);
    await searchPublishedPage("Penitent Thief");
    const { OR } = rowQueries()[0]!.where as { OR: Array<Record<string, unknown>> };
    expect(OR).toContainEqual({ contentType: "SAINT", slug: { in: ["saint-dismas"] } });
  });

  it("is left out of the suggestions", async () => {
    withCapabilities(true);
    withLiveCanonicals();
    await suggestPublished("penitent thief");
    expect(slugLists().some((slugs) => slugs.includes("saint-penitent-thief"))).toBe(true);
  });

  it("is left out of the fallback, for the rows and the count alike", async () => {
    withCapabilities(false);
    withLiveCanonicals();
    count.mockResolvedValue(0);
    await searchPublishedPage("thief");
    for (const args of [rowQueries()[0]!, count.mock.calls[0]![0]]) {
      const { NOT } = (args as { where: { NOT: { contentType: string; slug: { in: string[] } } } })
        .where;
      expect(NOT.contentType).toBe("SAINT");
      expect(NOT.slug.in).toContain("saint-penitent-thief");
    }
  });

  it("is not found by a pasted slug either", async () => {
    withCapabilities(false);
    withLiveCanonicals();
    count.mockResolvedValue(0);
    findFirst.mockResolvedValue(null);
    await searchPublishedPage("saint-penitent-thief");
    const { NOT } = findFirst.mock.calls[0]![0].where as { NOT: { slug: { in: string[] } } };
    expect(NOT.slug.in).toContain("saint-penitent-thief");
  });

  it("stays in search when its better record is withdrawn, so a saint can never vanish", async () => {
    withCapabilities(true);
    findMany.mockResolvedValue([{ slug: "saint-peter-liu", title: "Saint Peter Liu" }]);
    await searchPublishedPage("good thief");
    const hidden = slugLists().filter((slugs) => slugs.includes("saint-peter-lieou"));
    expect(hidden.length).toBeGreaterThan(0);
    for (const slugs of hidden) expect(slugs).not.toContain("saint-penitent-thief");
  });
});

describe("a church's name in search", () => {
  const church = {
    id: "1",
    contentType: "PARISH",
    slug: "saint-rose",
    title: "Saint Rose of Lima Catholic Church;Iglesia Católica Santa Rosa de Lima",
    subtitle: null,
    subtype: "parish",
  };
  const shown = "Saint Rose of Lima Catholic Church (Iglesia Católica Santa Rosa de Lima)";

  it("reads as the directory shows it, in the results and the suggestions", async () => {
    withCapabilities(false);
    findMany.mockImplementation(async (args: { take?: number }) =>
      args.take === undefined ? [] : [church],
    );
    count.mockResolvedValue(1);
    expect((await searchPublishedPage("rose")).hits[0]!.title).toBe(shown);
    memoClear();
    expect((await suggestPublished("rose"))[0]!.label).toBe(shown);
  });
});

describe("a title's whole words in the search's ranking", () => {
  it("reads St. and Saint as one word, and does not require either", async () => {
    withCounts([{ contentType: "SAINT", subtype: null, total: 3n }]);
    await searchPublishedPage("st. peter");
    const values = rawValues();
    // Found by either spelling…
    expect(values).toContain("(saint | st) & peter");
    // …held together in a title by either spelling…
    expect(values).toContainEqual(
      expect.arrayContaining(["% saint peter %", "% st peter %", "% saint peters %"]),
    );
    // …and a saint the list names needs only his name: "Peter the Apostle" answers.
    expect(values).toContain(phraseTitlePattern(["peter"], false));
  });

  it("reads every other word as the titles fold it", async () => {
    withCounts([{ contentType: "PRAYER", subtype: null, total: 3n }]);
    await searchPublishedPage("Hail Mary");
    // The words together, a plural or possessive on any of them ("St. Joseph's Table"
    // for "saint joseph table", as the lists read it in memory).
    expect(rawValues()).toContainEqual([
      "% hail mary %",
      "% hail marys %",
      "% hails mary %",
      "% hails marys %",
    ]);
    expect(rawValues()).toContain(exactTitlePattern(["hail", "mary"]));
  });

  it("puts the site's own pages before the parishes named after them", async () => {
    // Thirty of the site's pages and fifty churches answer "fatima".
    withCounts([
      { contentType: "MARIAN_TITLE", subtype: null, total: 30n },
      { contentType: "PARISH", subtype: "parish", total: 50n },
    ]);
    await searchPublishedPage("fatima");
    // The first page holds only the site's pages: no church is ranked for it.
    let rows = queryRaw.mock.calls
      .map(([sql]) => sql as { strings: string[]; values: unknown[] })
      .filter((sql) => sql.strings.join(" ").includes("LIMIT"));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.strings.join(" ")).toContain(
      `"contentType" <> 'PARISH'::"ChecklistContentType"`,
    );
    expect(rows[0]!.values.slice(-2)).toEqual([25, 0]);

    // The second page ends the site's pages and opens the churches.
    vi.clearAllMocks();
    memoClear();
    withCounts([
      { contentType: "MARIAN_TITLE", subtype: null, total: 30n },
      { contentType: "PARISH", subtype: "parish", total: 50n },
    ]);
    await searchPublishedPage("fatima", { page: 2 });
    rows = queryRaw.mock.calls
      .map(([sql]) => sql as { strings: string[]; values: unknown[] })
      .filter((sql) => sql.strings.join(" ").includes("LIMIT"));
    expect(rows).toHaveLength(2);
    const site = rows.find((sql) => sql.strings.join(" ").includes(`<> 'PARISH'`))!;
    const parishes = rows.find((sql) => sql.strings.join(" ").includes(`= 'PARISH'::`))!;
    expect(site.values.slice(-2)).toEqual([5, 25]);
    expect(parishes.values.slice(-2)).toEqual([20, 0]);
  });

  it("answers a bare name with the saint the site calls Saint", async () => {
    // Migration 0070 named "Nicodemus" "Saint Nicodemus": he is what "nicodemus" names
    // exactly, or a lesser Nicodemus outranks him.
    withCapabilities(true);
    await suggestPublished("nicodemus");
    expect(rawValues()).toContain(exactTitlePattern(["nicodemus"]));
    expect(exactTitlePattern(["nicodemus"])).toContain("(?:saints?|sts?\\.?|blessed");
  });

  it("keeps the saint list's order among the saints it names, in suggestions and search", async () => {
    withCounts([{ contentType: "SAINT", subtype: null, total: 3n }]);
    await suggestPublished("mary");
    await searchPublishedPage("mary");
    const ranked = rawValues().filter(
      (value) => Array.isArray(value) && value[0] === "saint-blessed-virgin-mary",
    );
    expect(ranked.length).toBeGreaterThanOrEqual(2);
    expect(rawSql()).toContain(`split_part("title", ',', 1) ~*`);
    // Right after the exact titles, before every other tier.
    expect(rawSql()).toMatch(
      /CASE WHEN "tier" = 0 THEN 0 ELSE 1 END,\s+"named" ASC NULLS LAST,\s+"tier" ASC/,
    );
  });

  it("finds a title written with accents by its words typed plain", async () => {
    // "fatima" never met "Our Lady of Fátima": the search vector keeps the accent.
    queryRaw.mockImplementation((sql: { strings?: string[] }) => {
      const text = (sql.strings ?? []).join(" ");
      if (text.includes("information_schema.columns")) {
        return Promise.resolve([{ vector: true, trigram: true }]);
      }
      return Promise.resolve(
        text.includes("GROUP BY")
          ? [{ contentType: "MARIAN_TITLE", subtype: null, total: 1n }]
          : [],
      );
    });
    findMany.mockImplementation(async (args: { where?: { NOT?: { contentType?: string } } }) =>
      args.where?.NOT?.contentType === "PARISH"
        ? [
            { id: "fatima", contentType: "MARIAN_TITLE", title: "Our Lady of Fátima" },
            { id: "lourdes", contentType: "MARIAN_TITLE", title: "Our Lady of Lourdes" },
            { id: "lujan", contentType: "MARIAN_TITLE", title: "Our Lady of Luján" },
          ]
        : [],
    );
    await searchPublishedPage("fatima");
    expect(rawSql()).toContain(`"id" = ANY(`);
    // Only the titles written with accents are held for this, and only those that answer.
    expect(rawValues()).toContainEqual(["fatima"]);
  });

  it("finds a typo only when nothing else answers", async () => {
    withCapabilities(true);
    await searchPublishedPage("aquinis");
    const sql = rawSql();
    // The first count reads the words; the second, after nothing answered, the typo.
    expect(sql).toContain('"searchVector" @@');
    expect(sql).toContain('<% "title"');
    expect(sql.indexOf('"searchVector" @@')).toBeLessThan(sql.indexOf('<% "title"'));
    // A title merely like the query never joins a search that found something.
    expect(sql).not.toMatch(/"title" % /);
  });

  it("ranks the parish directory's churches by their names, without a pattern each", () => {
    // "church" finds 200,000 of them; an exact name is found from the trigram index.
    // The name before a bracket counts, as the directory reads it.
    expect(exactParishPattern(["saint", "joseph"])).toBe(
      String.raw`^(the |an? )?((saints?|sts?\.?|blessed) )*(saint|st\.?)[^[:alnum:]]+joseph(['’]?s)?( *\(.*\))?$`,
    );
    expect(exactParishPattern(["fátima"])).toBeNull();
    // "Blessed Sacrament" names a thing: a church by that name is not "Sacrament".
    expect(exactParishPattern(["sacrament"])).toBe(
      String.raw`^(the |an? )?((saints?|sts?\.?) )*sacrament(['’]?s)?( *\(.*\))?$`,
    );
  });
});

describe("toTsQueryText", () => {
  it("ANDs the words and prefix-matches the last one for autocomplete", () => {
    expect(toTsQueryText("st john")).toBe("(saint | st) & john:*");
    expect(toTsQueryText("john st")).toBe("john & st:*");
  });

  it("does not prefix-expand when the caller asks for whole words", () => {
    expect(toTsQueryText("st john", false)).toBe("(saint | st) & john");
  });

  it("treats a pasted slug as words, so 'our-father' finds 'Our Father'", () => {
    expect(toTsQueryText("our-father", false)).toBe("our & father");
  });

  it("drops punctuation entirely — nothing reaches to_tsquery that could break it", () => {
    expect(toTsQueryText("mary & !joseph:*", false)).toBe("mary & joseph");
    expect(toTsQueryText("   ")).toBe("");
    expect(toTsQueryText("!!!")).toBe("");
  });

  it("keeps non-ASCII letters (Ælfheah, Thérèse) rather than stripping them", () => {
    // …and seeks them without their accents too, as a title may write them.
    expect(toTsQueryText("Thérèse", false)).toBe("(Thérèse | therese)");
    expect(toTsQueryText("fátima")).toBe("(fátima:* | fatima:*)");
    expect(toTsQueryText("Ælfheah", false)).toBe("(Ælfheah | aelfheah)");
    expect(toTsQueryText("성당", false)).toBe("성당");
  });
});

describe("searchPublishedPage without the search column", () => {
  it("falls back to the previous predicate instead of failing", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([
      {
        id: "1",
        contentType: "MARIAN_TITLE",
        slug: "our-lady-of-guadalupe",
        title: "Our Lady of Guadalupe",
        subtitle: "Patroness of the Americas",
        subtype: null,
      },
    ]);
    count.mockResolvedValue(1);

    const result = await searchPublishedPage("guadalupe");
    expect(result.indexed).toBe(false);
    expect(result.total).toBe(1);
    // Raw enums never reach the page.
    expect(result.hits[0].typeLabel).toBe("Our Lady");
    expect(result.hits[0].href).toBe("/our-lady/our-lady-of-guadalupe");
    expect(result.groups[0].label).toBe("Our Lady");
  });

  it("reports the true total, not the size of the page", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(512);
    const result = await searchPublishedPage("mary", { pageSize: 25 });
    expect(result.total).toBe(512);
    expect(result.pageCount).toBe(Math.ceil(512 / 25));
  });

  it("still resolves a pasted slug that matched nothing as words", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    findFirst.mockResolvedValue({
      id: "9",
      contentType: "PRAYER",
      slug: "our-father",
      title: "Our Father",
      subtitle: "The Lord's Prayer",
      subtype: null,
    });
    const result = await searchPublishedPage("our-father");
    expect(result.hits.map((h) => h.slug)).toEqual(["our-father"]);
    expect(result.total).toBe(1);
  });

  it("returns nothing for an empty query without querying at all", async () => {
    const result = await searchPublishedPage("   ");
    expect(result.hits).toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("searchPublished keeps its (query, limit) signature for the worker's verifier", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([
      {
        id: "1",
        contentType: "PRAYER",
        slug: "our-father",
        title: "Our Father",
        subtitle: null,
        subtype: null,
      },
    ]);
    count.mockResolvedValue(1);
    const hits = await searchPublished("our father", 50);
    expect(hits.map((h) => h.slug)).toEqual(["our-father"]);
    expect(rowQueries()[0]!.take).toBe(50);
  });
});

describe("searchPublishedPage's groups", () => {
  /** A row of the indexed query, as the raw SQL returns it. */
  const row = (id: string, contentType: string, subtype: string | null = null) => ({
    id,
    contentType,
    slug: `slug-${id}`,
    title: `Title ${id}`,
    subtitle: null,
    subtype,
    rank: 1,
  });

  type Counts = Array<{ contentType: string; subtype: string | null; total: bigint }>;

  /** The capability probe, then the count by type, the exact ones by type, the hits. */
  function withIndexedResults(counts: Counts, hits: unknown[], exact: Counts = []) {
    queryRaw.mockImplementation((sql: { strings?: string[] }) => {
      const text = (sql.strings ?? []).join(" ");
      if (text.includes("information_schema.columns")) {
        return Promise.resolve([{ vector: true, trigram: true }]);
      }
      if (text.includes("GROUP BY")) {
        return Promise.resolve(text.includes('WHERE "tier" = 0') ? exact : counts);
      }
      return Promise.resolve(hits);
    });
  }

  it("says each group's total across all pages, not its rows on this page", async () => {
    withIndexedResults(
      [
        { contentType: "PRAYER", subtype: "marian", total: 20n },
        { contentType: "PRAYER", subtype: "devotional", total: 4n },
        { contentType: "SAINT", subtype: null, total: 5n },
      ],
      [row("1", "PRAYER", "marian"), row("2", "PRAYER", "devotional"), row("3", "SAINT")],
    );
    const result = await searchPublishedPage("rosary", { pageSize: 3 });
    expect(result.total).toBe(29);
    expect(result.pageCount).toBe(10);
    expect(result.groups.map((g) => [g.label, g.items.length, g.total])).toEqual([
      ["Prayer", 2, 24],
      ["Saint", 1, 5],
    ]);
  });

  it("keeps a heading true of every row: a Litany is not filed under a Prayer", async () => {
    // The heading was the first row's label, so whichever came first named them all.
    withIndexedResults(
      [
        { contentType: "PRAYER", subtype: "litany", total: 1n },
        { contentType: "PRAYER", subtype: "marian", total: 2n },
        { contentType: "MARIAN_TITLE", subtype: null, total: 1n },
        { contentType: "APPARITION", subtype: "approved", total: 1n },
      ],
      [
        row("1", "PRAYER", "litany"),
        row("2", "PRAYER", "marian"),
        row("3", "MARIAN_TITLE"),
        row("4", "APPARITION", "approved"),
        row("5", "PRAYER", "marian"),
      ],
    );
    const result = await searchPublishedPage("lourdes");
    expect(
      result.groups.map((g) => [g.label, g.total, g.items.map((item) => item.typeLabel)]),
    ).toEqual([
      ["Litany", 1, ["Litany"]],
      ["Prayer", 2, ["Prayer", "Prayer"]],
      ["Our Lady", 1, ["Our Lady"]],
      ["Apparition", 1, ["Apparition"]],
    ]);
    for (const group of result.groups) {
      for (const item of group.items) expect(item.typeLabel).toBe(group.label);
    }
  });

  it("counts by kind in the query it already makes, and the exact ones from the same match", async () => {
    withIndexedResults([{ contentType: "PRAYER", subtype: null, total: 3n }], []);
    await searchPublishedPage("rosary");
    const sql = rawSql();
    // The totals by kind, and the exact matches among the site's pages by kind.
    expect(sql.match(/GROUP BY/g)).toHaveLength(2);
    expect(sql).toMatch(/AS hit\s+WHERE "tier" = 0\s+GROUP BY "contentType", "subtype"/);
    expect(sql).not.toMatch(/SELECT count\(\*\)::bigint AS total FROM "PublishedContent"/);
  });

  const hit = (id: string, contentType: string, tier: number, subtype: string | null = null) => ({
    ...row(id, contentType, subtype),
    tier,
  });

  it("leads with the exact matches of every kind under one heading, then one group per kind", async () => {
    // "thomas aquinas": the saint and the Doctor of the Church are both what was typed.
    // One group per label put four other saints between them; a group for each half of
    // the Saints then showed "Saint" twice, each "1 of 2 results".
    withIndexedResults(
      [
        { contentType: "SAINT", subtype: null, total: 2n },
        { contentType: "DOCTOR", subtype: null, total: 1n },
        { contentType: "PRAYER", subtype: null, total: 1n },
      ],
      [hit("1", "SAINT", 0), hit("2", "DOCTOR", 0), hit("3", "PRAYER", 1), hit("4", "SAINT", 4)],
      [
        { contentType: "SAINT", subtype: null, total: 1n },
        { contentType: "DOCTOR", subtype: null, total: 1n },
      ],
    );
    const result = await searchPublishedPage("thomas aquinas");
    expect(
      result.groups.map((g) => [
        g.label,
        g.exact ?? false,
        g.items.map((item) => item.id),
        g.total,
      ]),
    ).toEqual([
      ["Exact match", true, ["1", "2"], 2],
      ["Prayer", false, ["3"], 1],
      // Two saints in all, one of them exact: this group holds the one other.
      ["Saint", false, ["4"], 1],
    ]);
    // Each exact row keeps its own kind, which the page shows on the row.
    expect(result.groups[0]!.items.map((item) => item.typeLabel)).toEqual([
      "Saint",
      "Doctor of the Church",
    ]);
  });

  it("never shows a kind's heading twice, and counts each without the exact ones", async () => {
    // "angelus", 9 results on one page: Devotion "1 of 2", Prayer "1 of 2", …, then
    // Prayer "1 of 2" and Devotion "1 of 2" again.
    withIndexedResults(
      [
        { contentType: "DEVOTION", subtype: null, total: 2n },
        { contentType: "PRAYER", subtype: null, total: 2n },
        { contentType: "GUIDE", subtype: null, total: 1n },
      ],
      [
        hit("1", "DEVOTION", 0),
        hit("2", "PRAYER", 0),
        hit("3", "GUIDE", 2),
        hit("4", "PRAYER", 2),
        hit("5", "DEVOTION", 4),
      ],
      [
        { contentType: "DEVOTION", subtype: null, total: 1n },
        { contentType: "PRAYER", subtype: null, total: 1n },
      ],
    );
    const result = await searchPublishedPage("angelus");
    const labels = result.groups.map((g) => g.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(result.groups.map((g) => [g.label, g.items.length, g.total])).toEqual([
      ["Exact match", 2, 2],
      ["Guide", 1, 1],
      ["Prayer", 1, 1],
      ["Devotion", 1, 1],
    ]);
  });

  it("puts an exact match apart from the rest of its kind", async () => {
    withIndexedResults(
      [{ contentType: "SAINT", subtype: null, total: 3n }],
      [hit("1", "SAINT", 0), hit("2", "SAINT", 1), hit("3", "SAINT", 2)],
      [{ contentType: "SAINT", subtype: null, total: 1n }],
    );
    const result = await searchPublishedPage("joseph");
    expect(result.groups.map((g) => [g.label, g.items.length, g.total])).toEqual([
      ["Exact match", 1, 1],
      ["Saint", 2, 2],
    ]);
  });

  it("counts the exact matches across every page, where they run past this one", async () => {
    withIndexedResults(
      [{ contentType: "SAINT", subtype: null, total: 40n }],
      [hit("1", "SAINT", 0), hit("2", "SAINT", 0)],
      [{ contentType: "SAINT", subtype: null, total: 30n }],
    );
    const result = await searchPublishedPage("john", { pageSize: 2 });
    expect(result.groups.map((g) => [g.label, g.items.length, g.total])).toEqual([
      ["Exact match", 2, 30],
    ]);
  });

  it("keeps an exact church after the site's pages", async () => {
    withIndexedResults(
      [
        { contentType: "MARIAN_TITLE", subtype: null, total: 1n },
        { contentType: "PARISH", subtype: "parish", total: 1n },
      ],
      [hit("1", "MARIAN_TITLE", 1), hit("2", "PARISH", 0)],
    );
    const result = await searchPublishedPage("fatima");
    expect(result.groups.map((g) => g.label)).toEqual(["Our Lady", "Parish"]);
  });

  it("does not claim a total the unindexed path has not counted", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([row("1", "SAINT"), row("2", "SAINT")]);
    count.mockResolvedValue(40);
    const many = await searchPublishedPage("mary", { pageSize: 2 });
    expect(many.groups[0].total).toBeNull();

    count.mockResolvedValue(2);
    const few = await searchPublishedPage("mary", { pageSize: 25 });
    expect(few.groups[0].total).toBe(2);
  });

  it("counts a pasted slug's one row", async () => {
    withCapabilities(true);
    findFirst.mockResolvedValue(row("9", "PRAYER"));
    const result = await searchPublishedPage("our-father");
    expect(result.total).toBe(1);
    expect(result.groups[0].total).toBe(1);
    // An address is exactly what was asked for.
    expect(result.groups[0].exact).toBe(true);
  });
});

describe("the saint a name typed means", () => {
  /** The saint list's own records, as the lookup of the saints it names reads them. */
  const NAMED = [
    { slug: "saint-blessed-virgin-mary", title: "The Blessed Virgin Mary" },
    { slug: "saint-joseph", title: "Saint Joseph" },
    { slug: "saint-peter", title: "Saint Peter the Apostle" },
    { slug: "saint-john-the-apostle", title: "John the Evangelist" },
    { slug: "saint-francis-of-assisi", title: "Saint Francis of Assisi" },
    { slug: "saint-benedict-of-nursia", title: "Saint Benedict of Nursia" },
    { slug: "saint-francis-xavier", title: "Saint Francis Xavier" },
    { slug: "saint-mark-the-evangelist", title: "Saint Mark the Evangelist" },
  ];

  /**
   * The saints each search counted as exact: the short list of slugs its tier reads
   * (`isSaintAmong`), not the saint list's whole order, which every search also carries.
   */
  function exactSaints(): string[] {
    const known = new Set(NAMED.map((row) => row.slug));
    const lists = rawValues().filter(
      (value): value is string[] =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.length < 5 &&
        value.every((v) => known.has(String(v))),
    );
    return [...new Set(lists.flat())];
  }

  beforeEach(() => {
    // A count, so the page goes on to read its rows, whose tier names the exact saints.
    withCounts([{ contentType: "SAINT", subtype: null, total: 1n }]);
    findMany.mockImplementation((args: { where?: { slug?: { in?: string[] } } }) => {
      const asked = args?.where?.slug?.in;
      return Promise.resolve(asked ? NAMED.filter((row) => asked.includes(row.slug)) : []);
    });
  });

  // Live: "benedict" opened on "Benedict" (d. 732), "mark" on Pope Mark, "francis" on
  // Pope Francis, where the site had always opened on the saint the name means.
  it.each([
    ["benedict", "saint-benedict-of-nursia"],
    ["mark", "saint-mark-the-evangelist"],
    ["francis", "saint-francis-of-assisi"],
    ["st joseph", "saint-joseph"],
    ["Saint Mark", "saint-mark-the-evangelist"],
    ["john", "saint-john-the-apostle"],
    ["mary", "saint-blessed-virgin-mary"],
  ])("counts the saint %s means as an exact match", async (query, slug) => {
    await searchPublishedPage(query);
    expect(exactSaints()).toEqual([slug]);
  });

  it("does so in the suggestions and the saint list's own search too", async () => {
    await suggestPublished("francis");
    expect(exactSaints()).toEqual(["saint-francis-of-assisi"]);
    queryRaw.mockClear();
    // The list counts its matches first, and reads its rows only when there are some.
    queryRaw.mockImplementation((sql: { strings?: string[] }) => {
      const text = (sql.strings ?? []).join(" ");
      if (text.includes("information_schema.columns")) {
        return Promise.resolve([{ vector: true, trigram: true }]);
      }
      return Promise.resolve(text.includes("count(*)") ? [{ total: 1n }] : []);
    });
    const { listPublishedPage } = await import("@/lib/data/published");
    await listPublishedPage("SAINT", { q: "benedict", order: "saints" });
    expect(exactSaints()).toEqual(["saint-benedict-of-nursia"]);
  });

  it("names no saint for a word still being typed, or for an epithet", async () => {
    await suggestPublished("mar");
    await searchPublishedPage("the apostle");
    await searchPublishedPage("of assisi");
    expect(exactSaints()).toEqual([]);
  });
});

describe("suggestPublished", () => {
  it("ignores queries shorter than two characters", async () => {
    expect(await suggestPublished("m")).toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("asks each content type for its own best rows (no group starvation)", async () => {
    withCapabilities(true);
    queryRaw.mockImplementation((sql: { strings?: string[] }) => {
      const text = (sql.strings ?? []).join(" ");
      if (text.includes("information_schema.columns")) {
        return Promise.resolve([{ vector: true, trigram: true }]);
      }
      expect(text).toContain('PARTITION BY "contentType"');
      return Promise.resolve([
        {
          id: "1",
          contentType: "MARIAN_TITLE",
          slug: "mary-undoer-of-knots",
          title: "Mary, Undoer of Knots",
          subtitle: "A Marian title",
          subtype: null,
          rank: 3,
        },
      ]);
    });
    const suggestions = await suggestPublished("mar", 2);
    expect(suggestions[0]).toMatchObject({
      group: "apparitions",
      label: "Mary, Undoer of Knots",
      typeLabel: "Our Lady",
      href: "/our-lady/mary-undoer-of-knots",
      subtitle: "A Marian title",
    });
  });

  it("caps each group in JS when the indexed path is unavailable", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        id: `s${i}`,
        contentType: "SAINT",
        slug: `saint-${i}`,
        title: `Saint ${i}`,
        subtitle: null,
        subtype: null,
      })).concat([
        {
          id: "p1",
          contentType: "PRAYER",
          slug: "hail-mary",
          title: "Hail Mary",
          subtitle: null,
          subtype: null,
        },
      ]),
    );
    const suggestions = await suggestPublished("mar", 2);
    expect(suggestions.filter((s) => s.group === "saints")).toHaveLength(2);
    // The small group still survives the cap.
    expect(suggestions.some((s) => s.group === "prayers")).toBe(true);
  });
});

describe("the ranking expression the indexed path builds", () => {
  it("sends Postgres real word-boundary escapes, not the letters m and M", async () => {
    // `\m` is not a JavaScript escape: in a plain template literal it collapses to a
    // bare `m`. The +2 boost of an earlier ranking shipped as the pattern `ymaryy` this
    // way and never fired for any row.
    withCounts([{ contentType: "PRAYER", subtype: null, total: 3n }]);
    await searchPublishedPage("mary");
    const patterns = rawValues()
      .map(String)
      .filter((v) => v.includes("[mM"));
    expect(patterns.length).toBeGreaterThan(0);
    for (const pattern of patterns) expect(pattern).toContain("\\M");
  });

  it("drops every pattern when the query has no words", async () => {
    withCapabilities(true);
    await searchPublishedPage("!!!");
    expect(queryRaw).not.toHaveBeenCalled();
  });
});

describe("searchCapabilities probes the whole mechanism", () => {
  it("requires the trigger as well as the column", async () => {
    // "column exists, trigger does not" leaves every searchVector NULL, so `@@`
    // matches nothing and search goes silently and totally dark while still
    // reporting indexed=true. Probing only the column could not see that.
    withCapabilities(true);
    await searchPublishedPage("mary");
    const sql = rawSql();
    expect(sql).toContain("pg_trigger");
    expect(sql).toContain("PublishedContent_searchVector_tgr");
    expect(sql).toContain("tgisinternal");
    // …and the column probe is scoped to the public schema.
    expect(sql).toContain("table_schema = 'public'");
  });
});

describe("suggestPublished does not double-query on a genuine no-match", () => {
  it("runs the unindexed fallback ONLY when the indexed query failed", async () => {
    // `rows.length === 0` cannot tell "the query threw" from "nothing matched",
    // so every no-match keystroke in the header autocomplete used to pay for
    // the indexed LATERAL query AND a 200-row `contains` scan of the table.
    withCapabilities(true);
    findMany.mockResolvedValue([]);
    const none = await suggestPublished("zzzz", 2);
    expect(none).toEqual([]);
    expect(rowQueries()).toEqual([]);

    // …and a query that actually throws still falls back.
    queryRaw.mockImplementation((sql: { strings?: string[] }) => {
      const text = (sql.strings ?? []).join(" ");
      if (text.includes("information_schema.columns")) {
        return Promise.resolve([{ vector: true, trigram: true }]);
      }
      return Promise.reject(new Error("relation does not exist"));
    });
    memoClear();
    await suggestPublished("zzzz", 2);
    expect(findMany).toHaveBeenCalled();
  });
});

describe("rows tied on rank and title", () => {
  // Two parishes of one name tie on both. Each page's query ordered them its own way,
  // so one showed on two pages and the other on none, behind a count that added up.
  it("are settled by the id in the indexed search", async () => {
    withCounts([{ contentType: "PARISH", subtype: "parish", total: 60n }]);
    await searchPublishedPage("baptism", { page: 2 });
    expect(rawSql()).toMatch(/"rank" DESC,\s+"title" ASC,\s+"id" ASC\s+LIMIT/);
  });

  it("are settled by the id in the fallback", async () => {
    withCapabilities(false);
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    await searchPublishedPage("baptism", { page: 2 });
    expect(rowQueries()[0]!.orderBy).toEqual([{ title: "asc" }, { id: "asc" }]);
  });

  it("are settled by the id in the suggestions, per group and overall", async () => {
    withCapabilities(true);
    await suggestPublished("baptism");
    const sql = rawSql();
    // Within each kind, as the window numbers them…
    expect(sql).toMatch(
      /PARTITION BY "contentType" ORDER BY CASE WHEN "tier" = 0[^]*?"title" ASC,\s+"id" ASC\)/,
    );
    // …and across them.
    expect(sql).toMatch(/WHERE "place" <= [^]*?"title" ASC,\s+"id" ASC/);
  });
});

describe("contentTypeLabel", () => {
  it("has a translation for every label it can return", () => {
    const es = typeLabelTranslations(createTranslator("es"));
    const en = createTranslator("en");
    for (const type of Object.values(ChecklistContentType)) {
      const label = contentTypeLabel(type);
      expect(es[label], type).toBeTruthy();
      // In English it reads as the data layer has it, so nothing changes for this reader.
      expect(translateTypeLabel(label, en), type).toBe(label);
    }
    expect(es[contentTypeLabel("PRAYER", "litany")]).toBe("Letanía");
  });

  it("never returns a raw enum value", () => {
    expect(contentTypeLabel("CHURCH_DOCUMENT")).toBe("Church Document");
    expect(contentTypeLabel("SPIRITUAL_PRACTICE")).toBe("Spiritual Life");
    expect(contentTypeLabel("MARIAN_TITLE")).toBe("Our Lady");
  });

  it("calls a litany a Litany", () => {
    expect(contentTypeLabel("PRAYER", "litany")).toBe("Litany");
    expect(contentTypeLabel("PRAYER", "marian")).toBe("Prayer");
  });
});
