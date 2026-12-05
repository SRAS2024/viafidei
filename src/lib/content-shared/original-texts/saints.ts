/**
 * Saint biographies written by the editors from the Church's own pages (Holy See homilies
 * and biographies, the Dicastery for the Causes of Saints, the saint's institute or
 * diocese), in place of texts quoted from Wikipedia. Each record names the pages its facts
 * were read from. The migrations that store them (0124 onward) are kept equal to this file
 * by tests/db/original-saint-biographies-migration.test.ts. The worker never rewrites a
 * published biography; `provenance.biography` "original" means no Wikipedia credit is owed.
 */
export interface OriginalSaintBiography {
  slug: string;
  biography: string;
  /** The pages every fact of the biography was read from. */
  citations: readonly string[];
  /** The opening words of the Wikipedia text it replaces (the migration's guard). */
  replacesPrefix: string;
  /** The migration that stores it. */
  migration: string;
}

import records from "./saints.json";

export const ORIGINAL_SAINT_BIOGRAPHIES: readonly OriginalSaintBiography[] = records;
