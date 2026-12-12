/**
 * expo-sqlite's database, as far as the cache of answers uses it, on Node's own SQLite: the same
 * SQL runs here as on the phone. For a test file that has
 * `jest.mock("expo-sqlite", () => jest.requireActual("./support/sqlite").expoSqlite)`.
 * Each opening is a new phone.
 */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export const expoSqlite = {
  openDatabaseAsync: async () => {
    const db = new DatabaseSync(":memory:");
    return {
      execAsync: async (sql: string) => db.exec(sql),
      runAsync: async (sql: string, ...values: SQLInputValue[]) => db.prepare(sql).run(...values),
      getFirstAsync: async (sql: string, ...values: SQLInputValue[]) =>
        db.prepare(sql).get(...values) ?? null,
      getAllAsync: async (sql: string, ...values: SQLInputValue[]) =>
        db.prepare(sql).all(...values),
    };
  },
};
