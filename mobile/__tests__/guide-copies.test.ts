/**
 * The phone's copy of a guide is one for every day of the week: it is there offline on whatever
 * day it was opened, the seven that 1.3.1 kept become one, and a download put back at launch never
 * takes the place of a page that was had later.
 */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import { MemoryCache, SqliteCache } from "@/api/cache";
import { ApiClient } from "@/api/client";
import { downloadItem, restoreDownloads, useDownloads } from "@/offline/downloads";

/** The phone's database, with what an older version of the app left in it. */
let mockDatabase: DatabaseSync;
jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: async () => ({
    execAsync: async (sql: string) => mockDatabase.exec(sql),
    runAsync: async (sql: string, ...values: SQLInputValue[]) =>
      mockDatabase.prepare(sql).run(...values),
    getFirstAsync: async (sql: string, ...values: SQLInputValue[]) =>
      mockDatabase.prepare(sql).get(...values) ?? null,
  }),
}));

/** The phone's files, by their address. */
const mockFiles = new Map<string, string>();
jest.mock("expo-file-system", () => {
  class Entry {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {}
    write(text: string) {
      mockFiles.set(this.uri, text);
    }
    text = async () => mockFiles.get(this.uri);
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  return { File: Entry, Directory: Entry, Paths: { document: { uri: "file:///doc" } } };
});

const ROSARY = "/items/guide/how-to-pray-the-rosary";
const TARGET = { kind: "guide", slug: "how-to-pray-the-rosary", set: "joyful" } as const;
const page = (title: string) => ({ type: "guide", slug: TARGET.slug, title });
let mockLanguage = "en";
let mockSite: Record<string, unknown> = {};
const mockCopies = new MemoryCache();
const mockClient = new ApiClient({
  baseUrl: () => "https://etviafidei.com/api/v1",
  locale: () => mockLanguage,
  cache: mockCopies,
  sleep: async () => undefined,
  maxAttempts: 1,
  fetch: async (url) => {
    const body = mockSite[new URL(url).pathname.replace("/api/v1", "")];
    if (!body) throw new TypeError("Network request failed");
    return new Response(JSON.stringify(body), { status: 200 });
  },
});
jest.mock("@/api", () => ({ getApiClient: () => mockClient }));
const titleHere = async () => (await mockClient.cached<{ title: string }>(ROSARY))?.title;

describe("what 1.3.1 kept of a guide", () => {
  const key = (path: string, query: string) => `${path}?${query}`;
  const put = (k: string, title: string, at: number, kept = 1) =>
    mockDatabase
      .prepare("INSERT INTO responses VALUES (?, ?, ?, ?, ?)")
      .run(k, `"${title}"`, JSON.stringify({ title }), at, kept);
  const keys = () =>
    mockDatabase
      .prepare("SELECT key FROM responses ORDER BY key")
      .all()
      .map((row) => row.key);

  beforeEach(() => {
    mockDatabase = new DatabaseSync(":memory:");
    mockDatabase.exec(
      `CREATE TABLE responses (key TEXT PRIMARY KEY NOT NULL, etag TEXT, body TEXT NOT NULL,
         fetched_at INTEGER NOT NULL, kept INTEGER NOT NULL DEFAULT 0)`,
    );
  });

  it("is one copy now, the newest, in each language; nothing else is touched", async () => {
    put(key(ROSARY, "lang=en&weekday=0"), "Sunday's", 10);
    put(key(ROSARY, "lang=en&weekday=3"), "Wednesday's", 30);
    put(key(ROSARY, "lang=en&weekday=5"), "Friday's", 20);
    put(key(ROSARY, "lang=es&weekday=2"), "El Rosario", 5);
    // Asked for by its name alone, for a list, and not kept.
    put(key(ROSARY, "lang=en"), "The list's", 1, 0);
    put(key("/items/guide/confession", "lang=en&weekday=6"), "Confession", 7);
    put(key("/items/prayer/hail-mary", "lang=en"), "Hail Mary", 7);
    put(key("/today", "church=roman&date=2026-12-12&lang=en&tz=Europe%2FRome"), "Today", 7, 0);

    const phone = new SqliteCache();
    expect(await phone.get(key(ROSARY, "lang=en"))).toEqual({
      key: key(ROSARY, "lang=en"),
      etag: `"Wednesday's"`,
      body: JSON.stringify({ title: "Wednesday's" }),
      fetchedAt: 30,
      kept: true,
    });
    const now = [
      key("/items/guide/confession", "lang=en"),
      key(ROSARY, "lang=en"),
      key(ROSARY, "lang=es"),
      key("/items/prayer/hail-mary", "lang=en"),
      key("/today", "church=roman&date=2026-12-12&lang=en&tz=Europe%2FRome"),
    ];
    expect(keys()).toEqual(now);
    // The next launch finds nothing left to do.
    await new SqliteCache().get("x");
    expect(keys()).toEqual(now);
  });

  it("copies of the same moment are one copy too", async () => {
    for (let day = 0; day < 7; day++) put(key(ROSARY, `lang=en&weekday=${day}`), "Saved", 10);
    expect(await new SqliteCache().get(key(ROSARY, "lang=en"))).toMatchObject({ kept: true });
    expect(keys()).toEqual([key(ROSARY, "lang=en")]);
  });
});

describe("a guide downloaded", () => {
  beforeEach(async () => {
    mockFiles.clear();
    mockLanguage = "en";
    await mockCopies.clear();
    useDownloads.setState({ items: [], busy: [] });
    mockSite = {
      [`${ROSARY}/offline`]: {
        item: page("The Rosary"),
        audio: [{ target: TARGET, playlist: { title: "Joyful", items: [] } }],
        clips: [],
      },
    };
    await downloadItem({ type: "guide", slug: TARGET.slug, title: "The Rosary" });
    mockSite = {};
  });
  const playlist = () =>
    mockClient.cached<{ title: string }>("/pray-along", {
      query: { kind: "guide", slug: TARGET.slug, set: "joyful", voice: "female" },
    });

  it("is kept once, for every day", async () => {
    expect(await titleHere()).toBe("The Rosary");
    // The page, its playlist, and the download itself as it was answered.
    expect(mockCopies.size()).toBe(3);
  });

  it("is put back at launch where the phone has lost it: the page in the language the app is in, its playlist under the language it was downloaded in (1.5.1)", async () => {
    await mockCopies.clear();
    mockLanguage = "es";
    await restoreDownloads();
    expect(await titleHere()).toBe("The Rosary");
    // Downloaded in English: never prayed as the Spanish one (its box offers Download in Spanish).
    expect(await playlist()).toBeNull();
    mockLanguage = "en";
    expect(await playlist()).toEqual({ title: "Joyful", items: [] });
  });

  it("never takes the place of the page as it was read later", async () => {
    mockSite = { [ROSARY]: page("The Holy Rosary") };
    await mockClient.get(ROSARY, { keep: true });
    mockSite = {};
    await mockClient.store(
      "/pray-along",
      { query: { kind: "guide", slug: TARGET.slug, set: "joyful", voice: "female" } },
      { title: "With clips that are not on the phone" },
    );
    await restoreDownloads();
    expect(await titleHere()).toBe("The Holy Rosary");
    expect(await playlist()).toEqual({ title: "Joyful", items: [] });
  });
});
