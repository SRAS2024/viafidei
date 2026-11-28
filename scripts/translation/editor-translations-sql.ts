/**
 * Prints migration 0193's INSERT from src/lib/translation/editor (the editors'
 * translations of the sentences the 2026-11-28 corrections changed).
 *   npx tsx scripts/translation/editor-translations-sql.ts > statement.sql
 */
import { editorTranslationRows, editorTranslationSql } from "@/lib/translation/editor/units";

process.stdout.write(editorTranslationSql(editorTranslationRows()));
