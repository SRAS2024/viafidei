/**
 * The translation store's sweep (src/lib/translation/store.ts sweepTranslationCache):
 * every ten minutes it drops looked-up translations past their age and demand filed
 * longer ago than its half hour. Neither can be served or counted again, so lookups and
 * filing must go exactly as they did without it; only the memory is freed sooner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CACHE_SWEEP_INTERVAL_MS,
  fileDemand,
  flushDemand,
  readTranslations,
  resetTranslationStoreState,
  setTranslationDb,
  sweepTranslationCache,
  type Db,
} from "@/lib/translation/store";

const T0 = new Date("2026-12-14T09:00:00.000Z").getTime();
const SECOND = 1_000;
const MINUTE = 60_000;
const unit = { kind: "text" as const, source: "Pray.", sourceLang: "en", protect: [] };

/** A ContentTranslation table in memory that writes down every query and insert. */
function recordingDb(rows: Record<string, Record<string, string>>) {
  const queries: string[][] = [];
  const inserts: string[][] = [];
  const db = {
    $queryRaw: vi.fn(async (sql: { values: unknown[] }) => {
      const [lang, hashes] = sql.values as [string, string[]];
      queries.push([lang, ...hashes]);
      return hashes
        .filter((h) => rows[lang]?.[h] !== undefined)
        .map((h) => ({ sourceHash: h, text: rows[lang]![h]! }));
    }),
    $executeRaw: vi.fn(async (sql: { values: unknown[] }) => {
      // Seven values a row: id, lang, hash, kind, sourceLang, source, protect.
      const filedRows: string[] = [];
      for (let i = 0; i < sql.values.length; i += 7) {
        filedRows.push(`${sql.values[i + 1]}:${sql.values[i + 2]}`);
      }
      inserts.push(filedRows);
      return filedRows.length;
    }),
  };
  return { db: db as unknown as Db, queries, inserts };
}

type Step =
  | { at: number; read: [string, string[]] }
  | { at: number; file: Array<[string, string]> }
  | { at: number; translated: [string, string, string] };

/** A morning of visitors, the translator finishing a unit between two of them. */
const STEPS: Step[] = [
  { at: 0, read: ["es", ["a", "b", "c"]] },
  {
    at: 0,
    file: [
      ["es", "c"],
      ["fr", "a"],
    ],
  },
  { at: 10 * SECOND, read: ["es", ["a", "c"]] },
  { at: 10 * SECOND, file: [["es", "c"]] },
  { at: 40 * SECOND, translated: ["es", "c", "ce"] },
  { at: 45 * SECOND, read: ["es", ["c"]] },
  { at: 46 * SECOND, read: ["es", ["c", "d"]] },
  { at: 20 * MINUTE, read: ["es", ["a", "b", "d"]] },
  {
    at: 20 * MINUTE,
    file: [
      ["es", "d"],
      ["fr", "a"],
    ],
  },
  { at: 30 * MINUTE, read: ["es", ["a"]] },
  { at: 30 * MINUTE, file: [["es", "c"]] },
  { at: 30 * MINUTE + 1, read: ["es", ["a", "b"]] },
  {
    at: 31 * MINUTE,
    file: [
      ["es", "c"],
      ["fr", "a"],
      ["es", "d"],
    ],
  },
  { at: 31 * MINUTE + SECOND, file: [["fr", "a"]] },
  { at: 52 * MINUTE, read: ["es", ["a", "c", "d"]] },
  {
    at: 61 * MINUTE,
    file: [
      ["es", "d"],
      ["fr", "a"],
    ],
  },
];

async function morning(sweep: boolean) {
  resetTranslationStoreState();
  const rows: Record<string, Record<string, string>> = { es: { a: "uno", b: "dos" } };
  const { db, queries, inserts } = recordingDb(rows);
  setTranslationDb(db);
  const seen: unknown[] = [];
  for (const step of STEPS) {
    vi.setSystemTime(T0 + step.at);
    if (sweep) sweepTranslationCache();
    if ("read" in step) {
      const [lang, hashes] = step.read;
      seen.push([...(await readTranslations(lang, hashes)).entries()]);
    } else if ("file" in step) {
      fileDemand(step.file.map(([lang, hash]) => ({ lang, hash, unit })));
      seen.push(await flushDemand());
    } else {
      const [lang, hash, text] = step.translated;
      rows[lang]![hash] = text;
    }
  }
  return { seen, queries, inserts };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  resetTranslationStoreState();
});

