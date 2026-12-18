/**
 * Migration 0193 stores the editors' translations of every sentence 0190 and 0192 changed.
 * It must be exactly what the code generates from the knowledge files, cover every new
 * sentence in every language the site translates, and keep each protected name as written.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { EDITOR_TRANSLATIONS_2026_11_28 } from "@/lib/translation/editor/2026-11-28";
import { EDITOR_TRANSLATIONS_2026_12_06 } from "@/lib/translation/editor/2026-12-06";
import {
  CONFESSION_CLOSING,
  CORE_PRAYERS_MODEL,
  changedUnits,
  corePrayerRows,
  editorTranslationRows,
  editorTranslationSql,
  litanyChangedUnits,
  litanyEditorTranslationRows,
} from "@/lib/translation/editor/units";
import { MT_TARGET_LOCALES } from "@/lib/translation/languages";

const NAME = "0193_the_corrected_sentences_in_every_language";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(raw.replace(/^--[^\n]*$/gm, "").trim()).toMatch(/^SET LOCAL lock_timeout/);
  });

  it("is exactly the statement the code generates", () => {
    expect(raw).toContain(editorTranslationSql(editorTranslationRows()));
  });

  it("translates every new sentence into every language, and nothing else", () => {
    const units = changedUnits();
    const sources = new Set(units.map((u) => u.source));
    expect(sources.has(CONFESSION_CLOSING)).toBe(true);
    expect(new Set(Object.keys(EDITOR_TRANSLATIONS_2026_11_28))).toEqual(sources);
    const rows = editorTranslationRows();
    expect(rows).toHaveLength(units.length * MT_TARGET_LOCALES.length);
    for (const row of rows) {
      expect(row.text.trim().length).toBeGreaterThan(0);
      expect(row.text).not.toBe(row.unit.source);
      for (const span of row.unit.protect) expect(row.text, `${row.lang}: ${span}`).toContain(span);
    }
  });

  it("never stores the old sentences' wording", () => {
    expect(raw).not.toContain("past life");
    expect(raw).not.toContain("RCIA / OCIA office");
  });
});

describe("migration 0195_the_litany_of_humility_in_spanish", () => {
  const litanyRaw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0195_the_litany_of_humility_in_spanish",
      "migration.sql",
    ),
    "utf8",
  );

  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(litanyRaw).toContain("@idempotent-recoverable");
    expect(litanyRaw.replace(/^--[^\n]*$/gm, "").trim()).toMatch(/^SET LOCAL lock_timeout/);
  });

  it("is exactly the statement the code generates", () => {
    expect(litanyRaw).toContain(
      editorTranslationSql(litanyEditorTranslationRows(), "editors@2026-12-06"),
    );
  });

  it("gives Spanish for each of the sixteen changed sentences, and nothing else", () => {
    const units = litanyChangedUnits();
    expect(units).toHaveLength(16);
    expect(new Set(Object.keys(EDITOR_TRANSLATIONS_2026_12_06))).toEqual(
      new Set(units.map((u) => u.source)),
    );
    const rows = litanyEditorTranslationRows();
    expect(rows).toHaveLength(16);
    for (const row of rows) {
      expect(row.lang).toBe("es");
      expect(row.text).toMatch(/, líbrame, Jesús\.$/);
      expect(row.text).not.toContain("oh Jesús");
    }
  });
});

describe("migration 0198_the_first_prayers_in_every_language", () => {
  const coreRaw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0198_the_first_prayers_in_every_language",
      "migration.sql",
    ),
    "utf8",
  );
  const rows = corePrayerRows();

  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(coreRaw).toContain("@idempotent-recoverable");
    expect(coreRaw.replace(/^--[^\n]*$/gm, "").trim()).toMatch(/^SET LOCAL lock_timeout/);
  });

  it("is exactly the statement the code generates", () => {
    expect(coreRaw).toContain(
      editorTranslationSql(rows, CORE_PRAYERS_MODEL, { claimSameText: true }),
    );
  });

  it("gives each name and kind in all ten languages, with no row empty or doubled", () => {
    expect(new Set(rows.map((r) => `${r.lang}:${r.hash}`)).size).toBe(rows.length);
    for (const r of rows) expect(r.text.trim(), r.unit.source).not.toBe("");
    const titles = rows.filter((r) => r.unit.kind === "title");
    const languages = new Map<string, Set<string>>();
    for (const r of titles) {
      languages.set(r.unit.source, (languages.get(r.unit.source) ?? new Set()).add(r.lang));
    }
    for (const name of ["Our Father", "Litany of Saint Joseph", "Baptism", "Divine Mercy Novena"]) {
      expect(languages.get(name)?.size, name).toBe(MT_TARGET_LOCALES.length);
    }
  });

  it("keeps the Latin name a title gives in brackets", () => {
    const latin = ["Salve Regina", "Requiem Aeternam", "Sub Tuum Praesidium", "Tantum Ergo"];
    for (const r of rows.filter((x) => x.unit.kind === "title")) {
      for (const name of latin) {
        if (r.unit.source.includes(name)) expect(r.text, r.lang).toContain(name);
      }
    }
  });
});
