/** Migration 0167 republishes the four Warsaw churches wrongly merged on 2026-11-01. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const NAME = "0167_restore_four_warsaw_churches_wrongly_merged";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");

describe(`migration ${NAME}`, () => {
  it("is re-runnable, bounds its locks and deletes nothing", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|TRUNCATE/); // ON COMMIT DROP is the temp table
  });

  it("restores exactly four rows, each only while hidden under its own keeper", () => {
    const values = [...sql.matchAll(/\('(cmts[a-z0-9]+)', '([a-z0-9-]+)', '([a-z0-9-]+)'\)/g)];
    expect(values.map((v) => v[2])).toEqual([
      "koscio-parafialny-pw-sw-zygmunta-warszawa",
      "koscio-pw-swietego-jozefa-oblubienca-najswietszej-maryi-panny-warszawa",
      "katedra-polowa-wojska-polskiego-najswietszej-maryi-panny-krolowej-polski-warszaw",
      "koscio-pw-pos-ania-uczniow-panskich-warszawa",
    ]);
    expect(sql).toContain(`NOT content."isPublished"`);
    expect(sql).toContain(`->>'keeperSlug' = wrong."keeperSlug"`);
  });

  it("snapshots, keeps the old dedup record under _meta.restored and logs the restore", () => {
    expect(sql).toContain('INSERT INTO "PublishedContentVersion"');
    expect(sql).toContain("'wasDedup'");
    expect(sql).toContain("parish_wrong_merge_restored");
  });
});
