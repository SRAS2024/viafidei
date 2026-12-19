/**
 * Polish lane data (language-release-keeps-opened): the phone's database of answers on a phone
 * that had 1.4, with what it kept there. The column that tells the keeper's own copies apart
 * (src/api/cache.ts, `keeper`) is added once; every copy that was there stays, and is taken for one
 * the member kept, which is never let go. Where the column cannot be added, nothing is let go and
 * the rest works as it did.
 */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import { SqliteCache } from "@/api/cache";

/** The phone's database, with what 1.4 left in it; `mockNoMoreColumns`: it takes no new column. */
let mockDatabase: DatabaseSync;
let mockNoMoreColumns = false;
jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: async () => ({
    execAsync: async (sql: string) => {
      if (mockNoMoreColumns && /ALTER TABLE/i.test(sql)) throw new Error("disk I/O error");
      mockDatabase.exec(sql);
    },
    runAsync: async (sql: string, ...values: SQLInputValue[]) =>
      mockDatabase.prepare(sql).run(...values),
    getFirstAsync: async (sql: string, ...values: SQLInputValue[]) =>
      mockDatabase.prepare(sql).get(...values) ?? null,
    getAllAsync: async (sql: string, ...values: SQLInputValue[]) =>
      mockDatabase.prepare(sql).all(...values),
  }),
}));

const AT = Date.UTC(2026, 11, 1);
const OPENED = "/items/prayer/memorare?lang=es";
const DOWNLOADED = "/items/guide/how-to-pray-the-rosary?lang=es";
const LIST = "/sections/prayers/items?lang=es&page=1";
const columns = () =>
  mockDatabase
    .prepare("SELECT name FROM pragma_table_info('responses')")
    .all()
    .map((row) => row.name);

beforeEach(() => {
  mockNoMoreColumns = false;
  mockDatabase = new DatabaseSync(":memory:");
  // As 1.4 made it, and what it kept.
  mockDatabase.exec(
    `CREATE TABLE responses (key TEXT PRIMARY KEY NOT NULL, etag TEXT, body TEXT NOT NULL,
       fetched_at INTEGER NOT NULL, kept INTEGER NOT NULL DEFAULT 0);
     CREATE INDEX responses_kept_fetched ON responses (kept, fetched_at);`,
  );
  const put = mockDatabase.prepare("INSERT INTO responses VALUES (?, ?, ?, ?, ?)");
  put.run(OPENED, '"m1"', JSON.stringify({ title: "Memorare" }), AT, 1);
  put.run(DOWNLOADED, null, JSON.stringify({ title: "El Rosario" }), AT, 1);
  put.run(LIST, null, JSON.stringify({ items: [] }), AT, 0);
});

it("every copy 1.4 kept stays, as the member's: none is let go, now or at the next launch", async () => {
  const phone = new SqliteCache();
  expect(await phone.get(OPENED)).toEqual({
    key: OPENED,
    etag: '"m1"',
    body: JSON.stringify({ title: "Memorare" }),
    fetchedAt: AT,
    kept: true,
  });
  expect(columns()).toEqual(["key", "etag", "body", "fetched_at", "kept", "keeper"]);
  await phone.release([OPENED, DOWNLOADED, LIST]);
  expect(await phone.get(OPENED)).toMatchObject({ kept: true });
  expect(await phone.get(DOWNLOADED)).toMatchObject({ kept: true });
  expect(await phone.get(LIST)).toMatchObject({ kept: false, body: JSON.stringify({ items: [] }) });
  // The next launch: the column is there, nothing is added twice, nothing has changed.
  const next = new SqliteCache();
  await next.release([OPENED, DOWNLOADED]);
  expect(await next.get(OPENED)).toMatchObject({ kept: true });
  expect(await next.get(DOWNLOADED)).toMatchObject({ kept: true });
  expect(columns()).toEqual(["key", "etag", "body", "fetched_at", "kept", "keeper"]);
});

it("what the keeper keeps after the update is told apart, and only that is let go", async () => {
  const phone = new SqliteCache();
  const keepers = "/items/prayer/angelus?lang=es";
  await phone.put({
    key: keepers,
    etag: null,
    body: "{}",
    fetchedAt: AT,
    kept: true,
    keeper: true,
  });
  // Asked for by the keeper too, what 1.4 kept stays the member's.
  await phone.put({ key: OPENED, etag: null, body: "{}", fetchedAt: AT, kept: true, keeper: true });
  expect(await phone.get(keepers)).toMatchObject({ kept: true, keeper: true });
  expect((await phone.get(OPENED))?.keeper).toBeUndefined();
  await new SqliteCache().release([keepers, OPENED]);
  expect(await phone.get(keepers)).toMatchObject({ kept: false });
  expect(await phone.get(OPENED)).toMatchObject({ kept: true });
});

it("a database that takes no new column: nothing is let go, and copies are kept as before", async () => {
  mockNoMoreColumns = true;
  const phone = new SqliteCache();
  const keepers = "/items/prayer/angelus?lang=es";
  await phone.put({
    key: keepers,
    etag: null,
    body: "{}",
    fetchedAt: AT,
    kept: true,
    keeper: true,
  });
  expect(await phone.get(keepers)).toEqual({
    key: keepers,
    etag: null,
    body: "{}",
    fetchedAt: AT,
    kept: true,
  });
  await phone.release([keepers, OPENED]);
  expect(await phone.get(keepers)).toMatchObject({ kept: true });
  expect(await phone.get(OPENED)).toMatchObject({ kept: true });
  expect(columns()).not.toContain("keeper");
});
