/**
 * Migration 0161 withdraws exactly two listings on their own bodies' evidence (the owner's
 * standing yes of 2026-11-28): it backs each up into ParishRemoval first, rejects the
 * checklist item so no sweep brings it back, and unpublishes; it never deletes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const NAME = "0161_withdraw_the_sspx_chapel_and_the_lutheran_church_listed_as_parishes";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/--[^\n]*/g, "");

const ROWS = [
  ["cmvwmk4dt0qdzirm6me43c6xy", "st-michael-the-archangel-catholic-church-jacksonville"],
  ["cmvwmettk053rirm6ilkwx1j5", "k-k-k-t-mwanza"],
] as const;

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable, bounds its locks and deletes nothing", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|TRUNCATE/);
  });

  it("backs up, rejects and unpublishes the same two rows, matched by id, slug and title", () => {
    const statements = sql.split(/;\s*\n/).filter((s) => s.trim());
    const backup = statements.findIndex((s) => s.includes('INSERT INTO "ParishRemoval"'));
    const reject = statements.findIndex((s) => s.includes('UPDATE "ChecklistItem"'));
    const unpublish = statements.findIndex((s) => s.includes('"isPublished" = false'));
    expect(backup).toBeGreaterThanOrEqual(0);
    expect(backup).toBeLessThan(reject);
    expect(reject).toBeLessThan(unpublish);
    for (const i of [backup, reject, unpublish]) {
      for (const [id, slug] of ROWS) {
        expect(statements[i]).toContain(`'${id}'`);
        expect(statements[i]).toContain(`'${slug}'`);
      }
      expect(statements[i]).toContain('content."title" = withdrawn."title"');
    }
    expect(statements[backup]).toContain("to_jsonb(content.*)");
    expect(statements[backup]).toContain('ON CONFLICT ("contentId") DO NOTHING');
  });

  it("records official evidence for each", () => {
    expect(sql).toContain("https://www.stmichaelcatholic.org/");
    expect(sql).toContain("Society of Saint Pius X");
    expect(sql).toContain("https://elct.or.tz/");
  });
});
