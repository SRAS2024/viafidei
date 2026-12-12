/**
 * What the phone keeps (src/store/phone.ts), on a phone that behaves as Android does: a value
 * over 2 MB is written and can never be read back, everything together has a limit, and the app
 * may be stopped between any two steps. Every launch here is a new app on the same phone.
 */
import fs from "node:fs";
import path from "node:path";

import type AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, type AppStateStatus } from "react-native";

import type { JournalEntry } from "@/journal/model";
import type * as Account from "@/store/account";
import type * as Favorites from "@/store/favorites";
import type * as Phone from "@/store/phone";
import type * as Goals from "@/store/goals";
import type * as Journals from "@/store/journals";
import { cut, joined, PATIENCE_MS, PIECE_MAX } from "@/store/phone";

const MB = 1024 * 1024;
const bytes = (text: string) => Buffer.byteLength(text, "utf8");
const JOURNALS = "viafidei-journals";

/** The phone's storage, kept over launches. */
class AndroidPhone {
  rows = new Map<string, string>();
  totalMax = Infinity;
  /** What it does when asked: answers, refuses, or never answers. */
  reads: "answers" | "refuses" | "never" = "answers";
  writes: "answers" | "refuses" = "answers";
  /** Keys that fail to be read whatever the storage does. */
  unreadable = new Set<string>();
  /** The writes asked for, in order. */
  asked: { op: "set" | "remove"; keys: string[]; bytes: number }[] = [];
  /** The app is stopped after this many writes: nothing it asks for later happens. */
  stopAfter = Infinity;
  private waiting: (() => void)[] = [];
  atOnce = 0;
  mostAtOnce = 0;

  /** The reads that were never answered are answered now. */
  answer(): void {
    this.reads = "answers";
    for (const go of this.waiting.splice(0)) go();
  }

  private async read<T>(work: () => T): Promise<T> {
    if (this.reads === "never") await new Promise<void>((go) => this.waiting.push(go));
    if (this.reads === "refuses") throw new Error("database or disk is closed");
    return work();
  }

  private one(key: string): string | null {
    const value = this.rows.get(key) ?? null;
    if (this.unreadable.has(key) || (value !== null && bytes(value) > 2 * MB)) {
      throw new Error("Row too big to fit into CursorWindow");
    }
    return value;
  }

  private async write(op: "set" | "remove", rows: [string, string][]): Promise<void> {
    if (this.asked.length >= this.stopAfter) return new Promise<void>(() => undefined);
    this.asked.push({
      op,
      keys: rows.map(([k]) => k),
      bytes: rows.reduce((n, [, v]) => n + bytes(v), 0),
    });
    this.mostAtOnce = Math.max(this.mostAtOnce, ++this.atOnce);
    await Promise.resolve();
    this.atOnce--;
    if (this.writes === "refuses") throw new Error("database or disk is full");
    const next = new Map(this.rows);
    for (const [k, v] of rows) {
      if (op === "set") next.set(k, v);
      else next.delete(k);
    }
    if ([...next].reduce((n, [k, v]) => n + bytes(k) + bytes(v), 0) > this.totalMax) {
      throw new Error("database or disk is full");
    }
    this.rows = next;
  }

  api = (): Partial<typeof AsyncStorage> => ({
    getItem: (key) => this.read(() => this.one(key)),
    multiGet: (keys) => this.read(() => keys.map((k) => [k, this.one(k)] as const)),
    getAllKeys: () => this.read(() => [...this.rows.keys()]),
    setItem: (key, value) => this.write("set", [[key, value]]),
    multiSet: (pairs) => this.write("set", pairs as unknown as [string, string][]),
    removeItem: (key) => this.write("remove", [[key, ""]]),
    multiRemove: (keys) =>
      this.write(
        "remove",
        keys.map((k) => [k, ""]),
      ),
  });

  value = (key: string) => JSON.parse(this.rows.get(key)!) as { state: Record<string, unknown> };
}

type App = typeof Journals & typeof Goals & { phone: typeof Phone };

