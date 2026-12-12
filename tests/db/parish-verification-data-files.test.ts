/**
 * Diocese verifications after 0165 ship as data files (prisma/data/parish-verifications),
 * applied at deploy by scripts/apply-parish-verifications.js. Every row must carry the
 * values it was read with (the loader's guard), store only what it confirms, and the
 * loader must refuse any row that changed since.
 */
import { createRequire } from "node:module";
import { basename, join } from "node:path";

import { describe, expect, it } from "vitest";

import { confirmedParishFields } from "@/lib/content-shared/parish-confirmed";
import {
  AGGREGATORS,
  houseNumberChanged,
  isAggregatorSite,
  isStreetAddress,
  mayReplaceStreet,
  storedStreetLine,
} from "@/lib/parish-verification/text";

const require = createRequire(import.meta.url);
const loader = require(join(process.cwd(), "scripts", "apply-parish-verifications.js")) as {
  AGGREGATORS: string[];
  applyParishVerifications: (
    prisma: unknown,
    opts: { dir: string; dryRun?: boolean; log?: (line: string) => void },
  ) => Promise<Array<{ file: string; counts: Record<string, number> }>>;
  readDataFiles: (dir: string) => Array<{ file: string; data: DataFile }>;
  skipReason: (live: unknown, row: Row) => string | null;
  houseNumberChanged: (ours: string | null, official: string | null) => boolean;
  secondSourceOf: (row: Row) => { url: string; excerpt: string } | null;
  correctionSkipReason: (live: unknown, c: Correction) => string | null;
  removalSkipReason: (live: unknown, r: Removal) => string | null;
  removalLoggedReason: (logged: { restoredAt: Date | null } | undefined) => string | null;
  atOfficialAddress: (
    payload: Record<string, unknown>,
    expected: { address: string; postalCode: string | null },
  ) => boolean;
};

interface Row {
  id: string;
  slug: string;
  expect: { address: string | null; postalCode: string | null };
  set: Record<string, unknown>;
  verifiedFields: string[];
  addressKey: string;
  subtitle: string;
  sourceUrl: string;
  officialId: string;
  flags?: string[];
  secondSource?: { url: string; excerpt: string; readOn?: string };
}
interface Removal {
  id: string;
  slug: string;
  title: string;
  reason: string;
  evidenceUrl: string;
  evidenceExcerpt: string;
  /** A removal on the owner's own yes, when no official list gives the address. */
  approval?: { by: "owner"; on: string; words: string };
  expect: { address: string; postalCode: string | null };
}
interface Correction {
  id: string;
  slug: string;
  reason: string;
  live: Record<string, unknown>;
  restore: Record<string, unknown>;
  unverify: string[];
}
interface DataFile {
  source: { key: string; jurisdiction: string; listUrl: string; readOn: string; notes: string };
  rows: Row[];
}

const all = loader.readDataFiles(join(process.cwd(), "prisma", "data", "parish-verifications"));
const files = all.filter((f) => Array.isArray(f.data.rows));
const corrections = all.filter((f) =>
  Array.isArray((f.data as unknown as { corrections?: unknown }).corrections),
);
const EXPECTED: Record<string, number> = {
  "us-diocese-scranton": 24,
  "us-diocese-wilmington": 31,
  "us-archdiocese-hartford": 25,
  "us-archdiocese-baltimore": 90,
  "us-diocese-buffalo": 97,
  "us-archdiocese-new-york": 137,
  "us-diocese-cleveland": 63,
  "us-diocese-tyler": 19,
  "us-diocese-wichita": 27,
  "us-diocese-kansas-city-st-joseph": 54,
  "us-diocese-gaylord": 25,
  "us-diocese-gary": 22,
  "us-archdiocese-washington": 36,
  // Review 2026-12-05: 1, 7 and 5 rows dropped (an office, rectories, a house, a school's
  // number, disagreeing official sources); St. John Bosco's street fixed and kept.
  "us-archdiocese-san-antonio": 56,
  "us-diocese-brooklyn": 40,
  "us-archdiocese-philadelphia": 19,
};

