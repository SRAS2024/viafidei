/**
 * The structured saint repair sweep re-derives status / type / title / feast
 * for ALREADY-PUBLISHED Wikidata saints through the same QID-based rules the
 * ingest now uses. These tests pin its safety contract: curated rows are never
 * touched, corrections go through the protected-update gate, an unpublish
 * happens ONLY on proof of non-Catholic veneration (and leaves a log + a
 * review row to restore from), doubt is left alone, a source failure holds
 * the cursor, and the cursor walks the corpus across passes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-worker/structured/wikidata", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin-worker/structured/wikidata")>();
  return { ...actual, runSparql: vi.fn() };
});
vi.mock("@/lib/admin-worker/structured/wikipedia-infobox", () => ({
  fetchArticleInfobox: vi.fn(async () => ({})),
}));
vi.mock("@/lib/admin-worker/content-protection", () => ({
  applyProtectedContentUpdate: vi.fn(async () => ({ applied: true, kind: "enrich", reason: "" })),
}));
vi.mock("@/lib/admin-worker/human-review", () => ({
  fileHumanReview: vi.fn(async () => ({ id: "hr1" })),
}));
vi.mock("@/lib/admin-worker/logs", () => ({
  writeAdminWorkerLog: vi.fn(async () => undefined),
}));

import type { PrismaClient } from "@prisma/client";

import {
  SAINT_REPAIR_CURSOR_KEY,
  publishedSaintQid,
  runStructuredSaintRepair,
} from "@/lib/admin-worker/structured/saint-repair";
import { runSparql, type SparqlBinding } from "@/lib/admin-worker/structured/wikidata";
import { fetchArticleInfobox } from "@/lib/admin-worker/structured/wikipedia-infobox";
import { applyProtectedContentUpdate } from "@/lib/admin-worker/content-protection";
import { fileHumanReview } from "@/lib/admin-worker/human-review";
import { writeAdminWorkerLog } from "@/lib/admin-worker/logs";

const mockedSparql = vi.mocked(runSparql);
const mockedInfobox = vi.mocked(fetchArticleInfobox);
const mockedUpdate = vi.mocked(applyProtectedContentUpdate);
const mockedReview = vi.mocked(fileHumanReview);
const mockedLog = vi.mocked(writeAdminWorkerLog);

beforeEach(() => {
  mockedSparql.mockReset();
  mockedInfobox.mockReset();
  mockedInfobox.mockResolvedValue({});
  mockedUpdate.mockReset();
  mockedUpdate.mockResolvedValue({ applied: true, kind: "enrich", reason: "" } as never);
  mockedReview.mockReset();
  mockedReview.mockResolvedValue({ id: "hr1" });
  mockedLog.mockReset();
  mockedLog.mockResolvedValue(undefined as never);
});
afterEach(() => vi.restoreAllMocks());

const WD = "http://www.wikidata.org/entity/";

function binding(over: Record<string, string>): SparqlBinding {
  const b: SparqlBinding = {};
  for (const [k, v] of Object.entries(over)) b[k] = { type: "literal", value: v };
  return b;
}

interface Row {
  id: string;
  slug: string;
  title: string;
  payload: Record<string, unknown>;
  sourceRef: string | null;
}

function saintRow(id: string, qid: string | null, payload: Record<string, unknown>): Row {
  return {
    id,
    slug: `saint-${id}`,
    title: String(payload.title ?? payload.canonicalName ?? id),
    payload: {
      canonicalName: id,
      feastDay: "01-01",
      feastMonth: 1,
      feastDayOfMonth: 1,
      saintType: "other",
      canonizationStatus: "canonized",
      citations: qid
        ? [`https://www.wikidata.org/wiki/${qid}`, `https://en.wikipedia.org/wiki/${id}`]
        : [],
      ...payload,
    },
    sourceRef: qid ? `https://www.wikidata.org/wiki/${qid}` : null,
  };
}

function makePrisma(rows: Row[], cursor: Record<string, unknown> | null = null) {
  const update = vi.fn(async () => ({}));
  const upsert = vi.fn(async () => ({}));
  const prisma = {
    adminWorkerMemory: {
      findUnique: vi.fn(async (args: { where: { memoryType_memoryKey: { memoryKey: string } } }) =>
        args.where.memoryType_memoryKey.memoryKey === SAINT_REPAIR_CURSOR_KEY && cursor
          ? { memoryValue: cursor }
          : null,
      ),
      upsert,
    },
    publishedContent: {
      findMany: vi.fn(async (args: { where: { id?: { gt: string } }; take: number }) =>
        rows.filter((r) => !args.where.id || r.id > args.where.id.gt).slice(0, args.take),
      ),
      update,
    },
  } as unknown as PrismaClient;
  return { prisma, update, upsert };
}

describe("publishedSaintQid", () => {
  it("reads the QID from sourceRef, then the payload, then the citations; null for curated", () => {
    expect(publishedSaintQid({ sourceRef: "https://www.wikidata.org/wiki/Q7", payload: {} })).toBe(
      "Q7",
    );
    expect(publishedSaintQid({ sourceRef: null, payload: { wikidataQid: "Q8" } })).toBe("Q8");
    expect(
      publishedSaintQid({
        payload: { citations: ["https://x.example", "https://www.wikidata.org/wiki/Q9"] },
      }),
    ).toBe("Q9");
    expect(
      publishedSaintQid({ sourceRef: null, payload: { citations: ["https://x.example"] } }),
    ).toBeNull();
  });
});

describe("runStructuredSaintRepair", () => {
  it("corrects type / title through the protected gate, unpublishes only on PROOF, leaves doubt alone", async () => {
    const rows: Row[] = [
      // Curated (no QID) — never examined.
      saintRow("a-joseph", null, { title: "Saint Joseph" }),
      // Orthodox-only generic saint published as Catholic by the old label mapping.
      saintRow("b-nicodemus", "Q100", { canonicalName: "Nicodemus the Hagiorite" }),
      // Patrick: mislabelled "apostle" from prose, bare title.
      saintRow("c-patrick", "Q200", {
        canonicalName: "Patrick",
        saintType: "apostle",
        biography: 'Saint Patrick was a bishop known as the "Apostle of Ireland".',
      }),
      // Correct already → no-op.
      saintRow("d-rose", "Q300", {
        canonicalName: "Rose of Lima",
        title: "Saint Rose of Lima",
        saintType: "religious",
      }),
      // Generic status, no religion → doubt → untouched.
      saintRow("e-doubt", "Q400", { canonicalName: "Someone" }),
      // Not answered by Wikidata at all → unresolved.
      saintRow("f-gone", "Q500", { canonicalName: "Gone" }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q100`,
        label: "Nicodemus the Hagiorite",
        statuses: `${WD}Q43115`,
        religions: `${WD}Q3333484`,
        religionLabels: "Eastern Orthodoxy",
      }),
      binding({
        s: `${WD}Q200`,
        label: "Patrick",
        statuses: `${WD}Q3464126`,
        positions: `${WD}Q29182`,
        died: "0461-03-17T00:00:00Z",
      }),
      binding({
        s: `${WD}Q300`,
        label: "Rose of Lima",
        statuses: `${WD}Q3464126`,
        occupations: `${WD}Q191808`,
      }),
      binding({ s: `${WD}Q400`, label: "Someone", statuses: `${WD}Q43115` }),
    ]);
    mockedUpdate.mockImplementation((async (_p: unknown, input: { contentId: string }) =>
      input.contentId === "d-rose"
        ? { applied: false, kind: "noop", reason: "no change" }
        : { applied: true, kind: "enrich", reason: "" }) as never);
    const { prisma, update, upsert } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma, { limit: 25 });

    expect(out).toMatchObject({
      examined: 5,
      unpublished: 1,
      repaired: 1,
      unchanged: 1,
      unresolved: 2,
      completed: true,
      sourceFailure: null,
    });
    // One batched query, by QID.
    expect(mockedSparql).toHaveBeenCalledTimes(1);
    expect(mockedSparql.mock.calls[0][0]).toContain(
      "VALUES ?s { wd:Q100 wd:Q200 wd:Q300 wd:Q400 wd:Q500 }",
    );

    // Unpublish: flag only (never delete), plus a WARN log and a review row.
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toMatchObject({
      where: { id: "b-nicodemus" },
      data: { isPublished: false },
    });
    expect(mockedReview).toHaveBeenCalledTimes(1);
    expect(mockedReview.mock.calls[0][1]).toMatchObject({
      alwaysQueue: true,
      contentType: "SAINT",
    });
    expect(
      mockedLog.mock.calls.some((c) => c[1].eventName === "structured_saint_unpublished"),
    ).toBe(true);

    // Patrick corrected: bishop (P39), honorific title, QID recorded.
    const patrick = mockedUpdate.mock.calls.find((c) => c[1].contentId === "c-patrick")![1];
    expect(patrick.proposedPayload).toMatchObject({
      saintType: "bishop",
      title: "Saint Patrick",
      wikidataQid: "Q200",
      canonizationStatus: "canonized",
    });
    expect(patrick.proposedTitle).toBe("Saint Patrick");
    expect(patrick.allowReplace).toBe(true);
    // Doubt (Q400) and the curated row were never sent to the gate.
    expect(mockedUpdate.mock.calls.map((c) => c[1].contentId).sort()).toEqual([
      "c-patrick",
      "d-rose",
    ]);

    // Sweep complete → cursor wrapped and counted.
    const cursorArg = upsert.mock.calls[0][0] as {
      create: { memoryValue: { lastId: string | null; sweeps: number } };
    };
    expect(cursorArg.create.memoryValue).toMatchObject({ lastId: null, sweeps: 1 });
  });

  it("re-checks a multi-feast saint against the infobox-first rule", async () => {
    const rows = [
      saintRow("a-aquinas", "Q9438", {
        canonicalName: "Thomas Aquinas",
        title: "Saint Thomas Aquinas",
        saintType: "doctor_of_the_church",
        feastDay: "03-07",
        feastMonth: 3,
        feastDayOfMonth: 7,
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q9438`,
        label: "Thomas Aquinas",
        statuses: `${WD}Q3464126`,
        awards: `${WD}Q192499`,
        feasts: "7 March||28 January",
      }),
    ]);
    mockedInfobox.mockResolvedValue({ feast_day: "28 January; 7 March (pre-1969 calendar)" });
    const { prisma } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma);

    expect(out.repaired).toBe(1);
    expect(mockedUpdate.mock.calls[0][1].proposedPayload).toMatchObject({
      feastDay: "01-28",
      feastMonth: 1,
      feastDayOfMonth: 28,
    });
  });

  it("removes the feast of a proven Venerable and never hands one back", async () => {
    // A Venerable has no liturgical feast; the multi-feast re-check must not
    // re-add the P841 date to a row whose proven stage is venerable.
    const rows = [
      saintRow("a-sheen", "Q463048", {
        canonicalName: "Fulton J. Sheen",
        title: "Venerable Fulton J. Sheen",
        canonizationStatus: "venerable",
        saintType: "bishop",
        feastDay: "12-09",
        feastMonth: 12,
        feastDayOfMonth: 9,
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q463048`,
        label: "Fulton J. Sheen",
        statuses: `${WD}Q51619`,
        religions: `${WD}Q9592`,
        positions: `${WD}Q29182`,
        feasts: "9 December||10 December",
      }),
    ]);
    mockedInfobox.mockResolvedValue({ feast_day: "9 December" });
    const { prisma } = makePrisma(rows);

    await runStructuredSaintRepair(prisma);

    const proposed = mockedUpdate.mock.calls[0][1].proposedPayload;
    expect(proposed.canonizationStatus).toBe("venerable");
    expect(proposed).not.toHaveProperty("feastDay");
    expect(proposed).not.toHaveProperty("feastMonth");
    expect(proposed).not.toHaveProperty("feastDayOfMonth");
    expect(mockedUpdate.mock.calls[0][1].allowReplace).toBe(true);
    // The subtitle under the title is rewritten with it: no feast left there.
    const subtitle = mockedUpdate.mock.calls[0][1].proposedSubtitle;
    expect(subtitle).toMatch(/^Venerable · Bishop/);
    expect(subtitle).not.toMatch(/feast/i);
  });

  it("never strips the feast of a Blessed that Wikidata still calls Venerable", async () => {
    // Richard Henkes was beatified in 2019; Wikidata still carries only
    // "Venerable" (Q51619). His article dates the beatification, so neither
    // source proves the stage and the row is left exactly as it is.
    const rows = [
      saintRow("henkes", "Q71226", {
        canonicalName: "Richard Henkes",
        title: "Venerable Richard Henkes",
        canonizationStatus: "venerable",
        feastDay: "02-22",
        feastMonth: 2,
        feastDayOfMonth: 22,
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q71226`,
        label: "Richard Henkes",
        statuses: `${WD}Q51619`,
        religions: `${WD}Q9592`,
        feasts: "22 February",
      }),
    ]);
    mockedInfobox.mockResolvedValue({
      beatified_date: "15 September 2019",
      feast_day: "22 February",
    });
    const { prisma } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma);

    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(out.unresolved).toBe(1);
    expect(out.repaired).toBe(0);
  });

  it("never re-statuses a Cebula: Wikidata 'Catholic saint', article beatification only", async () => {
    const rows = [
      saintRow("cebula", "Q475873", {
        canonicalName: "Józef Cebula",
        title: "Blessed Józef Cebula",
        canonizationStatus: "beatified",
        feastDay: "04-28",
        feastMonth: 4,
        feastDayOfMonth: 28,
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q475873`,
        label: "Józef Cebula",
        statuses: `${WD}Q2369287||${WD}Q3464126`,
        religions: `${WD}Q9592`,
        feasts: "28 April",
      }),
    ]);
    mockedInfobox.mockResolvedValue({ beatified_date: "13 June 1999", feast_day: "April 28" });
    const { prisma } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma);

    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(out.unresolved).toBe(1);
  });

  it("leaves a row alone when its article could not be read", async () => {
    const rows = [
      saintRow("sheen", "Q463048", {
        canonicalName: "Fulton J. Sheen",
        canonizationStatus: "venerable",
        feastDay: "12-09",
        feastMonth: 12,
        feastDayOfMonth: 9,
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q463048`,
        label: "Fulton J. Sheen",
        statuses: `${WD}Q51619`,
        religions: `${WD}Q9592`,
      }),
    ]);
    // A 429 / timeout: the helper answers {} and records the read as unread.
    mockedInfobox.mockImplementation(async (url, opts) => {
      opts?.ledger?.unread.push(url);
      return {};
    });
    const { prisma } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma);

    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(out.unresolved).toBe(1);
  });

  it("holds the cursor and changes nothing when the structured source fails", async () => {
    mockedSparql.mockResolvedValue(null);
    const { prisma, update, upsert } = makePrisma([saintRow("a", "Q1", {})], {
      lastId: "0",
      sweeps: 2,
    });

    const out = await runStructuredSaintRepair(prisma);

    expect(out.sourceFailure).toBe("sparql");
    expect(out.examined).toBe(0);
    expect(update).not.toHaveBeenCalled();
    expect(mockedUpdate).not.toHaveBeenCalled();
    // Only the cool-down may be persisted — never the cursor.
    for (const call of upsert.mock.calls as Array<
      [{ where: { memoryType_memoryKey: { memoryKey: string } } }]
    >) {
      expect(call[0].where.memoryType_memoryKey.memoryKey).not.toBe(SAINT_REPAIR_CURSOR_KEY);
    }
  });

  it("keeps the filed type of an original biography and still reads its article", async () => {
    const rows = [
      // The site's own text: no Wikipedia citation, no role word in its first
      // sentence. Filed as a virgin, which only the infobox could re-derive.
      saintRow("a-original", "Q700", {
        canonicalName: "Margaret",
        title: "Saint Margaret",
        saintType: "virgin",
        biography: "Margaret, a daughter of the king, lived in a Dominican convent.",
        provenance: { biography: "original" },
        citations: ["https://www.wikidata.org/wiki/Q700", "https://www.causesanti.va/x.html"],
      }),
      // A row whose text is still the ingest's: re-derived as before.
      saintRow("b-ingest", "Q701", {
        canonicalName: "Ingested",
        title: "Saint Ingested",
        saintType: "virgin",
        biography: "Ingested was a martyr of Rome.",
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q700`,
        label: "Margaret",
        statuses: `${WD}Q3464126`,
        art: "https://en.wikipedia.org/wiki/Margaret_of_Hungary",
      }),
      binding({ s: `${WD}Q701`, label: "Ingested", statuses: `${WD}Q3464126` }),
    ]);
    mockedUpdate.mockResolvedValue({ applied: false, kind: "noop", reason: "no change" } as never);
    const { prisma } = makePrisma(rows);

    await runStructuredSaintRepair(prisma, { limit: 25 });

    // The stage check reads the article through Wikidata's sitelink.
    expect(mockedInfobox.mock.calls.map((c) => c[0])).toContain(
      "https://en.wikipedia.org/wiki/Margaret_of_Hungary",
    );
    const original = mockedUpdate.mock.calls.find((c) => c[1].contentId === "a-original")![1];
    expect(original.proposedPayload).toMatchObject({ saintType: "virgin" });
    const ingest = mockedUpdate.mock.calls.find((c) => c[1].contentId === "b-ingest")![1];
    expect(ingest.proposedPayload).toMatchObject({ saintType: "martyr" });
  });

  it("holds back an original biography whose article contradicts the stage", async () => {
    const rows = [
      saintRow("a-original", "Q702", {
        canonicalName: "Peter",
        title: "Saint Peter",
        saintType: "bishop",
        biography: "Peter was a monk of Vallombrosa.",
        provenance: { biography: "original" },
        citations: ["https://www.wikidata.org/wiki/Q702"],
      }),
    ];
    mockedSparql.mockResolvedValue([
      binding({
        s: `${WD}Q702`,
        label: "Peter",
        statuses: `${WD}Q3464126`,
        art: "https://en.wikipedia.org/wiki/Peter_Igneus",
      }),
    ]);
    mockedInfobox.mockResolvedValue({ honorific_prefix: "Blessed" });
    const { prisma } = makePrisma(rows);

    const out = await runStructuredSaintRepair(prisma, { limit: 25 });

    expect(out.unresolved).toBe(1);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("walks the corpus across passes with a bounded batch", async () => {
    const rows = Array.from({ length: 6 }, (_, i) =>
      saintRow(`r${i}`, `Q${i}`, { canonicalName: `S${i}` }),
    );
    mockedSparql.mockImplementation(async (q: string) => {
      const qids = [...q.matchAll(/wd:(Q\d+)/g)].map((m) => m[1]);
      return qids.map((qid) =>
        binding({ s: `${WD}${qid}`, label: `S${qid.slice(1)}`, statuses: `${WD}Q3464126` }),
      );
    });
    const { prisma, upsert } = makePrisma(rows);

    const first = await runStructuredSaintRepair(prisma, { limit: 2 });

    expect(first.examined).toBe(2);
    expect(first.completed).toBe(false);
    const cursorArg = upsert.mock.calls[0][0] as {
      create: { memoryValue: { lastId: string | null } };
    };
    expect(cursorArg.create.memoryValue.lastId).toBe("r1");

    const second = await runStructuredSaintRepair(
      makePrisma(rows, { lastId: "r1", sweeps: 0 }).prisma,
      { limit: 2 },
    );
    expect(second.examined).toBe(2);
    expect(mockedSparql.mock.calls[1][0]).toContain("wd:Q2 wd:Q3");
  });
});
