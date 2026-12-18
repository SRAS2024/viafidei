/**
 * The units the 2026-11-28 corrections changed, cut exactly as the planner cuts the live
 * rows, so that the editors' translations are stored under the keys a page looks up.
 */

import { BLESSED_FRANCISZKA_SIEDLISKA } from "@/lib/admin-worker/structured/hand-written-saints";
import { ALL_CURATED_ENTRIES } from "@/lib/checklist/knowledge";
import { sacramentKnowledge } from "@/lib/checklist/knowledge/sacraments";

import { MT_TARGET_LOCALES, type MtLocale } from "../languages";
import { planItem, unitHash, type PlannableItem, type Unit } from "../segments";
import { EDITOR_TRANSLATIONS_2026_11_28 } from "./2026-11-28";
import { EDITOR_TRANSLATIONS_2026_12_06 } from "./2026-12-06";
import {
  CHINESE_PAGES,
  GUIDE_NAMES,
  KINDS,
  LITANY_NAMES,
  NOVENA_NAMES,
  PRAYER_NAMES,
  PRAYER_TEXTS,
  SACRAMENT_NAMES,
  SPANISH_DOCTORS,
} from "./2026-12-12";

/** The closing words of the Confession guide's step 5, the only sentence of it that changed. */
export const CONFESSION_CLOSING =
  "When you are finished, let the priest know; you may close with: 'For these sins and all the sins of my life, I am truly sorry.'";

/** Each changed item, holding only the fields that changed. */
export function changedItems(): PlannableItem[] {
  const confession = ALL_CURATED_ENTRIES.find(
    (e) => e.contentType === "GUIDE" && e.slug === "how-to-go-to-confession",
  );
  const step5 = (confession?.payload.steps as Array<{ body: string }> | undefined)?.[4];
  return [
    ...sacramentKnowledge.map((e) => ({
      contentType: e.contentType,
      slug: e.slug,
      title: String(e.payload.title),
      payload: { preparation: e.payload.preparation },
    })),
    {
      contentType: "GUIDE",
      slug: "how-to-go-to-confession",
      title: String(confession?.payload.title ?? ""),
      payload: { body: step5?.body ?? "" },
    },
    {
      contentType: "SAINT",
      slug: BLESSED_FRANCISZKA_SIEDLISKA.slug,
      title: BLESSED_FRANCISZKA_SIEDLISKA.title,
      subtitle: BLESSED_FRANCISZKA_SIEDLISKA.subtitle,
      payload: { biography: BLESSED_FRANCISZKA_SIEDLISKA.biography },
    },
  ];
}

/** The new units: every text unit of the changed fields, but in the Confession step only its closing words. */
export function changedUnits(): Unit[] {
  const seen = new Map<string, Unit>();
  for (const item of changedItems()) {
    for (const unit of planItem(item).units) {
      if (unit.kind !== "text") continue;
      if (item.contentType === "GUIDE" && unit.source !== CONFESSION_CLOSING) continue;
      seen.set(`${unit.source}\u0001${unit.protect.join("\u0001")}`, unit);
    }
  }
  return [...seen.values()];
}

export interface EditorTranslationRow {
  lang: string;
  hash: string;
  unit: Unit;
  text: string;
}

/** One finished row per new unit and language. */
export function editorTranslationRows(): EditorTranslationRow[] {
  const rows: EditorTranslationRow[] = [];
  for (const unit of changedUnits()) {
    const given = EDITOR_TRANSLATIONS_2026_11_28[unit.source];
    if (!given) throw new Error(`no editor translation for: ${unit.source}`);
    for (const lang of MT_TARGET_LOCALES) {
      const text = given[lang];
      if (!text?.trim()) throw new Error(`no ${lang} translation for: ${unit.source}`);
      rows.push({ lang, hash: unitHash(lang, unit), unit, text });
    }
  }
  return rows;
}

/**
 * The Litany of Humility's sixteen sentences whose response changed on 2026-12-06
 * ("deliver me, Jesus."), cut as the planner cuts the live row.
 */
export function litanyChangedUnits(): Unit[] {
  const entry = ALL_CURATED_ENTRIES.find(
    (e) => e.contentType === "PRAYER" && e.slug === "litany-of-humility",
  );
  if (!entry) throw new Error("the Litany of Humility is missing from the curated knowledge");
  const plan = planItem({
    contentType: "PRAYER",
    slug: "litany-of-humility",
    title: String(entry.payload.title),
    payload: { body: entry.payload.body },
  });
  return plan.units.filter((u) => u.kind === "text" && /, deliver me, Jesus\.$/.test(u.source));
}

/** One finished Spanish row per changed Litany sentence (migration 0195). */
export function litanyEditorTranslationRows(): EditorTranslationRow[] {
  return litanyChangedUnits().map((unit) => {
    const text = EDITOR_TRANSLATIONS_2026_12_06[unit.source]?.es;
    if (!text?.trim()) throw new Error(`no es translation for: ${unit.source}`);
    return { lang: "es", hash: unitHash("es", unit), unit, text };
  });
}

/** The model label of migration 0198's rows. */
export const CORE_PRAYERS_MODEL = "editors@2026-12-12";

