/**
 * Migration 0148 refiles saints whose stored type contradicts their sources. Each update must
 * touch only its own saint, only while the old type is stored, and write a type the schema
 * accepts, with the subtitle's role word moved to match.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const raw = readFileSync(
  join(
    process.cwd(),
    "prisma",
    "migrations",
    "0148_saints_filed_by_the_role_their_sources_give",
    "migration.sql",
  ),
  "utf8",
);
const body = raw.replace(/^--[^\n]*$/gm, "");

const LABELS: Record<string, string> = {
  martyr: "Martyr",
  doctor_of_the_church: "Doctor of the Church",
  bishop: "Bishop",
  founder: "Religious founder",
  missionary: "Missionary",
  religious: "Religious",
  lay: "Lay faithful",
  confessor: "Confessor",
  other: "Saint",
};

const REFILED: ReadonlyArray<readonly [string, string, string]> = [
  ["saint-mykolas-giedraitis", "martyr", "religious"],
  ["saint-hesychius-of-cazorla", "martyr", "bishop"],
  ["saint-leucius-of-brindisi", "martyr", "bishop"],
  ["saint-felix-of-nola", "martyr", "confessor"],
  ["saint-natalia-of-nicomedia", "martyr", "other"],
  ["saint-libertine", "martyr", "other"],
  ["saint-savina-of-milan", "martyr", "other"],
  ["saint-cassian-of-tangier", "other", "martyr"],
  ["saint-edward-colman", "other", "martyr"],
  ["saint-john-yi-yun-il", "other", "martyr"],
  ["saint-philemon", "other", "martyr"],
  ["saint-john-of-damascus", "religious", "doctor_of_the_church"],
  ["saint-peter-canisius", "religious", "doctor_of_the_church"],
  ["saint-giuseppe-maria-tomasi", "bishop", "religious"],
  ["saint-berno-of-cluny", "bishop", "religious"],
  ["saint-cadoc", "bishop", "religious"],
  ["saint-severus-of-avranches", "religious", "bishop"],
  ["saint-gildas", "missionary", "religious"],
  ["saint-mungo", "founder", "bishop"],
  ["saint-jean-baptiste-fouque", "founder", "religious"],
  ["saint-giuseppe-tovini", "founder", "lay"],
  ["saint-elisabetta-canori-mora", "religious", "lay"],
  ["saint-conval", "missionary", "other"],
  ["saint-filippo-smaldone", "religious", "founder"],
  ["saint-aemilianus", "martyr", "confessor"],
  ["saint-gamelbert-of-michaelsbuch", "founder", "religious"],
  ["saint-bruna-pellesi", "missionary", "religious"],
  ["saint-pablo-de-anda-padilla", "religious", "founder"],
] as const;

describe("migration 0148_saints_filed_by_the_role_their_sources_give", () => {
  it("is guarded, targeted and changes nothing but the type and its role word", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b|isPublished|"title"/);
    expect(body.match(/^UPDATE /gm)).toHaveLength(REFILED.length);
  });
  for (const [slug, from, to] of REFILED) {
    it(`${slug}: ${from} -> ${to}`, () => {
      const start = body.indexOf(`"slug" = '${slug}'`);
      expect(start).toBeGreaterThan(-1);
      const block = body.slice(body.lastIndexOf("UPDATE", start), body.indexOf(";", start));
      expect(block).toContain(`jsonb_build_object('saintType', '${to}'::text)`);
      expect(block).toContain(`content."payload"->>'saintType' = '${from}'`);
      expect(block).toContain(`'(^|· )${LABELS[from]}(?=,| ·|$)', '\\1${LABELS[to]}'`);
      expect(block).toContain(`content."contentType" = 'SAINT'`);
    });
  }
});
