/**
 * Offline-first response cache. Public content only: a response fetched with a member's
 * token is never written here (the API marks those private, no-store).
 *
 * - `kept` entries are what the person opened (item pages): kept until the cap, newest first.
 * - other entries (lists, search, today) are a small rolling window.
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
  put(entry: CachedResponse): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

export const CACHE_LIMITS = { kept: 2000, rolling: 300 } as const;

/** In memory (tests, web, and a fallback when the database cannot open). */
export class MemoryCache implements ResponseCache {
  private rows = new Map<string, CachedResponse>();

  async get(key: string) {
    return this.rows.get(key) ?? null;
  }

  async put(entry: CachedResponse) {
    const prev = this.rows.get(entry.key);
    // Once opened, an entry stays kept even if a list later fetches the same URL.
    this.rows.set(entry.key, { ...entry, kept: entry.kept || Boolean(prev?.kept) });
    this.evict();
  }

  async delete(key: string) {
    this.rows.delete(key);
  }

  async clear() {
    this.rows.clear();
  }

  size() {
    return this.rows.size;
  }

  private evict() {
    for (const kept of [true, false]) {
      const limit = kept ? CACHE_LIMITS.kept : CACHE_LIMITS.rolling;
      const group = [...this.rows.values()].filter((r) => r.kept === kept);
      if (group.length <= limit) continue;
      group
        .sort((a, b) => a.fetchedAt - b.fetchedAt)
        .slice(0, group.length - limit)
        .forEach((r) => this.rows.delete(r.key));
    }
  }
}

type SQLiteDatabase = import("expo-sqlite").SQLiteDatabase;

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
    for (const [kept, limit] of [
      [1, CACHE_LIMITS.kept],
      [0, CACHE_LIMITS.rolling],
    ] as const) {
      await db.runAsync(
        `DELETE FROM responses WHERE kept = ? AND key NOT IN
           (SELECT key FROM responses WHERE kept = ? ORDER BY fetched_at DESC LIMIT ?)`,
        kept,
        kept,
        limit,
      );
    }
  }

  async delete(key: string) {
    const db = await this.db();
    await db.runAsync("DELETE FROM responses WHERE key = ?", key);
  }

  async clear() {
    const db = await this.db();
    await db.runAsync("DELETE FROM responses");
  }
}
