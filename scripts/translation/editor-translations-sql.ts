/**
 * Prints the INSERT of a migration that stores the editors' translations.
 *   npx tsx scripts/translation/editor-translations-sql.ts > statement.sql              (0193)
 *   npx tsx scripts/translation/editor-translations-sql.ts litany > statement.sql       (0195)
 */
import {
  editorTranslationRows,
  editorTranslationSql,
  litanyEditorTranslationRows,
} from "@/lib/translation/editor/units";

process.stdout.write(
  process.argv[2] === "litany"
    ? editorTranslationSql(litanyEditorTranslationRows(), "editors@2026-12-06")
    : editorTranslationSql(editorTranslationRows()),
);
