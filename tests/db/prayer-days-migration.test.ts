/**
 * Migration 0197 and the schema it matches: the days a member prayed. The date is all that is
 * kept (docs/api-v1.md §7.10; the Agreement says so), and the rows go with the account.
 * tests/integration/prayer-days.test.ts runs the migration again on a real database.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SCHEMA = readFileSync(join(ROOT, "prisma", "schema.prisma"), "utf8");
const SQL = readFileSync(
  join(ROOT, "prisma", "migrations", "0197_prayer_days", "migration.sql"),
  "utf8",
);
const model = (name: string) =>
  new RegExp(`model\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(SCHEMA)![1]!;

describe("schema", () => {
  it("keeps the member and the calendar date, and nothing else about a prayer", () => {
    const fields = model("UserPrayerDay")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//") && !line.startsWith("@@"))
      .map((line) => line.split(/\s+/)[0]);
    expect(fields).toEqual(["userId", "date", "user"]);
    expect(model("UserPrayerDay")).toMatch(/date\s+DateTime\s+@db\.Date/);
    expect(model("UserPrayerDay")).toMatch(/@@id\(\[userId, date\]\)/);
  });

  it("goes with the account", () => {
    expect(model("UserPrayerDay")).toMatch(
      /user\s+User\s+@relation\(fields: \[userId\], references: \[id\], onDelete: Cascade\)/,
    );
    expect(model("User")).toMatch(/prayerDays\s+UserPrayerDay\[\]/);
  });
});

describe("migration 0197", () => {
  const code = SQL.replace(/--[^\n]*/g, "");

  it("only adds a table, guarded, so it is safe to run again and while the old code serves", () => {
    expect(SQL).toMatch(/^-- @idempotent-recoverable$/m);
    expect(code).not.toMatch(
      /\bDROP\b|DELETE FROM|^\s*UPDATE\b|\bTRUNCATE\b|ALTER COLUMN|ADD COLUMN|RENAME|INSERT/im,
    );
    expect(code.match(/CREATE\s+(?:TABLE|INDEX|UNIQUE INDEX)/gi)).toEqual(["CREATE TABLE"]);
    expect(code).toMatch(/CREATE TABLE IF NOT EXISTS "UserPrayerDay"/);
    expect(code).toMatch(/IF NOT EXISTS \(SELECT 1 FROM pg_constraint/);
    expect(code).toMatch(/ON DELETE CASCADE/);
    // Before the first statement that takes a lock.
    expect(code.trim()).toMatch(/^SET LOCAL lock_timeout = '5s';/);
  });

  it("has the two columns of the model, with no moment of writing", () => {
    const table = /CREATE TABLE[^(]*\(([\s\S]*?)\n\);/.exec(code)![1]!;
    expect([...table.matchAll(/^\s+"(\w+)" ([A-Z ]+),/gm)].map((m) => `${m[1]} ${m[2]}`)).toEqual([
      "userId TEXT NOT NULL",
      "date DATE NOT NULL",
    ]);
    expect(table).toMatch(/PRIMARY KEY \("userId", "date"\)/);
  });

  it("is the only migration with its number", () => {
    const numbered = readdirSync(join(ROOT, "prisma", "migrations")).filter((name) =>
      name.startsWith("0197_"),
    );
    expect(numbered).toEqual(["0197_prayer_days"]);
  });
});
