/**
 * Offline-first response cache. Public content only: a response fetched with a member's
 * token is never written here (the API marks those private, no-store).
 *
 * - `kept` entries are what the person opened (item pages), downloaded or saved: none is ever
 *   dropped, however many there are, until it is let go (`release`: 1.5, the prayer library kept
 *   for offline reading in a language the app is no longer read in, src/offline/keep.ts).
 * - other entries (lists, search, the days) go once they are older than ROLLING_MS, except the
 *   newest ROLLING_MAX of them.
 */
export type CachedResponse = {
  key: string;
  etag: string | null;
  body: string;
  fetchedAt: number;
  kept: boolean;
};

export interface ResponseCache {
  get(key: string): Promise<CachedResponse | null>;
  /** The keys that begin with `prefix`. */
  keys(prefix: string): Promise<string[]>;
  put(entry: CachedResponse): Promise<void>;
  delete(key: string): Promise<void>;
  /** The entries under `keys` are kept no longer: they go as the others go, in their time. */
  release(keys: readonly string[]): Promise<void>;
  clear(): Promise<void>;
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
    const prev = this.rows.get(entry.key);
    // Once opened, an entry stays kept even if a list later fetches the same URL.
    this.rows.set(entry.key, { ...entry, kept: entry.kept || Boolean(prev?.kept) });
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
      if (row?.kept) this.rows.set(key, { ...row, kept: false });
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

/** SQLite on the phone (expo-sqlite): survives restarts, works with no network. */
export class SqliteCache implements ResponseCache {
  private dbPromise: Promise<SQLiteDatabase> | null = null;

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
             kept INTEGER NOT NULL DEFAULT 0
           );
           CREATE INDEX IF NOT EXISTS responses_kept_fetched ON responses (kept, fetched_at);`,
        );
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
    }>("SELECT key, etag, body, fetched_at, kept FROM responses WHERE key = ?", key);
    return row
      ? {
          key: row.key,
          etag: row.etag,
          body: row.body,
          fetchedAt: row.fetched_at,
          kept: row.kept === 1,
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
    await db.runAsync(
      `INSERT INTO responses (key, etag, body, fetched_at, kept) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, body = excluded.body,
         fetched_at = excluded.fetched_at, kept = MAX(responses.kept, excluded.kept)`,
      entry.key,
      entry.etag,
      entry.body,
      entry.fetchedAt,
      entry.kept ? 1 : 0,
    );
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
    for (let at = 0; at < keys.length; at += RELEASED_AT_ONCE) {
      const some = keys.slice(at, at + RELEASED_AT_ONCE);
      await db.runAsync(
        `UPDATE responses SET kept = 0 WHERE kept = 1 AND key IN (${some.map(() => "?").join(", ")})`,
        ...some,
      );
    }
  }

  async clear() {
    const db = await this.db();
    await db.runAsync("DELETE FROM responses");
  }
}
