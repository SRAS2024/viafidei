/**
 * Prints the INSERT of a migration that stores the editors' translations.
 *   npx tsx scripts/translation/editor-translations-sql.ts > statement.sql              (0193)
 *   npx tsx scripts/translation/editor-translations-sql.ts litany > statement.sql       (0195)
 *   npx tsx scripts/translation/editor-translations-sql.ts core-prayers > statement.sql (0198)
 */
import {
  CORE_PRAYERS_MODEL,
  corePrayerRows,
  editorTranslationRows,
  editorTranslationSql,
  litanyEditorTranslationRows,
} from "@/lib/translation/editor/units";

const STATEMENTS: Record<string, () => string> = {
  litany: () => editorTranslationSql(litanyEditorTranslationRows(), "editors@2026-12-06"),
  "core-prayers": () =>
    editorTranslationSql(corePrayerRows(), CORE_PRAYERS_MODEL, { claimSameText: true }),
};

const statement = STATEMENTS[process.argv[2] ?? ""];
process.stdout.write(statement ? statement() : editorTranslationSql(editorTranslationRows()));
