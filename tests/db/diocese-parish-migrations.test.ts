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

const CASES = [
  {
    NAME: "0162_diocese_of_st_augustine_parishes_at_their_official_addresses",
    count: 33,
    source: "us-diocese-st-augustine",
    doubted: "holy-faith-catholic-church-gainesville" as string | null,
    eastern: "our-lady-of-peace-syriac" as string | null,
    diocese: "Diocese of St. Augustine",
  },
  {
    NAME: "0163_diocese_of_orlando_parishes_at_their_official_addresses",
    count: 48,
    source: "us-diocese-orlando",
    doubted: null,
    eastern: null,
    diocese: "Diocese of Orlando",
  },
  {
    NAME: "0164_diocese_of_st_petersburg_parishes_at_their_official_addresses",
    count: 47,
    source: "us-diocese-st-petersburg",
    doubted: null,
    eastern: null,
    diocese: "Diocese of St. Petersburg",
  },
  {
    NAME: "0165_diocese_of_venice_parishes_at_their_official_addresses",
    count: 19,
    source: "us-diocese-venice",
    doubted: null,
    eastern: null,
    diocese: "Diocese of Venice",
  },
  {
    NAME: "0166_diocese_of_scranton_parishes_at_their_official_addresses",
    count: 16,
    source: "us-diocese-scranton",
    doubted: null,
    eastern: null,
    diocese: "Diocese of Scranton",
  },
  {
    NAME: "0167_diocese_of_wilmington_parishes_at_their_official_addresses",
    count: 26,
    source: "us-diocese-wilmington",
    doubted: "st-john-the-baptist-roman-catholic-church-new",
    eastern: null,
    diocese: "Diocese of Wilmington",
  },
  {
    NAME: "0168_archdiocese_of_hartford_parishes_at_their_official_addresses",
    count: 21,
    source: "us-archdiocese-hartford",
    doubted: null,
    eastern: null,
    diocese: "Archdiocese of Hartford",
  },
];

describe.each(CASES)("migration $NAME", ({ NAME, count, source, doubted, eastern, diocese }) => {
  const raw = readFileSync(
    join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
    "utf8",
  );
  const sql = raw.replace(/^--[^\n]*$/gm, "");
  const updates = sql.split('UPDATE "PublishedContent" AS content').slice(1);

  it("is certified re-runnable, bounds its locks and removes nothing", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|"isPublished"/);
  });

  it("guards every update on the row as read, and confirms only what it stores", () => {
    expect(updates.length).toBe(count);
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
    if (doubted) expect(sql).not.toContain(doubted);
    if (eastern) expect(updates.find((u) => u.includes(eastern))!).not.toContain(diocese);
    for (const u of updates) {
      if (/syriac|maronite|byzantine|melkite|syro/i.test(u.split("\n")[0] ?? "")) {
        expect(u).not.toContain(`"diocese":"${diocese}"`);
      }
    }
  });

  it("records each confirmation internally and registers the source", () => {
    expect(sql.match(/INSERT INTO "ParishFieldVerification"/g)?.length).toBe(count);
    expect(sql).toContain(`'${source}'`);
  });
});
