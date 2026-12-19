/**
 * Offline-first response cache. Public content only: a response fetched with a member's
 * token is never written here (the API marks those private, no-store).
 *
 * - `kept` entries are what the person opened (item pages), downloaded or saved, and what the
 *   offline keeper keeps for them (src/offline/keep.ts): none is ever dropped, however many there
 *   are. Only one that the keeper kept by itself (`keeper`) is ever let go (`release`: the prayer
 *   library of a language the app has not been read in for a month); one the person opened,
 *   downloaded or saved never is, also when the keeper asked for it too (polish lane data).
 * - other entries (lists, search, the days) go once they are older than ROLLING_MS, except the
 *   newest ROLLING_MAX of them.
 */
export type CachedResponse = {
  key: string;
  etag: string | null;
  body: string;
  fetchedAt: number;
  kept: boolean;
  /** Kept by the offline keeper alone, asked for ahead of time: absent for any other copy. */
  keeper?: boolean;
};

export interface ResponseCache {
  get(key: string): Promise<CachedResponse | null>;
  /** The keys that begin with `prefix`. */
  keys(prefix: string): Promise<string[]>;
  /** Over a copy that is there, as `together` says: what was kept stays kept. */
  put(entry: CachedResponse): Promise<void>;
  delete(key: string): Promise<void>;
  /**
   * Those of the entries under `keys` that the keeper kept by itself (`keeper`) are kept no
   * longer: they go as the others go, in their time. Any other stays as it is.
   */
  release(keys: readonly string[]): Promise<void>;
  clear(): Promise<void>;
}

/** Kept by the person: opened, downloaded or saved (and kept, not by the keeper alone). */
const theirs = (row: CachedResponse | null | undefined): boolean =>
  Boolean(row?.kept && !row.keeper);

/**
 * Pure and tested: `entry` put over `before` (the copy under the same key, if any). Kept while
 * either is; the keeper's alone only while neither was the person's.
 */
export function together(
  before: CachedResponse | null | undefined,
  entry: CachedResponse,
): CachedResponse {
  const { keeper: _keeper, ...copy } = entry;
  const kept = entry.kept || Boolean(before?.kept);
  const keeper = kept && !theirs(before) && !theirs(entry);
  return { ...copy, kept, ...(keeper ? { keeper } : null) };
}

export const ROLLING_MAX = 300;
/** Longer than the week of readings kept for offline days (src/reminders/readings.ts) is needed. */
export const ROLLING_MS = 8 * 86_400_000;

/** In memory (tests, web, and a fallback when the database cannot open). */
export class MemoryCache implements ResponseCache {
  private rows = new Map<string, CachedResponse>();

  async get(key: string) {
    return this.rows.get(key) ?? null;
  }

  async keys(prefix: string) {
    return [...this.rows.keys()].filter((key) => key.startsWith(prefix));
  }

  async put(entry: CachedResponse) {
    // Once opened, an entry stays kept even if a list later fetches the same URL.
    this.rows.set(entry.key, together(this.rows.get(entry.key), entry));
    [...this.rows.values()]
      .filter((r) => !r.kept)
      .sort((a, b) => b.fetchedAt - a.fetchedAt)
      .slice(ROLLING_MAX)
      .filter((r) => r.fetchedAt < entry.fetchedAt - ROLLING_MS)
      .forEach((r) => this.rows.delete(r.key));
  }

  async delete(key: string) {
    this.rows.delete(key);
  }

  async release(keys: readonly string[]) {
    for (const key of keys) {
      const row = this.rows.get(key);
      if (!row?.kept || !row.keeper) continue;
      const { keeper: _keeper, ...copy } = row;
      this.rows.set(key, { ...copy, kept: false });
    }
  }

  async clear() {
    this.rows.clear();
  }

  size() {
    return this.rows.size;
  }
}

type SQLiteDatabase = import("expo-sqlite").SQLiteDatabase;

/**
 * Up to 1.3.1 a guide was asked for and kept once for each day of the week, and one opened on a
 * Monday was not there on the Tuesday. The newest of those copies is the guide's one copy now.
 */
const A_DAYS_COPY = "key GLOB '/items/guide/*&weekday=[0-6]'";
const ONE_COPY_OF_A_GUIDE = `
  DELETE FROM responses WHERE ${A_DAYS_COPY} AND EXISTS (
    SELECT 1 FROM responses AS other
     WHERE other.key BETWEEN substr(responses.key, 1, length(responses.key) - 1) || '0'
                         AND substr(responses.key, 1, length(responses.key) - 1) || '6'
       AND (other.fetched_at, other.key) > (responses.fetched_at, responses.key));
  UPDATE OR REPLACE responses
     SET key = substr(key, 1, length(key) - length('&weekday=0')), kept = 1
   WHERE ${A_DAYS_COPY};`;

/** Keys let go in one statement (well under SQLite's limit of the values one may name). */
const RELEASED_AT_ONCE = 200;

