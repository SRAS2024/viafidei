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
import { isAggregatorSite } from "@/lib/parish-verification/text";

const require = createRequire(import.meta.url);
const loader = require(join(process.cwd(), "scripts", "apply-parish-verifications.js")) as {
  readDataFiles: (dir: string) => Array<{ file: string; data: DataFile }>;
  skipReason: (live: unknown, row: Row) => string | null;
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
interface DataFile {
  source: { key: string; jurisdiction: string; listUrl: string; readOn: string; notes: string };
  rows: Row[];
}

const files = loader.readDataFiles(join(process.cwd(), "prisma", "data", "parish-verifications"));
const EXPECTED: Record<string, number> = {
  "us-diocese-scranton": 25,
  "us-diocese-wilmington": 33,
  "us-archdiocese-hartford": 26,
  "us-archdiocese-baltimore": 93,
  "us-diocese-buffalo": 109,
  "us-archdiocese-new-york": 148,
  "us-diocese-cleveland": 63,
  "us-diocese-tyler": 21,
  "us-diocese-wichita": 28,
  "us-diocese-kansas-city-st-joseph": 57,
  "us-diocese-gaylord": 29,
  "us-diocese-gary": 22,
  "us-archdiocese-washington": 28,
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
        expect(confirmed.has("address") && confirmed.has("postalCode")).toBe(true);
        expect(confirmed.has("location")).toBe(false);
        for (const field of confirmed) expect(row.set).toHaveProperty(field);
        expect(row.officialId.startsWith(`${data.source.key}:`)).toBe(true);
        // No HTML entity survives into a stored value, a telephone uses a plain hyphen, and
        // an aggregator's page is never the parish's own website.
        for (const value of Object.values(row.set)) {
          expect(String(value)).not.toMatch(/&[a-z]+;|&#\d+;/i);
        }
        if (typeof row.set.phone === "string") expect(row.set.phone).not.toMatch(/[–—]/);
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