afterEach(() => {
  resetTranslationStoreState();
  setTranslationDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the translation store's sweep", () => {
  it("leaves every lookup and every filing as it was without it", async () => {
    const without = await morning(false);
    const swept = await morning(true);
    expect(swept.seen).toEqual(without.seen);
    expect(swept.queries).toEqual(without.queries);
    expect(swept.inserts).toEqual(without.inserts);
    // The morning does reach the database again for what expired (a missing unit at 45 s
    // still answered from memory, at 46 s asked again; a found one at 30 minutes still from
    // memory, a millisecond later asked again), and files again what was filed half an
    // hour before, so the comparison covers every edge of both ages.
    expect(without.queries).toEqual([
      ["es", "a", "b", "c"],
      ["es", "c", "d"],
      ["es", "d"],
      ["es", "a", "b"],
      ["es", "c", "d"],
    ]);
    expect(without.inserts).toEqual([
      ["es:c", "fr:a"],
      ["es:d"],
      ["es:c"],
      ["fr:a"],
      ["es:d", "fr:a"],
    ]);
    expect(without.seen[4]).toEqual([]);
    expect(without.seen[5]).toEqual([["c", "ce"]]);
  });

  it("drops a missing translation after 45 seconds and a found one after 30 minutes", async () => {
    setTranslationDb(recordingDb({ es: { a: "uno" } }).db);
    await readTranslations("es", ["a", "b"]);
    expect(sweepTranslationCache(T0 + 45 * SECOND)).toBe(0);
    expect(sweepTranslationCache(T0 + 45 * SECOND + 1)).toBe(1);
    expect(sweepTranslationCache(T0 + 30 * MINUTE)).toBe(0);
    expect(sweepTranslationCache(T0 + 30 * MINUTE + 1)).toBe(1);
    expect(sweepTranslationCache(T0 + 60 * MINUTE)).toBe(0);
  });

  it("drops filed demand once it would be filed again", async () => {
    setTranslationDb(recordingDb({}).db);
    fileDemand([
      { lang: "es", hash: "a", unit },
      { lang: "fr", hash: "a", unit },
    ]);
    expect(await flushDemand()).toBe(2);
    expect(sweepTranslationCache(T0 + 30 * MINUTE - 1)).toBe(0);
    expect(sweepTranslationCache(T0 + 30 * MINUTE)).toBe(2);
  });

  it("runs every ten minutes from the first entry, on a timer that never keeps the process alive", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const spy = vi.spyOn(globalThis, "setInterval");
    setTranslationDb(recordingDb({}).db);
    await readTranslations("es", ["a"]);
    await readTranslations("es", ["b"]);
    expect(spy.mock.calls.map((call) => call[1])).toEqual([CACHE_SWEEP_INTERVAL_MS]);
    const timer = spy.mock.results[0]!.value as NodeJS.Timeout;
    expect(timer.hasRef()).toBe(false);

    // When it fires, what has expired is gone: a sweep straight after finds nothing left.
    vi.setSystemTime(T0 + CACHE_SWEEP_INTERVAL_MS);
    (spy.mock.calls[0]![0] as () => void)();
    expect(sweepTranslationCache()).toBe(0);
  });

  it("is not started under tests, and the test reset stops one that was", async () => {
    const spy = vi.spyOn(globalThis, "setInterval");
    setTranslationDb(recordingDb({}).db);
    await readTranslations("es", ["a"]);
    expect(spy).not.toHaveBeenCalled();

    vi.stubEnv("NODE_ENV", "production");
    await readTranslations("es", ["b"]);
    expect(spy).toHaveBeenCalledTimes(1);
    const clear = vi.spyOn(globalThis, "clearInterval");
    resetTranslationStoreState();
    expect(clear).toHaveBeenCalledWith(spy.mock.results[0]!.value);
  });
});
