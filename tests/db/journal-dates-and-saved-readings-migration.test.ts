/**
 * Migration 0196 and the schema it matches: the journal's optional date, and saved
 * readings, which go with the account (the erase deletes the User row and every
 * `onDelete: Cascade` row follows, docs/api-v1.md §7.4).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SCHEMA = readFileSync(join(ROOT, "prisma", "schema.prisma"), "utf8");
const SQL = readFileSync(
  join(ROOT, "prisma", "migrations", "0196_journal_dates_and_saved_readings", "migration.sql"),
  "utf8",
);
const model = (name: string) =>
  new RegExp(`model\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(SCHEMA)![1]!;

describe("schema", () => {
  it("gives JournalEntry an optional calendar date and an index by member and date", () => {
    const block = model("JournalEntry");
    expect(block).toMatch(/entryDate\s+DateTime\?\s+@db\.Date/);
    expect(block).toMatch(/@@index\(\[userId, entryDate\]\)/);
  });

  it("keeps one saved reading per member, day, Church, Mass and variant, erased with the account", () => {
    const block = model("UserSavedReading");
    expect(block).toMatch(/date\s+DateTime\s+@db\.Date/);
    expect(block).toMatch(/mass\s+String\s+@default\(""\)/);
    expect(block).toMatch(/variant\s+String\s+@default\(""\)/);
    expect(block).toMatch(/@@unique\(\[userId, date, church, mass, variant\]\)/);
    expect(block).toMatch(/@@index\(\[userId, createdAt\]\)/);
    expect(block).toMatch(
      /user\s+User\s+@relation\(fields: \[userId\], references: \[id\], onDelete: Cascade\)/,
    );
    expect(model("User")).toMatch(/savedReadings\s+UserSavedReading\[\]/);
  });
});

describe("migration 0196", () => {
  it("is additive: no drop, no rewrite, nothing but new objects", () => {
    const code = SQL.replace(/--[^\n]*/g, "");
    expect(code).not.toMatch(
      /\bDROP\b|DELETE FROM|^\s*UPDATE\b|\bTRUNCATE\b|ALTER COLUMN|RENAME/im,
    );
    expect(code).toMatch(/ADD COLUMN IF NOT EXISTS "entryDate" DATE;/);
    expect(code).toMatch(/CREATE TABLE IF NOT EXISTS "UserSavedReading"/);
    expect(code).toMatch(/"date" DATE NOT NULL/);
    expect(code).toMatch(/ON DELETE CASCADE/);
    expect(code).toMatch(/SET LOCAL lock_timeout/);
  });
});
