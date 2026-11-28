/**
 * The units the 2026-11-28 corrections changed, cut exactly as the planner cuts the live
 * rows, so that the editors' translations are stored under the keys a page looks up.
 */

import { BLESSED_FRANCISZKA_SIEDLISKA } from "@/lib/admin-worker/structured/hand-written-saints";
import { ALL_CURATED_ENTRIES } from "@/lib/checklist/knowledge";
import { sacramentKnowledge } from "@/lib/checklist/knowledge/sacraments";

import { MT_TARGET_LOCALES } from "../languages";
import { planItem, unitHash, type PlannableItem, type Unit } from "../segments";
import { EDITOR_TRANSLATIONS_2026_11_28 } from "./2026-11-28";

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

/** Migration 0193's statement for these rows. */
export function editorTranslationSql(rows: readonly EditorTranslationRow[]): string {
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
       'editors@2026-11-28', 'done', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
${values}
) AS given("lang", "sourceHash", "kind", "sourceLang", "source", "protect", "text")
ON CONFLICT ("lang", "sourceHash") DO UPDATE SET
  "text" = EXCLUDED."text", "model" = EXCLUDED."model", "status" = 'done',
  "claimedAt" = NULL, "claimedBy" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE "ContentTranslation"."text" IS DISTINCT FROM EXCLUDED."text"
   OR "ContentTranslation"."status" IS DISTINCT FROM 'done';
`;
}