/**
 * Polish lane data: the column that tells the keeper's own copies apart (`keeper`). The phone of
 * a member who had 1.4 has the table without it: it is added, and every copy that is there
 * already is taken for one the member kept (0), which is never let go. Whether the table has it;
 * where it cannot be added, nothing is told apart and nothing is let go, and the rest is as it was.
 */
async function withKeeperColumn(db: SQLiteDatabase): Promise<boolean> {
  try {
    const has = await db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM pragma_table_info('responses') WHERE name = 'keeper'",
    );
    if (!has?.n) {
      await db.execAsync("ALTER TABLE responses ADD COLUMN keeper INTEGER NOT NULL DEFAULT 0");
    }
    return true;
  } catch {
    return false;
  }
}

/** SQLite on the phone (expo-sqlite): survives restarts, works with no network. */
export class SqliteCache implements ResponseCache {
  private dbPromise: Promise<SQLiteDatabase> | null = null;
  /** Whether the table tells the keeper's own copies apart (withKeeperColumn). */
  private keeperColumn = false;

  constructor(private readonly name = "viafidei-cache.db") {}

  private db(): Promise<SQLiteDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const SQLite = require("expo-sqlite") as typeof import("expo-sqlite");
        const db = await SQLite.openDatabaseAsync(this.name);
        await db.execAsync(
          `PRAGMA journal_mode = WAL;
           CREATE TABLE IF NOT EXISTS responses (
             key TEXT PRIMARY KEY NOT NULL,
             etag TEXT,
             body TEXT NOT NULL,
             fetched_at INTEGER NOT NULL,
             kept INTEGER NOT NULL DEFAULT 0,
             keeper INTEGER NOT NULL DEFAULT 0
           );
           CREATE INDEX IF NOT EXISTS responses_kept_fetched ON responses (kept, fetched_at);`,
        );
        this.keeperColumn = await withKeeperColumn(db);
        await db.execAsync(ONE_COPY_OF_A_GUIDE).catch(() => undefined);
        return db;
      })();
    }
    return this.dbPromise;
  }

  async get(key: string) {
    const db = await this.db();
    const row = await db.getFirstAsync<{
      key: string;
      etag: string | null;
      body: string;
      fetched_at: number;
      kept: number;
      keeper?: number;
    }>(
      `SELECT key, etag, body, fetched_at, kept${this.keeperColumn ? ", keeper" : ""}
         FROM responses WHERE key = ?`,
      key,
    );
    return row
      ? {
          key: row.key,
          etag: row.etag,
          body: row.body,
          fetchedAt: row.fetched_at,
          kept: row.kept === 1,
          ...(row.kept === 1 && row.keeper === 1 ? { keeper: true } : null),
        }
      : null;
  }

  async keys(prefix: string) {
    const db = await this.db();
    const rows = await db.getAllAsync<{ key: string }>(
      "SELECT key FROM responses WHERE key >= ? AND key < ?",
      prefix,
      `${prefix}\u{10FFFF}`,
    );
    return rows.map((row) => row.key);
  }

  async put(entry: CachedResponse) {
    const db = await this.db();
    const copy = [entry.key, entry.etag, entry.body, entry.fetchedAt, entry.kept ? 1 : 0];
    // As `together` says: what the right-hand sides read is the row as it was.
    await (this.keeperColumn
      ? db.runAsync(
          `INSERT INTO responses (key, etag, body, fetched_at, kept, keeper)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, body = excluded.body,
             fetched_at = excluded.fetched_at, kept = MAX(responses.kept, excluded.kept),
             keeper = CASE
               WHEN (responses.kept = 1 AND responses.keeper = 0)
                 OR (excluded.kept = 1 AND excluded.keeper = 0) THEN 0
               ELSE MAX(responses.kept, excluded.kept) END`,
          ...copy,
          entry.kept && entry.keeper ? 1 : 0,
        )
      : db.runAsync(
          `INSERT INTO responses (key, etag, body, fetched_at, kept) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, body = excluded.body,
             fetched_at = excluded.fetched_at, kept = MAX(responses.kept, excluded.kept)`,
          ...copy,
        ));
    await db.runAsync(
      `DELETE FROM responses WHERE kept = 0 AND fetched_at < ? AND key NOT IN
         (SELECT key FROM responses WHERE kept = 0 ORDER BY fetched_at DESC LIMIT ?)`,
      entry.fetchedAt - ROLLING_MS,
      ROLLING_MAX,
    );
  }

  async delete(key: string) {
    const db = await this.db();
    await db.runAsync("DELETE FROM responses WHERE key = ?", key);
  }

  async release(keys: readonly string[]) {
    const db = await this.db();
    // Without the column, nothing is known to be the keeper's alone: nothing is let go.
    if (!this.keeperColumn) return;
    for (let at = 0; at < keys.length; at += RELEASED_AT_ONCE) {
      const some = keys.slice(at, at + RELEASED_AT_ONCE);
      await db.runAsync(
        `UPDATE responses SET kept = 0, keeper = 0
          WHERE kept = 1 AND keeper = 1 AND key IN (${some.map(() => "?").join(", ")})`,
        ...some,
      );
    }
  }

  async clear() {
    const db = await this.db();
    await db.runAsync("DELETE FROM responses");
  }
}
