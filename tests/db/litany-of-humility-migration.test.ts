/**
 * Migration 0194 changes the Litany of Humility's response from "deliver me, O Jesus." to
 * "deliver me, Jesus." on the day it deploys. It must change the live row only while the row
 * still holds exactly the old text, and it must leave the row as the curated entry has it,
 * or the worker's next curated sync would change it back.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { findCuratedEntry } from "@/lib/checklist";

const NAME = "0194_the_litany_of_humility_answers_deliver_me_jesus";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");

const LITERAL = "'(?:[^']|'')*'";
const unquote = (literal: string) => literal.slice(1, -1).replace(/''/g, "'");

const newBody = new RegExp(`to_jsonb\\((${LITERAL})::text\\)`).exec(sql);
const oldBody = new RegExp(`"payload"->>'body' = (${LITERAL});`).exec(sql);

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
  });

  it("updates one named prayer, guarded on its exact old body", () => {
    expect(sql.match(/UPDATE "PublishedContent"/g)).toHaveLength(1);
    expect(sql).toContain(`"contentType" = 'PRAYER'::"ChecklistContentType"`);
    expect(sql).toContain(`"slug" = 'litany-of-humility'`);
    expect(newBody).toBeTruthy();
    expect(oldBody).toBeTruthy();
    expect(sql).toContain(`"contentChecksum" = NULL`);
  });

  it("changes only the sixteen responses", () => {
    const before = unquote(oldBody![1]!);
    const after = unquote(newBody![1]!);
    expect(before.split(", deliver me, O Jesus.")).toHaveLength(17);
    expect(after.split(", deliver me, Jesus.")).toHaveLength(17);
    expect(after).not.toContain("O Jesus.");
    expect(before.replaceAll(", deliver me, O Jesus.", ", deliver me, Jesus.")).toBe(after);
    // The opening and the second half are untouched.
    expect(after.startsWith("O Jesus, meek and humble of heart, hear me.\n")).toBe(true);
    expect(after.match(/, Jesus, grant me the grace to desire it\./g)).toHaveLength(7);
  });

  it("leaves the row as the curated entry has it", () => {
    const body = String(findCuratedEntry("PRAYER", "litany-of-humility")?.payload.body);
    expect(unquote(newBody![1]!)).toBe(body);
    expect(body).not.toContain("deliver me, O Jesus");
  });

  it("cannot run twice, since the old body is not the new one", () => {
    expect(unquote(oldBody![1]!)).not.toBe(unquote(newBody![1]!));
  });
});
