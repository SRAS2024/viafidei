/**
 * Migration 0126 names Louise-Thérèse de Montaignac and Tiburcio Arnáiz Muñoz Blessed. The
 * stage it stores must be the one the worker derives (STAGE_CORRECTIONS), and each update
 * must touch its row only while the old title is still there.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { STAGE_CORRECTIONS } from "@/lib/admin-worker/structured/saint-facts";

const NAME = "0126_two_blesseds_named_as_the_church_names_them";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");

describe("migration 0146_saint_mantovani_and_blessed_stollenwerk", () => {
  const raw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0146_saint_mantovani_and_blessed_stollenwerk",
      "migration.sql",
    ),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  it("sets each stage only while the old title is there, and the worker agrees", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(body).toContain(`SET "title" = 'Saint Maria Domenica Mantovani'`);
    expect(body).toContain(`AND content."title" = 'Blessed Maria Domenica Mantovani'`);
    expect(body).toContain(`SET "title" = 'Blessed Helena Stollenwerk'`);
    expect(body).toContain(`AND content."title" = 'Saint Helena Stollenwerk'`);
    expect(STAGE_CORRECTIONS.get("Q3847250")).toBe("canonized");
    expect(STAGE_CORRECTIONS.get("Q71103")).toBe("beatified");
  });
});

describe("migration 0144_blessed_michal_kozal", () => {
  const raw = readFileSync(
    join(process.cwd(), "prisma", "migrations", "0144_blessed_michal_kozal", "migration.sql"),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  it("names him Blessed only while the old title is there, and the worker agrees", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(body).toContain(`SET "title" = 'Blessed Michał Kozal'`);
    expect(body).toContain(`AND content."title" = 'Saint Michał Kozal'`);
    expect(body).toContain(`"slug" = 'saint-micha-kozal'`);
    expect(STAGE_CORRECTIONS.get("Q936256")).toBe("beatified");
  });
});

describe("migration 0142_blessed_beatrice_d_este", () => {
  const raw = readFileSync(
    join(process.cwd(), "prisma", "migrations", "0142_blessed_beatrice_d_este", "migration.sql"),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  it("names her Blessed only while the old title is there, and the worker agrees", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(body).toContain(`SET "title" = 'Blessed Beatrice d''Este'`);
    expect(body).toContain(`'{"canonicalName":"Beatrice d''Este"}'::jsonb`);
    expect(body).toContain(`SET "canonicalName" = 'Blessed Beatrice d''Este'`);
    // Renaming her "Beatrice II" waits for the owner's yes.
    expect(body).not.toContain("Beatrice II");
    expect(body).toContain(`AND content."title" = 'Saint Beatrice d''Este'`);
    expect(body).toContain(`"slug" = 'saint-beatrice-d-este-q3822690'`);
    expect(STAGE_CORRECTIONS.get("Q3822690")).toBe("beatified");
  });
});

describe("migration 0140_three_blesseds_named_as_the_church_names_them", () => {
  const raw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0140_three_blesseds_named_as_the_church_names_them",
      "migration.sql",
    ),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  for (const [name, old, qid] of [
    ["Peter Donders", "Saint", "Q2528626"],
    ["Nikolaus Gross", "Saint", "Q68294"],
    ["Teresio Olivelli", "Venerable", "Q3984333"],
  ] as const) {
    it(`${name}: Blessed only while the old title is there, and the worker agrees`, () => {
      expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
      expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
      expect(body).toContain(`SET "title" = 'Blessed ${name}'`);
      expect(body).toContain(`AND content."title" = '${old} ${name}'`);
      expect(STAGE_CORRECTIONS.get(qid)).toBe("beatified");
    });
  }
  it("files Teresio Olivelli as the Church does: a martyr, memorial 16 January", () => {
    expect(body).toContain(`THEN 'Blessed · Martyr · Feast January 16'`);
    expect(body).toContain(
      `WHEN content."payload"->>'saintType' = 'founder' THEN jsonb_build_object('saintType', 'martyr'::text)`,
    );
    expect(body).toContain(
      `WHEN content."payload"->>'feastDay' = '01-17' THEN jsonb_build_object('feastDay', '01-16'::text, 'feastMonth', 1, 'feastDayOfMonth', 16)`,
    );
    // The indexed columns the filters and the saints-of-the-day list read move with the payload.
    expect(body).toContain(
      `"subtype" = CASE WHEN content."payload"->>'saintType' = 'founder' THEN 'martyr' ELSE content."subtype" END`,
    );
    expect(body).toContain(
      `"feastMonth" = CASE WHEN content."payload"->>'feastDay' = '01-17' THEN 1 ELSE content."feastMonth" END`,
    );
    expect(body).toContain(
      `"feastDayOfMonth" = CASE WHEN content."payload"->>'feastDay' = '01-17' THEN 16 ELSE content."feastDayOfMonth" END`,
    );
  });
});

describe("migration 0138_blessed_franciszek_rogaczewski", () => {
  const raw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0138_blessed_franciszek_rogaczewski",
      "migration.sql",
    ),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  it("names him Blessed only while the old title is there, and the worker agrees", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(body).toContain(`SET "title" = 'Blessed Franciszek Rogaczewski'`);
    expect(body).toContain(`AND content."title" = 'Saint Franciszek Rogaczewski'`);
    expect(STAGE_CORRECTIONS.get("Q445645")).toBe("beatified");
  });
});

describe("migration 0133_blessed_maria_emilia_riquelme", () => {
  const raw = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0133_blessed_maria_emilia_riquelme",
      "migration.sql",
    ),
    "utf8",
  );
  const body = raw.replace(/^--[^\n]*$/gm, "");
  it("names her Blessed only while the old title is there, and the worker agrees", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(body).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(body).toContain(`SET "title" = 'Blessed María Emilia Riquelme'`);
    expect(body).toContain(`AND content."title" = 'Venerable María Emilia Riquelme'`);
    expect(STAGE_CORRECTIONS.get("Q55837909")).toBe("beatified");
  });
});

describe("migration 0128_blessed_jean_baptiste_fouque", () => {
  const raw0128 = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "0128_blessed_jean_baptiste_fouque",
      "migration.sql",
    ),
    "utf8",
  );
  const sql0128 = raw0128.replace(/^--[^\n]*$/gm, "");
  it("names him Blessed only while the old title is there, and the worker agrees", () => {
    expect(raw0128.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(sql0128).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(sql0128).toContain(`SET "title" = 'Blessed Jean-Baptiste Fouque'`);
    expect(sql0128).toContain(`AND content."title" = 'Venerable Jean-Baptiste Fouque'`);
    expect(sql0128).toContain(`'canonizationStatus', 'beatified'::text`);
    expect(STAGE_CORRECTIONS.get("Q3164090")).toBe("beatified");
  });
});

describe(`migration ${NAME}`, () => {
  it("is recoverable and only updates", () => {
    expect(raw.startsWith("-- @idempotent-recoverable")).toBe(true);
    expect(sql).not.toMatch(/\bDELETE\b|\bDROP\b|\bTRUNCATE\b|\bINSERT\b/);
    expect(sql.match(/^UPDATE /gm)).toHaveLength(4);
  });

  for (const [slug, qid, oldTitle, newTitle] of [
    [
      "saint-louise-therese-de-montaignac",
      "Q456410",
      "Saint Louise Thérèse de Montaignac",
      "Blessed Louise Thérèse de Montaignac",
    ],
    [
      "saint-tiburcio-arnaiz-munoz",
      "Q28740754",
      "Venerable Tiburcio Arnaiz Muñoz",
      "Blessed Tiburcio Arnaiz Muñoz",
    ],
  ] as const) {
    it(`${slug}: Blessed in the row, the checklist item and the worker's stage`, () => {
      const block = sql.split(/^UPDATE /m).find((b) => b.includes(`"slug" = '${slug}'`));
      expect(block).toContain(`SET "title" = '${newTitle}'`);
      expect(block).toContain(`AND content."title" = '${oldTitle}'`);
      expect(block).toContain(`'canonizationStatus', 'beatified'::text`);
      expect(sql).toContain(`"canonicalSlug" = '${slug}'`);
      expect(STAGE_CORRECTIONS.get(qid)).toBe("beatified");
    });
  }
});

describe("every title migration of the lane (0126-0146)", () => {
  const STAGES: Record<string, readonly string[]> = {
    "0126_two_blesseds_named_as_the_church_names_them": ["beatified", "beatified"],
    "0128_blessed_jean_baptiste_fouque": ["beatified"],
    "0133_blessed_maria_emilia_riquelme": ["beatified"],
    "0138_blessed_franciszek_rogaczewski": ["beatified"],
    "0140_three_blesseds_named_as_the_church_names_them": ["beatified", "beatified", "beatified"],
    "0142_blessed_beatrice_d_este": ["beatified"],
    "0144_blessed_michal_kozal": ["beatified"],
    "0146_saint_mantovani_and_blessed_stollenwerk": ["canonized", "beatified"],
  };
  for (const [name, stages] of Object.entries(STAGES)) {
    it(`${name}: each stage exact, each update guarded by the old title or name`, () => {
      const body = readFileSync(
        join(process.cwd(), "prisma", "migrations", name, "migration.sql"),
        "utf8",
      ).replace(/^--[^\n]*$/gm, "");
      const content = body.split(/^UPDATE "PublishedContent"/m).slice(1);
      const items = body.split(/^UPDATE "ChecklistItem"/m).slice(1);
      expect(content).toHaveLength(stages.length);
      expect(items).toHaveLength(stages.length);
      content.forEach((block, i) => {
        const update = block.slice(0, block.indexOf(";"));
        expect(update).toContain(`jsonb_build_object('canonizationStatus', '${stages[i]}'::text)`);
        expect(update).toContain(`content."contentType" = 'SAINT'::"ChecklistContentType"`);
        expect(update).toMatch(/AND content\."title" = '[^']+(?:''[^']*)*'$/m);
        expect(update).not.toMatch(/isPublished|unpublishedAt/);
      });
      for (const block of items) {
        const update = block.slice(0, block.indexOf(";"));
        expect(update).toContain(`item."contentType" = 'SAINT'::"ChecklistContentType"`);
        expect(update).toMatch(/AND item\."canonicalName" = '/);
      }
    });
  }
});
