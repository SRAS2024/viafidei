/**
 * Migration 0123 replaces four Church documents' Wikipedia summaries with the editors' own
 * text. What it stores must be what the record in original-texts/church-documents.ts says,
 * it must touch each row only while it still holds the Wikipedia summary, and the stored
 * record must owe Wikipedia no credit.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ORIGINAL_DOCUMENT_SUMMARIES } from "@/lib/content-shared/original-texts/church-documents";
import { sourcesForItem, itemOwesCredit } from "@/lib/content-shared/sources/item-sources";
import { wikipediaTextSource } from "@/lib/content-shared/wikipedia-attribution";

const NAME = "0123_four_church_documents_in_their_own_words";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");
const sqlString = (v: string) => `'${v.replace(/'/g, "''")}'`;

describe(`migration ${NAME}`, () => {
  it("is marked recoverable and holds one guarded update per document", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(sql.match(/^UPDATE "PublishedContent"/gm)).toHaveLength(
      ORIGINAL_DOCUMENT_SUMMARIES.length,
    );
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b/);
  });

  for (const doc of ORIGINAL_DOCUMENT_SUMMARIES) {
    it(`${doc.slug}: stores the recorded summary and English https link, only over the Wikipedia text`, () => {
      const block = sql
        .split(/^UPDATE /m)
        .find((b) => b.includes(`"slug" = ${sqlString(doc.slug)}`));
      expect(block, doc.slug).toBeTruthy();
      expect(block).toContain(`'summary', ${sqlString(doc.summary)}::text`);
      expect(block).toContain(`'canonicalUrl', ${sqlString(doc.canonicalUrl)}::text`);
      expect(block).toContain(`LIKE ${sqlString(`${doc.replacesPrefix}%`)}`);
      expect(block).toContain(`'{"summary": "original"}'::jsonb`);
      expect(block).toContain(`"version" = content."version" + 1`);
      expect(doc.canonicalUrl).toMatch(/^https:\/\/www\.vatican\.va\/content\/[a-z0-9-]+\/en\//);
      expect(doc.summary.length).toBeGreaterThanOrEqual(100);
      expect(doc.summary.startsWith(doc.replacesPrefix)).toBe(false);

      const stored = {
        summary: doc.summary,
        canonicalUrl: doc.canonicalUrl,
        provenance: { summary: "original" },
        citations: ["https://www.wikidata.org/wiki/Q1", doc.canonicalUrl],
      };
      expect(wikipediaTextSource("CHURCH_DOCUMENT", stored)).toBeNull();
      const uses = sourcesForItem("CHURCH_DOCUMENT", doc.slug, stored);
      expect(itemOwesCredit(uses)).toBe(false);
      expect(uses.map((u) => u.source.key)).toEqual(["vatican-va"]);
    });
  }
});