/** The names of 2026-12-12 by the content type whose titles they are. */
const NAMES: ReadonlyArray<readonly [string, typeof PRAYER_NAMES]> = [
  ["PRAYER", PRAYER_NAMES],
  ["PRAYER", LITANY_NAMES],
  ["SACRAMENT", SACRAMENT_NAMES],
  ["GUIDE", GUIDE_NAMES],
  ["NOVENA", NOVENA_NAMES],
];

/** The units of a curated prayer or guide, cut as the planner cuts the live row. */
function curatedUnits(slug: string): Unit[] {
  const entry = ALL_CURATED_ENTRIES.find(
    (e) => (e.contentType === "PRAYER" || e.contentType === "GUIDE") && e.slug === slug,
  );
  if (!entry) throw new Error(`${slug} is missing from the curated knowledge`);
  return planItem({
    contentType: entry.contentType,
    slug,
    title: String(entry.payload.title),
    payload: entry.payload,
  }).units;
}

/**
 * The rows of migration 0198: the names, kinds and prayers of ./2026-12-12.ts. One unit has one
 * translation in a language whichever page asks for it, so two texts for one unit are an error.
 */
export function corePrayerRows(): EditorTranslationRow[] {
  const rows = new Map<string, EditorTranslationRow>();
  const add = (lang: MtLocale, unit: Unit, given: string) => {
    const text = given.trim();
    if (!text) throw new Error(`no ${lang} translation for: ${unit.source}`);
    const hash = unitHash(lang, unit);
    const before = rows.get(`${lang}:${hash}`);
    if (before && before.text !== text) {
      throw new Error(`two ${lang} translations for: ${unit.source}`);
    }
    rows.set(`${lang}:${hash}`, { lang, hash, unit, text });
  };
  const find = (units: readonly Unit[], source: string): Unit => {
    const unit = units.find((u) => u.source === source);
    if (!unit) throw new Error(`no page is cut into: ${source}`);
    return unit;
  };

  for (const [contentType, names] of NAMES) {
    for (const [title, given] of Object.entries(names)) {
      const unit = find(planItem({ contentType, title }, "card").units, title);
      for (const lang of MT_TARGET_LOCALES) add(lang, unit, given[lang]);
    }
  }
  const kindUnit = (subtitle: string) =>
    find(planItem({ contentType: "PRAYER", title: "", subtitle }, "card").units, subtitle);
  for (const [kind, given] of Object.entries(KINDS)) {
    for (const lang of MT_TARGET_LOCALES) add(lang, kindUnit(kind), given[lang]);
  }
  for (const [kind, text] of Object.entries(SPANISH_DOCTORS)) add("es", kindUnit(kind), text);

  for (const [slug, prayer] of Object.entries(PRAYER_TEXTS)) {
    const units = curatedUnits(slug);
    const sources = prayer.en.split(" / ");
    for (const lang of MT_TARGET_LOCALES) {
      const lines = prayer[lang]?.split(" / ");
      if (!lines) continue;
      if (lines.length !== sources.length) {
        throw new Error(`${slug} in ${lang}: ${lines.length} lines for ${sources.length}`);
      }
      sources.forEach((source, i) => add(lang, find(units, source), lines[i]!));
    }
  }
  for (const [slug, lines] of Object.entries(CHINESE_PAGES)) {
    const units = curatedUnits(slug);
    for (const [source, text] of Object.entries(lines)) add("zh", find(units, source), text);
  }
  return [...rows.values()];
}

/**
 * Migration 0193's statement for these rows (0195's and 0198's, with their own model label).
 * `claimSameText` (0198) also takes over a row the machine had already written word for word
 * the same, so that a page all in the editors' words is never called a machine translation.
 */
export function editorTranslationSql(
  rows: readonly EditorTranslationRow[],
  model = "editors@2026-11-28",
  { claimSameText = false }: { claimSameText?: boolean } = {},
): string {
  const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const arr = (vs: readonly string[]) =>
    vs.length === 0 ? "ARRAY[]::text[]" : `ARRAY[${vs.map(q).join(", ")}]::text[]`;
  const values = rows
    .map(
      (r) =>
        `  (${q(r.lang)}, ${q(r.hash)}, ${q(r.unit.kind)}, ${q(r.unit.sourceLang)}, ${q(r.unit.source)}, ${arr(r.unit.protect)}, ${q(r.text)})`,
    )
    .join(",\n");
  return `INSERT INTO "ContentTranslation"
  ("id", "lang", "sourceHash", "kind", "sourceLang", "source", "protect", "text", "model",
   "status", "attempts", "createdAt", "updatedAt")
SELECT 'editor-' || md5(given."lang" || ':' || given."sourceHash"), given."lang", given."sourceHash",
       given."kind", given."sourceLang", given."source", given."protect", given."text",
       ${q(model)}, 'done', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
${values}
) AS given("lang", "sourceHash", "kind", "sourceLang", "source", "protect", "text")
ON CONFLICT ("lang", "sourceHash") DO UPDATE SET
  "text" = EXCLUDED."text", "model" = EXCLUDED."model", "status" = 'done',
  "claimedAt" = NULL, "claimedBy" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE "ContentTranslation"."text" IS DISTINCT FROM EXCLUDED."text"
   OR "ContentTranslation"."status" IS DISTINCT FROM 'done'${
     claimSameText
       ? `
   OR "ContentTranslation"."model" IS DISTINCT FROM EXCLUDED."model"`
       : ""
   };
`;
}
