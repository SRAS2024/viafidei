/**
 * Migration 0190 names Franciszka Siedliska Blessed and replaces her Wikipedia biography with
 * the editors' own text. What it stores must be what the worker derives (her stage in
 * STAGE_CORRECTIONS, the title from her bare name, the subtitle), what the hand-written record
 * says, and it must change her row only while it still holds the old values.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BLESSED_FRANCISZKA_SIEDLISKA as SIEDLISKA } from "@/lib/admin-worker/structured/hand-written-saints";
import {
  STAGE_CORRECTIONS,
  resolveCanonizationStatus,
  saintDisplayTitle,
  type SaintFacts,
} from "@/lib/admin-worker/structured/saint-facts";
import { validatePayload } from "@/lib/checklist";
import { generateContentSubtitle } from "@/lib/content-shared/content-subtitle";
import { saintDetailEyebrow } from "@/lib/content-shared/saints";
import { wikipediaTextSource } from "@/lib/content-shared/wikipedia-attribution";

const NAME = "0190_blessed_franciszka_siedliska_in_her_own_story";
const raw = readFileSync(
  join(process.cwd(), "prisma", "migrations", NAME, "migration.sql"),
  "utf8",
);
const sql = raw.replace(/^--[^\n]*$/gm, "");
const sqlString = (v: string) => `'${v.replace(/'/g, "''")}'`;

const facts: SaintFacts = {
  qid: "Q1094869",
  entityUri: "http://www.wikidata.org/entity/Q1094869",
  label: "Franciszka Siedliska",
  description: "Polish beatified nun (1842–1902)",
  feasts: [],
  // Wikidata gives both "blessed" and "Catholic saint".
  statuses: ["Q2369287", "Q3464126"],
  religions: ["Q9592"],
  religionLabels: [],
  positions: [],
  occupations: [],
  awards: [],
  bishopSee: false,
  founded: true,
  birthYear: 1842,
  deathYear: 1902,
  enArticle: null,
  altArticles: [],
  website: null,
  ceIds: [],
  ceArticles: [],
};

describe(`migration ${NAME}`, () => {
  it("is certified re-runnable and bounds its locks before anything else", () => {
    expect(raw).toContain("@idempotent-recoverable");
    expect(sql.trim()).toMatch(/^SET LOCAL lock_timeout/);
    expect(sql).not.toMatch(/DELETE|isPublished|DROP/);
  });

  it("changes her row only while it still holds the old title, stage and text", () => {
    expect(sql).toContain(`content."slug" = 'saint-franciszka-siedliska'`);
    expect(sql).toContain(`content."title" = 'Saint Franciszka Siedliska'`);
    expect(sql).toContain(
      `content."payload"->>'biography' LIKE 'Maria Franciszka Siedliska, CSFN, known in religion as Maria of Jesus the Good Shepherd%'`,
    );
    expect(sql).toContain(`item."canonicalName" = 'Saint Franciszka Siedliska'`);
  });

  it("stores the stage, title and subtitle the worker itself derives for her", () => {
    expect(STAGE_CORRECTIONS.get("Q1094869")).toBe("beatified");
    expect(resolveCanonizationStatus(facts)).toEqual({
      status: "beatified",
      basis: "hand-checked",
    });
    expect(saintDisplayTitle(SIEDLISKA.canonicalName, "beatified")).toBe(SIEDLISKA.title);
    expect(
      generateContentSubtitle({
        contentType: "SAINT",
        title: SIEDLISKA.title,
        fields: {
          canonizationStatus: "beatified",
          saintType: "founder",
          feastDay: "11-21",
          patronages: [],
        },
      }),
    ).toBe(SIEDLISKA.subtitle);
    expect(sql).toContain(`SET "title" = ${sqlString(SIEDLISKA.title)}`);
    expect(sql).toContain(`'canonizationStatus', 'beatified'::text`);
    expect(sql).toContain(
      `WHEN content."subtitle" = 'Religious founder · Feast November 21' THEN ${sqlString(SIEDLISKA.subtitle)}`,
    );
    // Like the site's other Blesseds, no stage is printed over a title that already says it.
    expect(
      saintDetailEyebrow({ canonizationStatus: "beatified" }, SIEDLISKA.title, SIEDLISKA.slug),
    ).toBeUndefined();
  });

  it("stores the editors' biography and its sources, and owes Wikipedia no credit", () => {
    expect(sql).toContain(`'biography', ${sqlString(SIEDLISKA.biography)}::text`);
    expect(sql).toContain(`${sqlString(JSON.stringify(SIEDLISKA.citations))}::jsonb`);
    expect(sql).toContain(`'provenance', '{"biography": "original"}'::jsonb`);
    expect(sql).toContain(`!~ 'wikipedia\\.org/'`);
    expect(SIEDLISKA.biography).not.toMatch(/wikipedia|CSFN, known in religion/i);
    // The facts the page is about: Blessed, her congregation, her dates.
    expect(SIEDLISKA.biography).toContain("beatified her in Rome on 23 April 1989");
    expect(SIEDLISKA.biography).toContain("12 November 1842");
    expect(SIEDLISKA.biography).toContain("21 November 1902");
    expect(SIEDLISKA.biography).toContain(
      "founded the Congregation of the Sisters of the Holy Family of Nazareth",
    );
    const payload = {
      slug: SIEDLISKA.slug,
      canonicalName: SIEDLISKA.canonicalName,
      feastDay: "11-21",
      feastMonth: 11,
      feastDayOfMonth: 21,
      saintType: "founder",
      canonizationStatus: "beatified",
      biography: SIEDLISKA.biography,
      citations: ["http://www.wikidata.org/entity/Q1094869", ...SIEDLISKA.citations],
      provenance: { biography: "original" },
    };
    expect(validatePayload("SAINT", payload).ok).toBe(true);
    expect(wikipediaTextSource("SAINT", payload)).toBeNull();
    for (const url of SIEDLISKA.citations) expect(url).toMatch(/^https:\/\//);
  });
});
