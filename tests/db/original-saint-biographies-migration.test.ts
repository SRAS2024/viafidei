/**
 * The migrations that replace Wikipedia-quoted saint biographies with the editors' own text
 * (0124 onward) must store exactly what original-texts/saints.ts records, only over the
 * Wikipedia text, and leave records that owe Wikipedia no credit and keep their saint type.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ORIGINAL_SAINT_BIOGRAPHIES } from "@/lib/content-shared/original-texts/saints";
import { itemOwesCredit, sourcesForItem } from "@/lib/content-shared/sources/item-sources";
import { wikipediaTextSource } from "@/lib/content-shared/wikipedia-attribution";

const sqlString = (v: string) => `'${v.replace(/'/g, "''")}'`;
const likeString = (v: string) =>
  sqlString(`${v.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`);
const migrationSql = (name: string) =>
  readFileSync(join(process.cwd(), "prisma", "migrations", name, "migration.sql"), "utf8");

describe("original saint biographies", () => {
  it("has one record per saint, each with Church sources and no Wikipedia", () => {
    const slugs = ORIGINAL_SAINT_BIOGRAPHIES.map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const r of ORIGINAL_SAINT_BIOGRAPHIES) {
      expect(r.citations.length, r.slug).toBeGreaterThan(0);
      for (const c of r.citations) expect(c, r.slug).not.toMatch(/wikipedia\.org|wikidata\.org/);
      expect(r.biography.length, r.slug).toBeGreaterThanOrEqual(100);
      expect(r.biography.startsWith(r.replacesPrefix), r.slug).toBe(false);
    }
  });

  for (const r of ORIGINAL_SAINT_BIOGRAPHIES) {
    it(`${r.slug}: ${r.migration} stores the recorded text, only over the Wikipedia text`, () => {
      const raw = migrationSql(r.migration);
      expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
      const sql = raw.replace(/^--[^\n]*$/gm, "");
      expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b/);
      const block = sql.split(/^UPDATE /m).find((b) => b.includes(`"slug" = ${sqlString(r.slug)}`));
      expect(block).toBeTruthy();
      expect(block).toContain(`'biography', ${sqlString(r.biography)}::text`);
      expect(block).toContain(`${sqlString(JSON.stringify(r.citations))}::jsonb`);
      expect(block).toContain(`LIKE ${likeString(r.replacesPrefix)}`);
      expect(block).toContain(`'{"biography": "original"}'::jsonb`);
      expect(block).toContain(`"version" = content."version" + 1`);
      // The guards: a published saint, this slug, the Wikipedia-derived text (by its
      // provenance and its opening words), every Wikipedia citation dropped, and the row's
      // publication left as it is.
      const where = block!.slice(block!.indexOf("WHERE "));
      expect(where).toContain(`content."contentType" = 'SAINT'::"ChecklistContentType"`);
      expect(where).toMatch(
        /COALESCE\(content\."payload"->'provenance'->>'biography', 'wikipedia'\) (= 'wikipedia'|IN \('wikipedia', 'rewritten'\))/,
      );
      expect(where).toContain(
        `content."payload"->>'biography' LIKE ${likeString(r.replacesPrefix)}`,
      );
      expect(block).toContain(`WHERE (cited #>> '{}') !~ 'wikipedia\\.org/'`);
      expect(block).not.toMatch(/isPublished|unpublishedAt/);

      const stored = {
        biography: r.biography,
        provenance: { biography: "original" },
        citations: ["https://www.wikidata.org/wiki/Q1", ...r.citations],
      };
      expect(wikipediaTextSource("SAINT", stored)).toBeNull();
      expect(itemOwesCredit(sourcesForItem("SAINT", r.slug, stored))).toBe(false);
    });
  }
});
