/**
 * The six-digit code beside every verification link arrives without holding up the deploy
 * or touching a row: two nullable columns on EmailVerificationToken (0094).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { addColumnIfMissing } from "@/lib/startup/ensure-email-tables";

const sql = readFileSync(
  join(process.cwd(), "prisma", "migrations", "0094_email_verification_code", "migration.sql"),
  "utf8",
);
const body = sql.replace(/--[^\n]*/g, "");

describe("0094_email_verification_code", () => {
  it("carries the deploy's marker and a bounded wait for its lock", () => {
    expect(sql).toContain("@idempotent-recoverable");
    expect(body).toMatch(/SET LOCAL lock_timeout = '5s';/);
  });

  it("adds two nullable columns, each only if missing, and writes no row", () => {
    expect(body).toMatch(
      /ALTER TABLE "EmailVerificationToken" ADD COLUMN IF NOT EXISTS "codeHash" TEXT;/,
    );
    expect(body).toMatch(
      /ALTER TABLE "EmailVerificationToken" ADD COLUMN IF NOT EXISTS "codeAttempts" INTEGER;/,
    );
    expect(body).not.toMatch(/NOT NULL|DEFAULT|UPDATE|DELETE|INSERT|DROP/i);
  });

  it("matches the schema, so Prisma selects columns that exist", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const model = /model EmailVerificationToken \{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";
    expect(model).toMatch(/codeHash\s+String\?/);
    expect(model).toMatch(/codeAttempts\s+Int\?/);
  });

  it("is checked at startup, and the boot-time safety net adds the columns too, looking first", () => {
    const validator = readFileSync(join(process.cwd(), "scripts", "validate-db.js"), "utf8");
    const columns = /EmailVerificationToken: \[([\s\S]*?)\]/.exec(validator)?.[1] ?? "";
    expect(columns).toContain('"codeHash"');
    expect(columns).toContain('"codeAttempts"');
    const ensure = readFileSync(
      join(process.cwd(), "src", "lib", "startup", "ensure-email-tables.ts"),
      "utf8",
    );
    expect(ensure).toContain('addColumnIfMissing("EmailVerificationToken", "codeHash", "TEXT")');
    expect(ensure).toContain(
      'addColumnIfMissing("EmailVerificationToken", "codeAttempts", "INTEGER")',
    );
    // The lock-taking ALTER runs only when the catalogue says the column is missing.
    const sql = addColumnIfMissing("EmailVerificationToken", "codeHash", "TEXT");
    expect(sql).toMatch(/IF NOT EXISTS \(\s*SELECT 1 FROM information_schema\.columns/);
    expect(sql).toContain("table_name = 'EmailVerificationToken' AND column_name = 'codeHash'");
    expect(sql).toContain(
      'ALTER TABLE "EmailVerificationToken" ADD COLUMN IF NOT EXISTS "codeHash" TEXT;',
    );
  });

  it("is the only migration numbered 0094 (the api lane's range, 0089–0099)", () => {
    const named = readdirSync(join(process.cwd(), "prisma", "migrations")).filter((name) =>
      name.startsWith("0094_"),
    );
    expect(named).toEqual(["0094_email_verification_code"]);
  });
});