/** The app is opened: everything it had in memory is new, the phone is the same. */
function launch(phone: AndroidPhone): App {
  let app: App;
  jest.isolateModules(() => {
    Object.assign(jest.requireMock("@react-native-async-storage/async-storage"), phone.api());
    app = {
      ...jest.requireActual<typeof Journals>("@/store/journals"),
      ...jest.requireActual<typeof Goals>("@/store/goals"),
      phone: jest.requireActual<typeof Phone>("@/store/phone"),
    };
  });
  return app!;
}

/** What waits for the app to come back to the screen. */
const listeners = new Set<(s: AppStateStatus) => void>();
const comesBack = () => [...listeners].forEach((go) => go("active"));

/** Time passes; what the storage answers is heard. */
const pass = (ms = 0) => jest.advanceTimersByTimeAsync(ms);

const entry = (id: string, body: string): JournalEntry => ({
  id,
  title: `Entry ${id}`,
  body,
  date: "2026-12-01",
  createdAt: `2026-12-01T00:00:00.${id.padStart(3, "0")}Z`,
  updatedAt: "2026-12-01T00:00:00.000Z",
  isFavorite: false,
  goalId: null,
});
const draft = (body: string) => ({ title: "Typed", body, date: "2026-12-12", opened: null });
/** Where the journals are kept: in one value, or in pieces beside it. */
const journalKeys = (phone: AndroidPhone) =>
  [...phone.rows.keys()].filter((key) => key.startsWith(JOURNALS));

/** About 1.3 million characters, half of them Korean, with emoji: over 2 MB on the phone. */
const MANY = Array.from({ length: 70 }, (_, i) =>
  entry(String(i), `${"주님의 기도 🙏🏽 ".repeat(1200)}${"amen ".repeat(1100)}`),
);

