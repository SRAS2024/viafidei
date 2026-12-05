/**
 * Diocese verifications after 0165 ship as data files (prisma/data/parish-verifications),
 * applied at deploy by scripts/apply-parish-verifications.js. Every row must carry the
 * values it was read with (the loader's guard), store only what it confirms, and the
 * loader must refuse any row that changed since.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { confirmedParishFields } from "@/lib/content-shared/parish-confirmed";
import {
  isAggregatorSite,
  isStreetAddress,
  mayReplaceStreet,
} from "@/lib/parish-verification/text";

const require = createRequire(import.meta.url);
const loader = require(join(process.cwd(), "scripts", "apply-parish-verifications.js")) as {
  readDataFiles: (dir: string) => Array<{ file: string; data: DataFile }>;
  skipReason: (live: unknown, row: Row) => string | null;
  correctionSkipReason: (live: unknown, c: Correction) => string | null;
  removalSkipReason: (live: unknown, r: Removal) => string | null;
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
}
interface Removal {
  id: string;
  slug: string;
  title: string;
  reason: string;
  evidenceUrl: string;
  evidenceExcerpt: string;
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
  "us-archdiocese-san-antonio": 57,
  "us-diocese-brooklyn": 47,
  "us-archdiocese-philadelphia": 24,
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
        }
        if (typeof row.set.website === "string") {
          expect(isAggregatorSite(row.set.website)).toBe(false);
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

  it("name each listing with its reason and the official page that proves it", () => {
    expect(removals.length).toBe(16); // 13 SSPX + 3 CMRI
    for (const r of removals) {
      expect(["closed", "not_in_communion", "not_catholic", "duplicate"]).toContain(r.reason);
      expect(r.evidenceUrl).toMatch(/^https:\/\//);
      expect(r.evidenceExcerpt.length).toBeGreaterThan(20);
    }
    expect(removals.some((r) => r.slug === "our-lady-of-perpetual-help-church-los-gatos")).toBe(
      false,
    );
  });

  it("apply only to the same published, unverified listing", () => {
    const r = removals[0]!;
    const live = (over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}) => ({
      contentType: "PARISH",
      slug: r.slug,
      title: r.title,
      isPublished: true,
      payload,
      ...over,
    });
    expect(loader.removalSkipReason(live(), r)).toBeNull();
    expect(loader.removalSkipReason(live({ isPublished: false }), r)).toBe(
      "already removed or unpublished",
    );
    expect(loader.removalSkipReason(live({ title: "Other" }), r)).toBe("slug or title changed");
    expect(loader.removalSkipReason(live({}, { verifiedFields: ["address"] }), r)).toBe(
      "verified: not removed",
    );
    expect(loader.removalSkipReason(undefined, r)).toBe("missing");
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
