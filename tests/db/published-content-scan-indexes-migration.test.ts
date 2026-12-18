/**
 * Migration 0199: three indexes on PublishedContent and fixed autovacuum thresholds.
 * Production has the indexes and settings before the deploy (built by hand, the indexes
 * CONCURRENTLY), so there this file must be a no-op that takes no lock on either table
 * and that any start can re-run; and the directory index is only used while its
 * expression matches the plain directory's ORDER BY exactly.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const RAW = readFileSync(
  join(ROOT, "prisma", "migrations", "0199_published_content_scan_indexes", "migration.sql"),
  "utf8",
);
const SQL = RAW.replace(/--[^\n]*/g, "");
const PUBLISHED = readFileSync(join(ROOT, "src", "lib", "data", "published.ts"), "utf8");

describe("migration 0199", () => {
  it("is certified re-runnable on its first line, so a failed start heals itself", () => {
    expect(RAW.split("\n")[0]).toBe("-- @idempotent-recoverable");
  });

  it("creates exactly the three indexes, each only if missing and never CONCURRENTLY", () => {
    const created = [...SQL.matchAll(/CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+"([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(created).toEqual([
      "PublishedContent_type_pub_id_cover_idx",
      "PublishedContent_parish_directory_idx",
      "PublishedContent_published_non_parish_idx",
    ]);
    expect(SQL.match(/CREATE\s+INDEX/g)).toHaveLength(3);
    // prisma migrate deploy runs the file in one transaction.
    expect(SQL).not.toMatch(/CONCURRENTLY/i);
    expect(SQL).not.toMatch(/\bDROP\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|\bTRUNCATE\b|RENAME/i);
  });

  it("covers the sitemap chunk query without a partial predicate Prisma's bound parameter cannot match", () => {
    expect(SQL).toContain(
      'ON "PublishedContent" ("contentType", "isPublished", "id") INCLUDE ("slug", "updatedAt");',
    );
  });

  it("orders the directory index exactly as the plain directory orders its parishes", () => {
    const plainOrder = `CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END, "title" ASC, "id" ASC`;
    expect(PUBLISHED).toContain(`: Prisma.sql\`${plainOrder}\`;`);
    expect(SQL).toContain(
      `ON "PublishedContent" ((CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END), "title", "id") WHERE "contentType" = 'PARISH' AND "isPublished";`,
    );
    expect(PUBLISHED).toContain(`Prisma.sql\`"contentType" = 'PARISH'::"ChecklistContentType"\``);
    expect(PUBLISHED).toContain('Prisma.sql`"isPublished"`');
    expect(RAW).toMatch(/MUST stay identical to the plain-directory ORDER BY/);
  });

  it("bounds its wait for the table before anything that locks it", () => {
    const lockTimeoutAt = SQL.search(/SET\s+LOCAL\s+lock_timeout\s*=\s*'5s'/);
    expect(lockTimeoutAt).toBeGreaterThanOrEqual(0);
    expect(lockTimeoutAt).toBeLessThan(SQL.search(/CREATE\s+INDEX|ALTER\s+TABLE/));
  });

  it("builds or sets each thing only when it is missing, so over production it takes no lock", () => {
    // A CREATE INDEX IF NOT EXISTS that finds its index still takes a SHARE lock on the table
    // before it looks, and waits for every open write; ALTER TABLE ... SET waits for a VACUUM.
    const block = SQL.match(/DO \$\$([\s\S]*?)END \$\$;/)?.[1] ?? "";
    expect(SQL.replace(/DO \$\$[\s\S]*?END \$\$;/, "")).not.toMatch(/CREATE\s+INDEX|ALTER\s+TABLE/);
    for (const name of [
      "PublishedContent_type_pub_id_cover_idx",
      "PublishedContent_parish_directory_idx",
      "PublishedContent_published_non_parish_idx",
    ]) {
      expect(block).toMatch(
        new RegExp(
          `IF to_regclass\\('"${name}"'\\) IS NULL THEN\\s+CREATE INDEX IF NOT EXISTS "${name}" ON "PublishedContent" `,
        ),
      );
    }
    const settings = [
      ...block.matchAll(
        /IF NOT \(COALESCE\(\(SELECT reloptions FROM pg_class WHERE oid = '"(\w+)"'::regclass\), '\{\}'\) @> ARRAY\[([^\]]*)\]\) THEN\s+ALTER TABLE "(\w+)" SET \(([^)]*)\);/g,
      ),
    ];
    expect(settings.map((m) => m[3])).toEqual(["PublishedContent", "ParishFieldVerification"]);
    for (const [, checked, wanted, table, set] of settings) {
      expect(checked).toBe(table);
      // The check asks for exactly what the ALTER sets, written as Postgres stores it.
      const stored = set!.split(",").map((s) => s.trim().replace(/\s*=\s*/, "="));
      expect(wanted!.split(",").map((s) => s.trim().replace(/^'|'$/g, ""))).toEqual(stored);
    }
  });

  it("vacuums after a fixed number of changes, not a fraction of the table", () => {
    expect(SQL).toContain(
      'ALTER TABLE "PublishedContent" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 5000, autovacuum_analyze_scale_factor = 0.02);',
    );
    expect(SQL).toContain(
      'ALTER TABLE "ParishFieldVerification" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_analyze_scale_factor = 0.05);',
    );
  });
});