beforeEach(() => {
  jest.useFakeTimers();
  listeners.clear();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("what 1.3.1 kept is read as it is, and a small store is kept as it always was", async () => {
  const phone = new AndroidPhone();
  const kept131 = {
    state: {
      owner: "u1",
      entries: [entry("1", "God be with you")],
      fetched: true,
      drafts: {
        new: { title: "Typed", body: "half a thought", date: "2026-12-12", failed: true },
      },
    },
    version: 1,
  };
  phone.rows.set(JOURNALS, JSON.stringify(kept131));
  phone.rows.set(
    "viafidei-favorites",
    '{"state":{"items":[{"id":"i1","type":"prayer","slug":"our-father","title":"Our Father","savedAt":"2026-12-01T00:00:00.000Z"}],"pending":[{"op":"put","type":"prayer","slug":"our-father"}],"synced":["prayer:hail-mary"]},"version":2}',
  );
  phone.rows.set(
    "viafidei-saved-readings",
    '{"state":{"owner":"u1","items":[{"date":"2026-12-06","church":"roman","mass":null,"variant":null,"title":"Second Sunday of Advent","savedAt":"2026-12-01T00:00:00.000Z"}],"pending":[]},"version":1}',
  );
  phone.rows.set(
    "viafidei-account",
    '{"state":{"user":{"id":"u1","email":"emma@example.com","firstName":"Emma","lastName":"Dawson","emailVerified":true},"agreementRequired":false,"syncedUserId":"u1","previous":null},"version":1}',
  );
  phone.rows.set(
    "viafidei-reminders",
    '{"state":{"items":[{"id":"rem-1","kind":"rosary","enabled":true,"hour":7,"minute":30,"repeat":{"kind":"daily"}}],"readings":{"enabled":false,"days":[],"church":null,"unavailable":false},"scheduledTz":"America/New_York"},"version":1}',
  );
  phone.rows.set(
    "viafidei-completions",
    '{"state":{"items":[{"id":"rem-1","date":"2026-12-11","at":"2026-12-11T12:00:00.000Z"}]},"version":1}',
  );
  phone.rows.set(
    "viafidei-settings",
    '{"state":{"appearance":"dark","locale":"es","apiBaseOverride":null,"prayerLanguage":"la","voice":"male","rate":1.25,"church":"maronite","myParish":null,"parishNotice":null,"onboardingDone":true,"onboardingAnswered":["location"]},"version":3}',
  );
  const app = launch(phone);
  let others: Record<string, { getState: () => unknown }>;
  jest.isolateModules(() => {
    Object.assign(jest.requireMock("@react-native-async-storage/async-storage"), phone.api());
    others = {
      ...jest.requireActual("@/store/favorites"),
      ...jest.requireActual("@/store/savedReadings"),
      ...jest.requireActual("@/store/account"),
      ...jest.requireActual("@/store/reminders"),
      ...jest.requireActual("@/inbox/completions"),
      ...jest.requireActual("@/store/settings"),
    };
  });
  await pass();
  const now = { ...kept131.state, drafts: { new: draft("half a thought") }, waiting: [], gone: [] };
  expect(app.useJournals.getState()).toMatchObject(now);
  expect(others!.useFavorites!.getState()).toMatchObject({
    items: [{ slug: "our-father" }],
    pending: [{ op: "put", slug: "our-father" }],
    synced: ["prayer:hail-mary"],
  });
  expect(others!.useSavedReadings!.getState()).toMatchObject({
    owner: "u1",
    items: [{ date: "2026-12-06", title: "Second Sunday of Advent" }],
  });
  expect(others!.useAccount!.getState()).toMatchObject({
    user: { id: "u1", firstName: "Emma" },
    syncedUserId: "u1",
  });
  expect(others!.useReminders!.getState()).toMatchObject({ scheduledTz: "America/New_York" });
  expect(
    (others!.useReminders!.getState() as { items: { id: string }[] }).items.map((r) => r.id),
  ).toContain("rem-1");
  expect(others!.useCompletions!.getState()).toMatchObject({ items: [{ id: "rem-1" }] });
  expect(others!.useSettings!.getState()).toMatchObject({
    appearance: "dark",
    locale: "es",
    church: "maronite",
    onboardingDone: true,
  });
  // Reading writes nothing, and what is written then is kept as it always was.
  expect(phone.asked).toEqual([]);
  app.useJournals.getState().setDraft("new", draft("a whole thought"));
  await pass();
  expect(phone.value(JOURNALS)).toEqual({
    version: 1,
    state: { ...now, drafts: { new: draft("a whole thought") } },
  });
});

it("several megabytes survive a restart on a phone that reads no more than 2 MB at once", async () => {
  const phone = new AndroidPhone();
  const app = launch(phone);
  await pass();
  app.useJournals.setState({ owner: "u1" });
  app.useJournals.getState().setList(MANY);
  app.useJournals.getState().setDraft("new", draft("the words not saved yet 🕯️"));
  await pass();
  const whole = JSON.stringify({ state: { entries: MANY } });
  // Kept as one value, as 1.3.1 did, the phone could never read it again.
  expect(bytes(whole)).toBeGreaterThan(2 * MB);
  expect(Math.max(...[...phone.rows.values()].map(bytes))).toBeLessThan(2 * MB);

  const again = launch(phone);
  await pass();
  expect(again.useJournals.getState().entries).toEqual(
    expect.arrayContaining([MANY[0], MANY[35], MANY[69]]),
  );
  expect(again.useJournals.getState().entries).toHaveLength(70);
  expect(again.useJournals.getState().drafts.new).toEqual(draft("the words not saved yet 🕯️"));

  // A word typed into the draft does not write everything again.
  phone.asked = [];
  again.useJournals.getState().setDraft("new", draft("the words not saved yet 🕯️, and more"));
  await pass();
  expect(phone.asked.reduce((n, w) => n + w.bytes, 0)).toBeLessThan(2 * bytes("가") * PIECE_MAX);

  // Once there is little to keep, it is one value again and no piece is left behind.
  again.useJournals.getState().setList([entry("1", "short")]);
  await pass();
  expect(journalKeys(phone)).toEqual([JOURNALS]);
  expect(phone.value(JOURNALS).state.entries).toEqual([entry("1", "short")]);
});

it("any number of favorites: the account's, one more from here, and all that wait to be sent", async () => {
  const phone = new AndroidPhone();
  const open = () => {
    let stores: typeof Favorites & typeof Account;
    jest.isolateModules(() => {
      Object.assign(jest.requireMock("@react-native-async-storage/async-storage"), phone.api());
      stores = {
        ...jest.requireActual<typeof Favorites>("@/store/favorites"),
        ...jest.requireActual<typeof Account>("@/store/account"),
      };
    });
    return stores!;
  };
  const saint = (i: number) => ({
    id: `s${i}`,
    type: "saint" as const,
    slug: `saint-${i}`,
    title: `Saint ${i}`,
    savedAt: "2026-12-01T00:00:00.000Z",
  });
  const ofTheAccount = Array.from({ length: 6000 }, (_, i) => saint(i));
  const known = ofTheAccount.map((f) => `saint:${f.slug}`);
  const { useFavorites, useAccount } = open();
  await pass();
  useAccount.setState({ user: { id: "u1", email: "emma@example.com" } as never });
  useFavorites.getState().replaceAll(ofTheAccount, known, []);
  useFavorites.getState().toggle(saint(6000));
  for (const f of ofTheAccount.slice(0, 1200)) useFavorites.getState().remove(f.type, f.slug);
  await pass();

  const again = open().useFavorites;
  await pass();
  for (const { items, synced, pending } of [useFavorites.getState(), again.getState()]) {
    expect(items.map((f) => f.id)).toEqual(["s6000", ...ofTheAccount.slice(1200).map((f) => f.id)]);
    expect(synced).toEqual(known);
    expect(pending).toHaveLength(1201);
  }
});

it("stopped at any step of a change, the phone has what was there before or what came after", async () => {
  const before = new AndroidPhone();
  const first = launch(before);
  await pass();
  first.useJournals.setState({ owner: "u1", entries: MANY, fetched: true });
  await pass();
  const changed = [entry("99", "a new day 🌅"), ...MANY];
  for (let step = 0; ; step++) {
    const phone = new AndroidPhone();
    phone.rows = new Map(before.rows);
    const app = launch(phone);
    await pass();
    phone.asked = [];
    phone.stopAfter = step;
    app.useJournals.setState({ entries: changed });
    await pass();
    const done = phone.asked.length < step;
    const next = new AndroidPhone();
    next.rows = new Map(phone.rows);
    const again = launch(next);
    await pass();
    const { entries, owner } = again.useJournals.getState();
    expect(owner).toBe("u1");
    expect([70, 71]).toContain(entries.length);
    if (done) expect(entries).toHaveLength(71);
    expect(entries).toEqual(expect.arrayContaining([MANY[0], MANY[69]]));
    // Pieces that no list names are gone after a launch.
    const named = next.rows.get(JOURNALS)!;
    for (const key of journalKeys(next)) {
      if (key !== JOURNALS) expect(named).toContain(key.slice(JOURNALS.length + 1));
    }
    if (done) break;
    expect(step).toBeLessThan(10);
  }
}, 60_000);

it("a reading refused for a moment is tried again, and nothing is written over it meanwhile", async () => {
  const phone = new AndroidPhone();
  const kept = JSON.stringify({
    version: 1,
    state: { owner: "u1", entries: [], fetched: true, drafts: { e7: draft("typed yesterday") } },
  });
  phone.rows.set(JOURNALS, kept);
  phone.reads = "refuses";
  const app = launch(phone);
  app.useJournals.getState().claim("u1");
  app.useJournals.getState().setDraft("new", draft("typed just now"));
  await pass(300);
  expect(phone.rows.get(JOURNALS)).toBe(kept);
  expect(app.useJournals.persist.hasHydrated()).toBe(false);
  phone.reads = "answers";
  await pass(1000);
  expect(app.useJournals.persist.hasHydrated()).toBe(true);
  const both = { e7: draft("typed yesterday"), new: draft("typed just now") };
  expect(app.useJournals.getState()).toMatchObject({ owner: "u1", fetched: true, drafts: both });
  expect(phone.value(JOURNALS).state.drafts).toEqual(both);
});

it("one value that cannot be read for a moment, while all else can, is not taken for lost", async () => {
  const phone = new AndroidPhone();
  const kept = {
    version: 1,
    state: { owner: "u1", entries: [entry("1", "God be with you")], fetched: true, drafts: {} },
  };
  phone.rows.set(JOURNALS, JSON.stringify(kept));
  phone.unreadable.add(JOURNALS);
  const app = launch(phone);
  await pass(1000);
  expect(app.useJournals.persist.hasHydrated()).toBe(false);
  phone.unreadable.clear();
  await pass(500);
  expect(app.useJournals.getState()).toMatchObject(kept.state);
  expect(phone.value(JOURNALS)).toEqual(kept);
});

it("a phone that does not answer holds no page up; when it does, nothing typed is lost", async () => {
  const phone = new AndroidPhone();
  const kept = JSON.stringify({
    version: 1,
    state: { owner: "u1", entries: [], fetched: true, drafts: { e7: draft("typed yesterday") } },
  });
  phone.rows.set(JOURNALS, kept);
  phone.reads = "never";
  const app = launch(phone);
  const drawn = jest.fn();
  app.phone.whenStoresRead(drawn);
  expect(PATIENCE_MS).toBeLessThanOrEqual(4000);
  await pass(PATIENCE_MS - 1);
  expect(drawn).not.toHaveBeenCalled();
  await pass(1);
  expect(drawn).toHaveBeenCalledTimes(1);
  expect(app.useJournals.persist.hasHydrated()).toBe(true);
  // The page goes on from nothing; its words are not written over the ones it cannot see.
  app.useJournals.getState().claim("u1");
  app.useJournals.getState().setDraft("new", draft("typed just now"));
  await pass(5000);
  expect(phone.rows.get(JOURNALS)).toBe(kept);
  phone.answer();
  await pass();
  const both = { e7: draft("typed yesterday"), new: draft("typed just now") };
  expect(app.useJournals.getState()).toMatchObject({ owner: "u1", fetched: true, drafts: both });
  expect(phone.value(JOURNALS).state.drafts).toEqual(both);
});

it("a phone that refuses every reading for long is asked again when the app comes back", async () => {
  const phone = new AndroidPhone();
  phone.rows.set(
    JOURNALS,
    JSON.stringify({ version: 1, state: { owner: "u1", drafts: { e7: draft("yesterday") } } }),
  );
  phone.reads = "refuses";
  const app = launch(phone);
  await pass(PATIENCE_MS);
  expect(app.useJournals.persist.hasHydrated()).toBe(true);
  expect(app.useJournals.getState().drafts).toEqual({});
  await pass(60_000);
  phone.reads = "answers";
  comesBack();
  await pass();
  expect(app.useJournals.getState().drafts).toEqual({ e7: draft("yesterday") });
});

it("forgotten before it could be read, a store stays empty, here and on the phone", async () => {
  const phone = new AndroidPhone();
  phone.rows.set(
    JOURNALS,
    JSON.stringify({ version: 1, state: { owner: "u1", drafts: { e7: draft("hers") } } }),
  );
  phone.reads = "never";
  const app = launch(phone);
  await pass(PATIENCE_MS);
  app.forgetJournals();
  phone.answer();
  await pass();
  expect(app.useJournals.getState()).toMatchObject({ owner: null, drafts: {} });
  expect([...phone.rows.values()].join()).not.toContain("hers");
});

/** `work` has ended by now, or has not. */
function ended(work: Promise<unknown>): () => boolean {
  let done = false;
  void work.then(() => (done = true));
  return () => done;
}

it("what has to be known first waits for the phone's answer, not for the page's patience", async () => {
  const phone = new AndroidPhone();
  phone.rows.set(
    JOURNALS,
    JSON.stringify({ version: 1, state: { owner: "u1", drafts: { e7: draft("hers") } } }),
  );
  phone.reads = "never";
  const app = launch(phone);
  const known = ended(app.phone.whenAnswered([app.useJournals]));
  await pass(PATIENCE_MS);
  // The page has gone on with nothing; that is not what the phone keeps.
  expect(app.phone.storesRead()).toBe(true);
  expect(app.phone.answered(app.useJournals)).toBe(false);
  expect(known()).toBe(false);
  phone.answer();
  await pass();
  expect(app.phone.answered(app.useJournals)).toBe(true);
  expect(known()).toBe(true);
  expect(app.useJournals.getState().drafts).toEqual({ e7: draft("hers") });
});

it("a store that is held is written once what comes first is there, with its newest content", async () => {
  const phone = new AndroidPhone();
  const app = launch(phone);
  await pass();
  app.useJournals.getState().setDraft("new", draft("typed"));
  await pass();
  const [first, second] = [0, 1].map(() => app.phone.holdWriting([app.useJournals]));
  app.forgetJournals();
  const kept = ended(app.phone.whenKept([app.useJournals]));
  await pass();
  // Stopped now, the next launch finds the words where they were.
  expect(phone.value(JOURNALS).state.drafts).toEqual({ new: draft("typed") });
  first!();
  first!();
  await pass();
  expect(kept()).toBe(false);
  expect(app.phone.notKept(JOURNALS)).toBe(false);
  // Held for long, because the phone takes nothing: what is typed meanwhile is not kept.
  await pass(5000);
  expect(app.phone.notKept(JOURNALS)).toBe(true);
  app.useJournals.getState().setDraft("new", draft("somebody else's"));
  second!();
  await pass();
  expect(kept()).toBe(true);
  expect(app.phone.notKept(JOURNALS)).toBe(false);
  expect(phone.value(JOURNALS).state.drafts).toEqual({ new: draft("somebody else's") });
});

it("whose a store's content is stands in the same value, and is known again at the next launch", async () => {
  const phone = new AndroidPhone();
  let app = launch(phone);
  await pass();
  expect(app.phone.ownerOf(app.useGoals)).toBeNull();
  // Also when nothing else of it changes.
  app.phone.setOwner([app.useGoals], "u1");
  await pass();
  expect(phone.asked.filter((a) => a.keys.includes("viafidei-goals"))).toHaveLength(1);
  app = launch(phone);
  await pass();
  expect(app.phone.ownerOf(app.useGoals)).toBe("u1");
  app.phone.setOwner([app.useGoals], null);
  await pass();
  app = launch(phone);
  await pass();
  expect(app.phone.ownerOf(app.useGoals)).toBeNull();
});

it("a run that goes on without the phone leaves what is there as it is, and says that it keeps nothing", async () => {
  const phone = new AndroidPhone();
  const kept = JSON.stringify({
    version: 1,
    state: { owner: "u1", drafts: { e7: draft("hers") } },
  });
  phone.rows.set(JOURNALS, kept);
  phone.reads = "never";
  let app = launch(phone);
  await pass(PATIENCE_MS);
  app.phone.goOnWithout([app.useJournals, app.useGoals]);
  app.useJournals.getState().setDraft("new", draft("his"));
  phone.answer();
  await pass(60_000);
  expect(app.useJournals.getState().drafts).toEqual({ new: draft("his") });
  expect(app.phone.notKept(JOURNALS)).toBe(true);
  expect(phone.rows.get(JOURNALS)).toBe(kept);
  app = launch(phone);
  await pass();
  expect(app.useJournals.getState().drafts).toEqual({ e7: draft("hers") });
  expect(app.phone.notKept(JOURNALS)).toBe(false);
});

it("a value of its own beside the stores: whole or in pieces, read, written and erased", async () => {
  const phone = new AndroidPhone();
  let value = launch(phone).phone.ownValue("viafidei-shelf.u1");
  expect(await value.read()).toBeNull();
  const long = "주님의 기도 🙏🏽 ".repeat(40_000);
  await value.write(long);
  expect(phone.rows.size).toBeGreaterThan(2);
  value = launch(phone).phone.ownValue("viafidei-shelf.u1");
  expect(await value.read()).toBe(long);
  // Another's name that begins the same is another value.
  const other = launch(phone).phone.ownValue("viafidei-shelf.u1-2");
  await other.write("his");
  await value.erase();
  const shelves = [...phone.rows].filter(([name]) => name.startsWith("viafidei-shelf"));
  expect(shelves).toEqual([["viafidei-shelf.u1-2", "his"]]);
  expect(await value.read()).toBeNull();
  // A phone that refuses says so, once it has been asked a few times.
  phone.writes = "refuses";
  const refused = value.write("more").then(
    () => "kept",
    () => "refused",
  );
  await pass(2000);
  expect(await refused).toBe("refused");
  phone.reads = "refuses";
  const unread = value.read().then(
    () => "read",
    () => "refused",
  );
  await pass(2000);
  expect(await unread).toBe("refused");
  // One that can never be read, while everything else is, is none.
  phone.reads = "answers";
  phone.unreadable.add("viafidei-shelf.u1-2");
  const lost = other.read();
  await pass(2000);
  expect(await lost).toBeNull();
});

it("one value that can never be read holds up nothing, and is replaced", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  for (const make of [
    // Written whole by 1.3.1, and too big for Android to read.
    (phone: AndroidPhone) =>
      phone.rows.set(JOURNALS, JSON.stringify({ version: 1, state: { entries: MANY } })),
    // Cut short by a damaged disk.
    (phone: AndroidPhone) => phone.rows.set(JOURNALS, '{"state":{"owner":"u1","entr'),
    // A piece is missing.
    (phone: AndroidPhone) => phone.rows.set(JOURNALS, '{"pieces":["a1"]}'),
    // Not a store's content at all.
    (phone: AndroidPhone) => phone.rows.set(JOURNALS, '["x"]'),
    (phone: AndroidPhone) => phone.rows.set(JOURNALS, ""),
  ]) {
    const phone = new AndroidPhone();
    make(phone);
    const app = launch(phone);
    await pass(PATIENCE_MS - 1);
    expect(app.useJournals.persist.hasHydrated()).toBe(true);
    app.useJournals.getState().setDraft("new", draft("from now on"));
    await pass();
    const again = launch(phone);
    await pass();
    expect(again.useJournals.getState().drafts.new).toEqual(draft("from now on"));
  }
});

it("a writing that fails is tried again with the newest words, and says so while it fails", async () => {
  const phone = new AndroidPhone();
  const app = launch(phone);
  await pass();
  phone.writes = "refuses";
  app.useJournals.getState().setDraft("new", draft("one"));
  await pass();
  app.useJournals.getState().setDraft("new", draft("one two"));
  await pass(1000);
  app.useJournals.getState().setDraft("new", draft("one two three"));
  expect(app.phone.notKept(JOURNALS)).toBe(true);
  await pass(60_000);
  expect(journalKeys(phone)).toEqual([]);
  phone.writes = "answers";
  comesBack();
  await pass();
  expect(app.phone.notKept(JOURNALS)).toBe(false);
  expect(phone.value(JOURNALS).state.drafts).toEqual({ new: draft("one two three") });
  // Nothing is left to try: the phone is not asked again.
  const { length } = phone.asked;
  await pass(120_000);
  expect(phone.asked).toHaveLength(length);
});

it("a list too big for the phone is tried whole again, and what was kept stays readable", async () => {
  const phone = new AndroidPhone();
  const app = launch(phone);
  await pass();
  app.useJournals.setState({ owner: "u1", entries: [entry("1", "short")], fetched: true });
  await pass();
  // Android's 6 MB for everything together, before this version raised it.
  phone.totalMax = 2 * MB;
  app.useJournals.setState({ entries: MANY });
  await pass(5000);
  const meanwhile = launch(phone);
  await pass();
  expect(meanwhile.useJournals.getState().entries).toEqual([entry("1", "short")]);
  phone.totalMax = Infinity;
  comesBack();
  await pass();
  const again = launch(phone);
  await pass();
  expect(again.useJournals.getState().entries).toHaveLength(70);
});

it("quick changes are written one after another, and the last one is what stays", async () => {
  const phone = new AndroidPhone();
  const app = launch(phone);
  await pass();
  for (let i = 0; i < 50; i++) app.useJournals.getState().setDraft("new", draft(`word ${i}`));
  await pass();
  expect(phone.value(JOURNALS).state.drafts).toEqual({ new: draft("word 49") });
  expect(phone.mostAtOnce).toBe(1);
  expect(phone.asked.length).toBeLessThan(5);
});

describe("cut", () => {
  it("cuts no character in two, and puts together what was there", () => {
    const text = "🙏🏽a🕯️".repeat(40);
    for (let max = 2; max < 12; max++) {
      const pieces = cut(text, max);
      expect(pieces.join("")).toBe(text);
      for (const piece of pieces) {
        expect(piece.length).toBeLessThanOrEqual(max);
        expect(piece.isWellFormed()).toBe(true);
      }
    }
    expect(cut("", 5)).toEqual([]);
  });
});

describe("joined: what was changed here before the phone answered, with what it kept", () => {
  const was = {
    owner: null as string | null,
    items: [] as { id: string; n?: number }[],
    by: {} as Record<string, unknown>,
    on: false,
    who: null as { id: string; photo?: string } | null,
  };

  it("what was not touched here is the kept one", () => {
    const kept = { owner: "u1", items: [{ id: "a" }], by: { x: 1 }, on: true, who: { id: "u1" } };
    expect(joined(was, kept, { ...was })).toEqual(kept);
    expect(joined(was, kept, { ...was, owner: "u1" })).toEqual(kept);
  });

  it("lists and records are joined; what was added, changed or taken away here stands", () => {
    const base: typeof was = { ...was, items: [{ id: "a" }, { id: "b" }], by: { x: 1, y: 1 } };
    const kept = {
      ...was,
      items: [{ id: "a" }, { id: "b", n: 1 }, { id: "c", n: 1 }],
      by: { x: 1, y: 1, z: 1 },
    };
    const is = { ...was, items: [{ id: "d" }, { id: "a", n: 2 }], by: { x: 2, w: 2 } };
    expect(joined(base, kept, is)).toEqual({
      ...was,
      items: [{ id: "d" }, { id: "a", n: 2 }, { id: "c", n: 1 }],
      by: { x: 2, w: 2, z: 1 },
    });
  });

  it("a store names what tells its things apart", () => {
    type Op = { op: string; slug: string };
    const ops = (...list: Op[]) => ({ pending: list });
    const put = { op: "put", slug: "a" };
    const gone = { op: "delete", slug: "a" };
    const other = { op: "put", slug: "b" };
    expect(
      joined(ops(), ops(put, other), ops(gone), { pending: (o: Op) => o.slug } as never),
    ).toEqual(ops(gone, other));
  });

  it("another member's things are never joined to this one's, nor one thing to another", () => {
    const kept = { ...was, owner: "u1", items: [{ id: "hers" }], who: { id: "u1", photo: "p" } };
    const is = { ...was, owner: "u2", items: [{ id: "his" }], who: { id: "u2" } };
    expect(joined(was, kept, is)).toEqual(is);
    expect(joined(was, { ...kept, owner: null }, { ...is, owner: null }).who).toEqual({ id: "u2" });
  });

  it("what is not a store's content is no content", () => {
    for (const kept of [null, undefined, 3, "x", ["a"]]) {
      expect(joined(was, kept, { ...was, on: true })).toEqual({ ...was, on: true });
    }
  });
});

it("every store of the app is kept this way, and no page writes to the phone past it", () => {
  const root = path.join(__dirname, "..");
  const files = ["src", "app"].flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => `${dir}/${f}`),
  );
  const using = (what: RegExp) =>
    files.filter((f) => what.test(fs.readFileSync(path.join(root, f), "utf8"))).sort();
  expect(using(/from "zustand\/middleware"/)).toEqual(["src/store/phone.ts"]);
  expect(using(/from "@react-native-async-storage\/async-storage"/)).toEqual([
    // A copy of the sign-up form that earlier versions left on the phone is deleted.
    "app/account/sign-up.tsx",
    "src/store/phone.ts",
    // A first launch is told from an upgrade by which keys there are.
    "src/store/settings.ts",
  ]);
  expect(using(/\bpersist\(/)).toEqual(using(/import \{[^}]*\bpersist\b[^}]*\} from "[^"]*phone"/));
});
