/**
 * Migration 0162 confirms the Diocese of St. Augustine's parishes from its own directory.
 * Every update must be guarded (id, slug, the street and postal code read from production,
 * no verifiedFields yet), store the confirmed fields' names, and write the internal
 * verification rows; doubted matches stay out.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { confirmedParishFields } from "@/lib/content-shared/parish-confirmed";

const NAME = "0162_diocese_of_st_augustine_parishes_at_their_official_addresses";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");
const updates = sql.split('UPDATE "PublishedContent" AS content').slice(1);

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable, bounds its locks and removes nothing", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|"isPublished"/);
  });

  it("guards every update on the row as read, and confirms only what it stores", () => {
    expect(updates.length).toBe(33);
    const ids = new Set<string>();
    for (const u of updates) {
      const id = /content\."id" = '([^']+)'/.exec(u)?.[1];
      expect(id).toBeTruthy();
      expect(ids.has(id!)).toBe(false);
      ids.add(id!);
      expect(u).toMatch(/content\."slug" = '[^']+'/);
      expect(u).toContain(`(content."payload"->>'address') IS NOT DISTINCT FROM`);
      expect(u).toContain(`(content."payload"->>'postalCode') IS NOT DISTINCT FROM`);
      expect(u).toContain(`AND NOT (content."payload" ? 'verifiedFields');`);
      const stored = JSON.parse(/\|\| '(\{[^']*\})'::jsonb/.exec(u)![1]!) as Record<
        string,
        unknown
      >;
      const confirmed = confirmedParishFields(stored);
      expect(confirmed.has("address") && confirmed.has("postalCode")).toBe(true);
      for (const field of confirmed) expect(stored).toHaveProperty(field);
      expect(confirmed.has("location")).toBe(false);
    }
  });

  it("leaves out the doubted match and gives an Eastern parish no Latin diocese", () => {
    expect(sql).not.toContain("holy-faith-catholic-church-gainesville");
    const syriac = updates.find((u) => u.includes("our-lady-of-peace-syriac"))!;
    expect(syriac).not.toContain("Diocese of St. Augustine");
  });

  it("records each confirmation internally and registers the source", () => {
    expect(sql.match(/INSERT INTO "ParishFieldVerification"/g)?.length).toBe(33);
    expect(sql).toContain(`'us-diocese-st-augustine'`);
  });
});