describe("parish verification data files", () => {
  it("are the expected sources", () => {
    expect(Object.fromEntries(files.map((f) => [f.data.source.key, f.data.rows.length]))).toEqual(
      EXPECTED,
    );
  });

  it.each(files.map((f) => [f.data.source.key, f.data] as const))(
    "%s: guarded rows that confirm only what they store",
    (_key, data) => {
      expect(data.source.notes).toMatch(/robots\.txt/);
      expect(data.source.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const ids = new Set<string>();
      for (const row of data.rows) {
        expect(ids.has(row.id)).toBe(false);
        ids.add(row.id);
        expect(row.slug).toBeTruthy();
        expect(row.expect).toHaveProperty("address");
        expect(row.expect).toHaveProperty("postalCode");
        const confirmed = confirmedParishFields(row.verifiedFields);
        expect(confirmed.has("address")).toBe(true); // a wrong official ZIP is left unconfirmed
        expect(confirmed.has("location")).toBe(false);
        for (const field of confirmed) expect(row.set).toHaveProperty(field);
        expect(row.officialId.startsWith(`${data.source.key}:`)).toBe(true);
        // No HTML entity survives into a stored value, a telephone uses a plain hyphen, and
        // an aggregator's page is never the parish's own website.
        for (const value of Object.values(row.set)) {
          expect(String(value)).not.toMatch(/&[a-z]+;|&#\d+;/i);
        }
        if (typeof row.set.phone === "string") expect(row.set.phone).not.toMatch(/[–—]/);
        expect(isStreetAddress(String(row.set.address))).toBe(true);
        // Never a different street than the numbered one the row held (often the office).
        // Files made under the current rules (source.rules 2) hold every row to them; the
        // files deployed before stay as the record of what was applied.
        if ((data.source as { rules?: number }).rules === 2) {
          expect(mayReplaceStreet(row.expect.address, String(row.set.address))).toBe(true);
          // Never a shortened form of the street we hold ("1114 Willow" for "… Willow Street").
          expect(storedStreetLine(row.expect.address, String(row.set.address))).toBe(
            row.set.address,
          );
          // Flagged exactly when the house number changed (St. Martha's was not).
          expect(row.flags?.includes("number-changed") ?? false).toBe(
            houseNumberChanged(row.expect.address, String(row.set.address)),
          );
        }
        if (typeof row.set.website === "string") {
          expect(isAggregatorSite(row.set.website)).toBe(false);
        }
        // A second source is one the loader takes: another site than the first, opened and
        // quoted, never an aggregator's.
        if (row.secondSource) {
          expect(loader.secondSourceOf(row)).not.toBeNull();
          expect(isAggregatorSite(row.secondSource.url)).toBe(false);
          expect(row.secondSource.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
        if (/syriac|maronite|byzantine|melkite|ukrainian|ruthenian|syro/i.test(row.slug)) {
          expect(row.set).not.toHaveProperty("diocese");
        }
      }
    },
  );
});

describe("the loader's guard (skipReason)", () => {
  const row: Row = {
    id: "p1",
    slug: "st-anne-town",
    expect: { address: "Main Road", postalCode: null },
    set: { address: "12 Main Road", postalCode: "12345" },
    verifiedFields: ["address", "postalCode"],
    addressKey: "12 main rd 12345",
    subtitle: "Parish · Town",
    sourceUrl: "https://example.org/",
    officialId: "us-x:1",
  };
  const live = (over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}) => ({
    contentType: "PARISH",
    slug: "st-anne-town",
    isPublished: true,
    payload: { address: "Main Road", ...payload },
    ...over,
  });

  it("applies only to the same live, unverified row in the state it was read", () => {
    expect(loader.skipReason(live(), row)).toBeNull();
    expect(loader.skipReason(undefined, row)).toBe("missing");
    expect(loader.skipReason(live({ slug: "other" }), row)).toBe("slug changed");
    expect(loader.skipReason(live({ isPublished: false }), row)).toBe("unpublished");
    expect(loader.skipReason(live({}, { verifiedFields: ["address"] }), row)).toBe(
      "already verified",
    );
    expect(loader.skipReason(live({}, { verifiedFields: null }), row)).toBe("already verified");
    expect(loader.skipReason(live({}, { address: "Other Road" }), row)).toBe(
      "address changed since read",
    );
    expect(loader.skipReason(live({}, { postalCode: "99999" }), row)).toBe(
      "address changed since read",
    );
  });
});

describe("the dropped weak ZIP change", () => {
  it("Saint Matthew, Bristol (a name-and-place-only match to a PO-box ZIP) is not in the data", () => {
    const hartford = files.find((f) => f.data.source.key === "us-archdiocese-hartford")!;
    expect(
      hartford.data.rows.some((r) => r.slug === "saint-matthew-roman-catholic-church-bristol"),
    ).toBe(false);
  });
});

describe("the Archdiocese of Washington (office addresses)", () => {
  it("never replaces a numbered church street we hold with a different office address", () => {
    const adw = files.find((f) => f.data.source.key === "us-archdiocese-washington")!;
    const slugs = adw.data.rows.map((r) => r.slug);
    expect(slugs).not.toContain("annunciation-catholic-church-washington");
    expect(slugs).not.toContain("saint-michael-the-archangel-catholic-church-silver-spring");
  });
});

describe("corrections", () => {
  const list = corrections.flatMap(
    (f) => (f.data as unknown as { corrections: Correction[] }).corrections,
  );

  it("put back the street a row had when its official 'address' was not a street", () => {
    const addressFixes = list.filter((c) => "address" in c.live);
    expect(addressFixes).toHaveLength(46);
    expect(new Set(list.map((c) => `${c.id}:${Object.keys(c.live).join()}`)).size).toBe(
      list.length,
    );
    for (const c of addressFixes) {
      if (c.unverify.length === 0) {
        // A street freed of its post-office box: still confirmed, and a street.
        expect(String(c.live.address)).toMatch(/P\.?\s?O\.?\s*Box/i);
        expect(isStreetAddress(String(c.restore.address))).toBe(true);
      } else {
        // Put back what the row held, and no longer called confirmed.
        expect(c.unverify).toContain("address");
        expect(mayReplaceStreet(String(c.restore.address ?? ""), String(c.live.address))).toBe(
          false,
        );
      }
    }
    for (const slug of [
      "saint-ignatius-of-loyola-catholic-church-ijamsville",
      "nativity-of-the-blessed-virgin-mary-tunkhannock",
      "church-of-the-holy-family-new-york",
    ]) {
      expect(addressFixes.some((c) => c.slug === slug)).toBe(true);
    }
  });

  it("put back our postal code where the diocese's was wrong, and stop calling it confirmed", () => {
    const zips = list.filter((c) => Object.keys(c.live).join() === "postalCode");
    expect(zips.map((c) => [c.slug, c.live.postalCode, c.restore.postalCode])).toEqual([
      ["our-lady-of-good-counsel-catholic-church-baltimore", "21030", "21230"],
      ["saint-vincent-de-paul-catholic-church-elma", "14140", "14059"],
    ]);
    for (const c of zips) expect(c.unverify).toEqual(["postalCode"]);
  });

  it("apply only while the live row still holds exactly the wrong, confirmed value", () => {
    const c = list[0]!;
    const live = (payload: Record<string, unknown>) => ({
      contentType: "PARISH",
      slug: c.slug,
      payload,
    });
    expect(
      loader.correctionSkipReason(live({ ...c.live, verifiedFields: ["address"] }), c),
    ).toBeNull();
    expect(loader.correctionSkipReason(live({ ...c.restore, verifiedFields: [] }), c)).toBe(
      "already corrected or changed",
    );
    expect(loader.correctionSkipReason(live({ ...c.live, verifiedFields: ["phone"] }), c)).toBe(
      "already corrected or changed",
    );
    expect(loader.correctionSkipReason(undefined, c)).toBe("missing");
  });
});

describe("removals on official evidence", () => {
  const removals = all.flatMap(
    (f) => (f.data as unknown as { removals?: Removal[] }).removals ?? [],
  );
  // Each listing's street and ZIP as its own OpenStreetMap source gives them, composed as
  // the importer stores them (housenumber + street, or addr:full); the Carmel has no ZIP.
  const OSM: Record<string, [string, string | null]> = {
    "carmel-of-the-holy-trinity-convent-spokane-valley": ["4027 South Wilbur Road", null],
    "immaculate-heart-of-mary-chapel-akron": ["2935 Chenoweth Road", "44312"],
    "our-lady-of-fatima-traditional-catholic-church-montrose": ["5217 Futura Avenue", "23231"],
    "our-lady-of-good-success-dickinson": ["1460 5th Avenue East", "58601"],
    "our-lady-of-lourdes-chapel-bethlehem": ["25 Chapel Road", "26003"],
    "saint-anthony-mary-claret-chapel-miramar-beach": ["686 Scenic Gulf Drive", "32550"],
    "st-anthony-of-padua-catholic-church-mount-holly": ["108 Horseshoe Bend Beach Road", "28120"],
    "saint-mary-s-assumption-catholic-church-saint-louis": ["1126 Dolman Street", "63104"],
    "saint-michael-s-catholic-church-roswell": ["715 Hardscrabble Road", "30075"],
    "st-thomas-veneta": ["25269 East Bolton Road", "97487"],
    "saint-thomas-more-catholic-church-sanford": ["550 Riverview Avenue", "32771"],
    "saint-vincent-de-paul-roman-catholic-church-kansas-city": ["3106 Flora Avenue", "64109"],
    "immaculata-roman-catholic-church-saint-marys": ["701 North 2nd Street", "66536"],
    "st-joseph-traditional-catholic-church-wayne": ["3521 4th Street", "48184"],
    "sacred-heart-of-jesus-traditional-catholic-church-a": ["450 Dennison Avenue", "44312"],
    "our-lady-of-fatima-mission-piedmont": ["15 Bennett Street", "29673"],
    // The Liberal Catholic Church listings, removed on the owner's yes (2026-12-05).
    "liberal-catholic-church-of-saint-francis-chicago": ["1945 North Mozart Street", "60647"],
    "saint-albans-liberal-catholic-church-los-angeles": ["North Gower Street", "90028"],
    "saint-pierre-liberal-catholic-church-melbourne": ["Masterson Street", "32935"],
    "st-sophia-liberal-catholic-church-stockholm": ["N3036 Anker Lane", "54769"],
    "the-liberal-catholic-church-of-st-alban-brisbane": ["351 Wickham Terrace", "4000"],
  };
  const atOsm = (r: Removal) => ({ address: OSM[r.slug]![0], postalCode: OSM[r.slug]![1] });

  it("name each listing with its reason, the official page that proves it and its address", () => {
    expect(removals.length).toBe(21); // 13 SSPX + 3 CMRI + 5 Liberal Catholic Church
    for (const r of removals) {
      expect(["closed", "not_in_communion", "not_catholic", "duplicate"]).toContain(r.reason);
      expect(r.evidenceUrl).toMatch(/^https:\/\//);
      expect(r.evidenceExcerpt.length).toBeGreaterThan(20);
      expect(r.evidenceExcerpt).toContain(r.expect.address);
      if (r.approval) {
        // On the owner's own yes: his words in the record, the listing's own address as the
        // guard (a street that never had a number included), a postal code always stated.
        expect(r.approval).toEqual({ by: "owner", on: "2026-12-05", words: "Yes, remove them" });
        expect(r.evidenceExcerpt).toContain(`"${r.approval.words}"`);
        expect(r.expect.postalCode).toMatch(/^\d{4,5}$/);
      } else {
        expect(isStreetAddress(r.expect.address)).toBe(true);
        expect(r.expect.postalCode).toMatch(/^\d{5}(?:-\d{4})?$/);
      }
    }
    // Only the five the owner named were removed on his yes.
    expect(
      removals
        .filter((r) => r.approval)
        .map((r) => r.slug)
        .sort(),
    ).toEqual([
      "liberal-catholic-church-of-saint-francis-chicago",
      "saint-albans-liberal-catholic-church-los-angeles",
      "saint-pierre-liberal-catholic-church-melbourne",
      "st-sophia-liberal-catholic-church-stockholm",
      "the-liberal-catholic-church-of-st-alban-brisbane",
    ]);
    expect(removals.some((r) => r.slug === "our-lady-of-perpetual-help-church-los-gatos")).toBe(
      false,
    );
    // Logged once and never again: the SSPX entry's own name, not its note's first words.
    expect(
      removals.find((r) => r.slug === "immaculata-roman-catholic-church-saint-marys")!
        .evidenceExcerpt,
    ).toBe(
      "Listed by the Society of Saint Pius X as its chapel: The Immaculata, 701 North 2nd Street, Saint Marys, KS 66536, north of its Priory at 200 E. Mission Street (read 2026-12-04).",
    );
  });

  it("each official address is the street and ZIP the listing's own source gives", () => {
    for (const r of removals) {
      expect(OSM[r.slug], r.slug).toBeDefined();
      expect(loader.atOfficialAddress(atOsm(r), r.expect), r.slug).toBe(true);
    }
  });

  it("apply only to the same published, unverified listing at the official address", () => {
    const r = removals.find((x) => x.slug === "carmel-of-the-holy-trinity-convent-spokane-valley")!;
    const live = (over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}) => ({
      contentType: "PARISH",
      slug: r.slug,
      title: r.title,
      isPublished: true,
      payload: { ...atOsm(r), ...payload },
      ...over,
    });
    expect(loader.removalSkipReason(live(), r)).toBeNull();
    expect(loader.removalSkipReason(live({}, { postalCode: "99206" }), r)).toBeNull();
    expect(loader.removalSkipReason(live({ isPublished: false }), r)).toBe(
      "already removed or unpublished",
    );
    expect(loader.removalSkipReason(live({ title: "Other" }), r)).toBe("slug or title changed");
    expect(loader.removalSkipReason(live({}, { verifiedFields: ["address"] }), r)).toBe(
      "verified: not removed",
    );
    expect(loader.removalSkipReason(undefined, r)).toBe("missing");
    // Not the building the official list names: another number, street or ZIP, or none.
    for (const moved of [
      { address: "4029 South Wilbur Road" },
      { address: "4027 North Wilbur Road" },
      { address: "4027 Wilbur Road" },
      { postalCode: "99216" },
      { address: null },
      { address: "South Wilbur Road" },
    ]) {
      expect(loader.removalSkipReason(live({}, moved), r)).toBe(
        "not at the official list's address",
      );
    }
    // A street that never had a number: the same street and a stated postal code, exactly.
    const gower = removals.find(
      (x) => x.slug === "saint-albans-liberal-catholic-church-los-angeles",
    )!;
    const at = (payload: Record<string, unknown>) => ({
      contentType: "PARISH",
      slug: gower.slug,
      title: gower.title,
      isPublished: true,
      payload,
    });
    expect(
      loader.removalSkipReason(at({ address: "North Gower Street", postalCode: "90028" }), gower),
    ).toBeNull();
    for (const moved of [
      { address: "South Gower Street", postalCode: "90028" },
      { address: "North Gower Street", postalCode: null },
      { address: "North Gower", postalCode: "90028" },
      { address: "12 North Gower Street", postalCode: "90028" },
      { address: "North Gower Street", postalCode: "90029" },
    ]) {
      expect(loader.removalSkipReason(at(moved), gower)).toBe("not at the official list's address");
    }
    // A removal without the official address is never applied.
    const bare = { ...r, expect: undefined } as unknown as Removal;
    expect(loader.removalSkipReason(live(), bare)).toBe("not at the official list's address");
  });

  /** A fake database: the listings, their ParishRemoval rows, and every write made. */
  function fakeDb(
    rows: Map<string, Record<string, unknown>>,
    logged: Map<string, { restoredAt: Date | null }>,
    insertCount?: number,
  ) {
    const writes: string[] = [];
    const tx = {
      async $executeRawUnsafe(sql: string, ...params: unknown[]) {
        if (/^\s*SET LOCAL/i.test(sql)) return 0;
        const what = /INSERT INTO "\w+"|UPDATE "\w+"|DELETE/i.exec(sql)?.[0] ?? sql.trim();
        writes.push(what);
        if (what === 'INSERT INTO "ParishRemoval"') {
          if (insertCount !== undefined) return insertCount;
          const id = String(params[5]);
          if (logged.has(id)) return 0; // ON CONFLICT ("contentId") DO NOTHING
          logged.set(id, { restoredAt: null });
          return 1;
        }
        if (what === 'UPDATE "PublishedContent"') rows.get(String(params[0]))!.isPublished = false;
        return 1;
      },
      async $queryRawUnsafe(sql: string, id: string) {
        if (/FROM "ParishRemoval"/.test(sql)) return logged.has(id) ? [logged.get(id)] : [];
        return rows.has(id) ? [{ ...rows.get(id) }] : [];
      },
    };
    return {
      writes,
      $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    };
  }
  const removalsDir = join(process.cwd(), "prisma", "data", "parish-verifications", "removals");
  const listings = () =>
    new Map(
      removals.map((r) => [
        r.id,
        {
          id: r.id,
          contentType: "PARISH",
          slug: r.slug,
          title: r.title,
          isPublished: true,
          payload: atOsm(r),
        } as Record<string, unknown>,
      ]),
    );
  const run = async (db: ReturnType<typeof fakeDb>, dryRun = false) =>
    Object.fromEntries(
      (await loader.applyParishVerifications(db, { dir: removalsDir, dryRun, log: () => {} })).map(
        (o) => [basename(o.file), o.counts],
      ),
    );
  const CMRI = "2026-12-04-cmri-chapels.json";
  const SSPX = "2026-12-04-sspx-chapels.json";
  const LCC = "2026-12-05-liberal-catholic-church.json";

  it("withdraw each listing once, backed up first, and never one the owner restored", async () => {
    const rows = listings();
    const logged = new Map<string, { restoredAt: Date | null }>();
    expect(await run(fakeDb(rows, logged), true)).toEqual({
      [CMRI]: { "dry run: would remove": 3 },
      [SSPX]: { "dry run: would remove": 13 },
      [LCC]: { "dry run: would remove": 5 },
    });
    const first = fakeDb(rows, logged);
    expect(await run(first)).toEqual({
      [CMRI]: { removed: 3 },
      [SSPX]: { removed: 13 },
      [LCC]: { removed: 5 },
    });
    expect(logged.size).toBe(21);
    expect(first.writes.slice(0, 3)).toEqual([
      'INSERT INTO "ParishRemoval"',
      'UPDATE "ChecklistItem"',
      'UPDATE "PublishedContent"',
    ]);
    expect(first.writes.some((w) => /DELETE/i.test(w))).toBe(false);

    const again = fakeDb(rows, logged);
    expect(await run(again)).toEqual({
      [CMRI]: { "already removed or unpublished": 3 },
      [SSPX]: { "already removed or unpublished": 13 },
      [LCC]: { "already removed or unpublished": 5 },
    });
    expect(again.writes).toEqual([]);

    // The owner restores one: republished, ParishRemoval.restoredAt set, the row kept.
    const restored = removals.find(
      (r) => r.slug === "st-joseph-traditional-catholic-church-wayne",
    )!;
    rows.get(restored.id)!.isPublished = true;
    logged.set(restored.id, { restoredAt: new Date("2026-12-06T12:00:00Z") });
    for (const dryRun of [true, false]) {
      const next = fakeDb(rows, logged);
      expect(await run(next, dryRun)).toEqual({
        [CMRI]: { "already removed or unpublished": 2, "restored: kept": 1 },
        [SSPX]: { "already removed or unpublished": 13 },
        [LCC]: { "already removed or unpublished": 5 },
      });
      expect(next.writes).toEqual([]);
      expect(rows.get(restored.id)!.isPublished).toBe(true);
    }

    // Published again with its ParishRemoval row but no restoredAt: left alone, not withdrawn.
    logged.set(restored.id, { restoredAt: null });
    const logged2 = fakeDb(rows, logged);
    expect((await run(logged2))[CMRI]).toEqual({
      "already removed or unpublished": 2,
      "removal logged before: skipped": 1,
    });
    expect(logged2.writes).toEqual([]);
  });

  it("withdraw nothing when the backup row is not written", async () => {
    const rows = listings();
    const db = fakeDb(rows, new Map(), 0);
    expect(await run(db)).toEqual({
      [CMRI]: { "error: backup not written (0 rows): kept": 3 },
      [SSPX]: { "error: backup not written (0 rows): kept": 13 },
      [LCC]: { "error: backup not written (0 rows): kept": 5 },
    });
    // Only the inserts ran (rolled back with their transaction); nothing was unpublished.
    expect(new Set(db.writes)).toEqual(new Set(['INSERT INTO "ParishRemoval"']));
    expect([...rows.values()].every((row) => row.isPublished === true)).toBe(true);
  });

  it("the logged reasons", () => {
    expect(loader.removalLoggedReason(undefined)).toBeNull();
    expect(loader.removalLoggedReason({ restoredAt: new Date() })).toBe("restored: kept");
    expect(loader.removalLoggedReason({ restoredAt: null })).toBe("removal logged before: skipped");
  });
});

describe("a changed house number needs a second source (review 2026-12-05)", () => {
  const row: Row = {
    id: "p2",
    slug: "st-paul-town",
    expect: { address: "35 New Road", postalCode: "19014" },
    set: { address: "33 New Rd." },
    verifiedFields: ["address"],
    addressKey: "33 new rd 19014 pa",
    subtitle: "Parish · Town",
    sourceUrl: "https://archphila.org/parish/st-paul-town/",
    officialId: "us-x:2",
  };
  const liveFor = (r: Row) => ({
    contentType: "PARISH",
    slug: r.slug,
    isPublished: true,
    payload: { address: r.expect.address, postalCode: r.expect.postalCode },
  });
  const second = {
    url: "https://www.stpaultown.org/contact/",
    excerpt: "St. Paul Church, 33 New Road (the parish's own Contact page)",
    readOn: "2026-12-05",
  };
  const HELD = "number changed: needs a second source";

  it("is held without one, flagged or not", () => {
    expect(loader.skipReason(liveFor(row), row)).toBe(HELD);
    expect(loader.skipReason(liveFor(row), { ...row, flags: ["number-changed"] })).toBe(HELD);
    const flaggedOnly = { ...row, set: { address: "35 New Rd." }, flags: ["number-changed"] };
    expect(loader.skipReason(liveFor(flaggedOnly), flaggedOnly)).toBe(HELD);
  });

  it("applies with a second official source on another site", () => {
    expect(loader.skipReason(liveFor(row), { ...row, secondSource: second })).toBeNull();
  });

  it("never takes the first source's own site, an aggregator, or a source not quoted", () => {
    for (const bad of [
      { ...second, url: "https://www.archphila.org/parish/st-paul-town/rectory/" },
      { ...second, url: "https://www.masstimes.org/church/123" },
      { ...second, url: "https://maps.google.com/?q=33+New+Road" },
      { ...second, excerpt: "" },
      { ...second, url: "ftp://stpaultown.org/x" },
    ]) {
      expect(loader.skipReason(liveFor(row), { ...row, secondSource: bad })).toBe(HELD);
    }
  });

  it("leaves the same number, or a number given to a street we held without one, to the guard", () => {
    const same = { ...row, set: { address: "35 New Rd." } };
    expect(loader.skipReason(liveFor(same), same)).toBeNull();
    const guessed = { ...row, expect: { address: "New Road", postalCode: "19014" } };
    expect(loader.skipReason(liveFor(guessed), guessed)).toBeNull();
  });

  it("the loader reads house numbers and aggregators as text.ts does", () => {
    for (const r of files.flatMap((f) => f.data.rows)) {
      expect(loader.houseNumberChanged(r.expect.address, String(r.set.address))).toBe(
        houseNumberChanged(r.expect.address, String(r.set.address)),
      );
    }
    for (const [a, b] of [
      ["45-05 245th Street", "45-14 245th Street"],
      ["2nd Street", "12 2nd Street"],
      ["S-4737 Lake Shore Rd", "4737 Lake Shore Road"],
      [null, "12 Main Street"],
      ["12A Main Street", "12a Main St."],
    ] as const) {
      expect(loader.houseNumberChanged(a, b)).toBe(houseNumberChanged(a, b));
    }
    expect(loader.AGGREGATORS).toEqual([...AGGREGATORS]);
  });

  it("holds the new files' number changes that no second source confirms", () => {
    const rows = files
      .filter((f) => (f.data.source as { rules?: number }).rules === 2)
      .flatMap((f) => f.data.rows);
    const held = rows.filter((r) => loader.skipReason(liveFor(r), r) === HELD).map((r) => r.slug);
    expect(held.sort()).toEqual([
      "our-lady-of-solace-roman-catholic-church-brooklyn",
      "saint-anastasia-roman-catholic-church",
      "saint-francis-de-sales-roman-catholic-church-aston",
      "saint-john-chrysostom-wallingford",
    ]);
    // NYC's own tax-lot records (PLUTO) name the new number as the church (M1) for these.
    const withSecond = rows.filter((r) => r.secondSource).map((r) => r.slug);
    expect(withSecond.sort()).toEqual([
      "holy-family-st-thomas-aquinas-brooklyn",
      "the-roman-catholic-church-of-saint-brendan-brooklyn",
    ]);
    for (const r of rows.filter((x) => x.secondSource)) {
      expect(loader.skipReason(liveFor(r), r)).toBeNull();
    }
  });
});

describe("review 2026-12-05", () => {
  const rows = files.flatMap((f) => f.data.rows);

  it("drops the rows it found wrong (a rectory, office, school or house) or unproven", () => {
    for (const slug of [
      "nativity-of-our-lord-catholic-church-warminster",
      "st-martha-s-church-philadelphia",
      "saint-patrick-roman-catholic-church-malvern",
      "saint-basil-the-great-phoenixville",
      "saint-agnes-church-west-chester",
      "saint-margaret-mary-catholic-church-new-york",
      "immaculate-heart-of-mary-new-york",
      "saint-saviour-s-catholic-church-brooklyn",
      "saint-finbar-catholic-church-brooklyn",
      "st-mary-star-of-the-sea-roman-catholic-church-new-york",
      "saint-anthony-saint-alphonsus",
      "our-lady-of-angels-roman-catholic-church",
      "holy-spirit-catholic-church-san-antonio",
    ]) {
      expect(rows.some((r) => r.slug === slug)).toBe(false);
    }
  });

  it("keeps St. John Bosco with its street alone (the archdiocese ran the town into it)", () => {
    const bosco = rows.find((r) => r.slug === "saint-john-bosco-catholic-church-hatboro")!;
    expect(bosco.set.address).toBe("215 East County Line Road");
    expect(bosco.set.address).toBe(bosco.expect.address);
    expect(bosco.addressKey).toBe("215 county e line rd 19040 pennsylvania");
  });

  it("stores where a parish website ends up", () => {
    const site = (slug: string) => rows.find((r) => r.slug === slug)!.set.website;
    expect(site("the-church-of-saint-michael-the-archangel-levittown")).toBe(
      "https://stmichaellvt.com/",
    );
    expect(site("st-teresa-of-avila-parish-audubon")).toBe("https://www.stteresaavilaparish.com/");
  });
});

describe("Brooklyn (review 2026-12-04)", () => {
  it("confirms no website and no phone from the map, and drops the five wrong rows", () => {
    const rows = files.flatMap((f) => f.data.rows);
    const brooklyn = files.find((f) => f.data.source.key === "us-diocese-brooklyn")!.data.rows;
    for (const r of brooklyn) {
      expect(r.set).not.toHaveProperty("website");
      expect(r.set).not.toHaveProperty("phone");
    }
    for (const slug of [
      "our-lady-of-miracles-roman-catholic-church",
      "saint-brigid-s-roman-catholic-church",
      "our-lady-of-mercy-roman-catholic-church-forest-hills",
      "christ-the-king-catholic-church-san-antonio",
      "shrine-of-saint-padre-pio-of-pietrelcina-catholic-church-san-antonio",
    ]) {
      expect(rows.some((r) => r.slug === slug)).toBe(false);
    }
  });
});
