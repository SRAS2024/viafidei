/**
 * What a member writes in their journals without internet (src/journal/unsent.ts, send.ts): any
 * number of entries and changes stand on this phone and go to the account by themselves, once, in
 * the order they were saved; no answer of the account takes away or writes over what was written
 * here; and what exists only here can be taken along when the member leaves, and given back.
 */
import { ApiError } from "@/api/errors";
import {
  deleteJournal,
  keepDraft,
  loadJournal,
  refreshJournals,
  saveJournal,
  sendAgain,
} from "@/journal/actions";
import { JOURNAL_WORDS, type JournalEntry, type JournalFields } from "@/journal/model";
import {
  entriesFrom,
  listWith,
  unsentJournalsFrom,
  withoutEntry,
  type JournalDraft,
  type WaitingJournal,
} from "@/journal/unsent";
import { useAccount } from "@/store/account";
import { forgetGoals } from "@/store/goals";
import {
  findJournal,
  forgetJournals,
  giveBackJournals,
  journalsHere,
  NEW_DRAFT,
  newDraftKey,
  sendWaitingJournals,
  takeUnsentJournals,
  useJournals,
} from "@/store/journals";

import { GoalsServer, OFFLINE } from "./support/goals-server";

const mockSend = jest.fn();
jest.mock("@/api/index", () => ({
  getApiClient: () => ({ send: (...a: unknown[]) => mockSend(...a) }),
  getAccountApi: () => ({ logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));

const AT = "2026-12-01T08:00:00.000Z";
const words = (title: string, more: Partial<JournalFields> = {}): JournalFields => ({
  ...{ title, body: "", date: "2026-12-01" },
  ...more,
});
const entry = (id: string, title: string, more: Partial<JournalEntry> = {}): JournalEntry => ({
  ...{ id, ...words(title), createdAt: AT, updatedAt: AT, isFavorite: false, goalId: null },
  ...more,
});
const waits = (id: string, title: string, more: Partial<WaitingJournal> = {}): WaitingJournal => ({
  ...{ id, fields: words(title), base: null, at: AT, sent: [], why: null, goalId: null },
  ...more,
});
const draft = (title: string, opened: JournalFields | null = null): JournalDraft => ({
  ...words(title),
  opened,
});

describe("what the phone kept", () => {
  it("is read as far as it is whole", () => {
    const base = entry("j1", "Fast");
    const read = unsentJournalsFrom(
      {
        drafts: { new: draft("Psalm"), j1: draft("Fast well", words("Fast")), j2: { title: 1 } },
        waiting: [
          waits("j1", "Fast well", { base, sent: [{ title: "Fast" }], why: "server" }),
          waits("j3", "Pray", { goalId: "g1" }),
          { id: "j4" },
          { ...waits("j5", "Give"), base: { id: "j5" } },
          null,
        ],
        gone: ["j6", 3],
      },
      [],
    );
    expect(read).toEqual({
      drafts: { new: draft("Psalm"), j1: draft("Fast well", words("Fast")) },
      waiting: [
        waits("j1", "Fast well", { base, sent: [{ title: "Fast" }], why: "server" }),
        waits("j3", "Pray", { goalId: "g1" }),
      ],
      gone: ["j6"],
    });
    expect(unsentJournalsFrom({}, [])).toEqual({ drafts: {}, waiting: [], gone: [] });
    expect(entriesFrom("x")).toEqual([]);
  });

  it("unsaved words of an earlier version are taken as written over the entry that is here", () => {
    const old = { ...words("Fast well"), failed: true };
    const { drafts } = unsentJournalsFrom({ drafts: { j1: old, new: old } }, [entry("j1", "Fast")]);
    expect(drafts).toEqual({
      j1: draft("Fast well", words("Fast")),
      new: draft("Fast well"),
    });
  });
});

describe("an entry that has gone from the account", () => {
  const all = (more: Partial<Parameters<typeof withoutEntry>[0]>) => ({
    ...{ entries: [entry("j1", "Fast", { goalId: "g1" }), entry("j2", "Pray")] },
    ...{ drafts: {}, waiting: [] },
    ...more,
  });

  it("goes whole when nothing was written in it here", () => {
    expect(withoutEntry(all({}), "j1")).toEqual(all({ entries: [entry("j2", "Pray")] }));
  });

  it("a saved change that did not arrive waits for the member, whole", () => {
    const own = waits("j1", "Fast well", {
      ...{ base: entry("j1", "Fast"), sent: [{ title: "Fast w" }], why: "server", goalId: "g1" },
    });
    // What it was written over, and the account's time of the newest version here (polish lane
    // data: src/waiting/listed.ts).
    const listed = entry("j1", "Fast", { goalId: "g1", updatedAt: "2026-12-01T08:05:00.000Z" });
    expect(
      withoutEntry(all({ entries: [listed, entry("j2", "Pray")], waiting: [own] }), "j1"),
    ).toEqual(
      all({
        entries: [entry("j2", "Pray")],
        waiting: [
          waits("j1", "Fast well", {
            ...{ why: "missing", goalId: "g1" },
            ...{ was: entry("j1", "Fast"), seen: "2026-12-01T08:05:00.000Z" },
          }),
        ],
      }),
    );
  });

  it("words that were typed and not saved do too, with the title that the entry had", () => {
    const { drafts, waiting } = withoutEntry(
      all({ drafts: { j1: { ...draft(" ", words("Fast")), body: "Bread." } } }),
      "j1",
    );
    expect(drafts).toEqual({});
    expect(waiting).toEqual([
      {
        ...waits("j1", "Fast", { why: "missing", goalId: "g1" }),
        fields: words("Fast", { body: "Bread." }),
        at: expect.any(String),
        // Written over the entry with the words the form opened with.
        was: entry("j1", "Fast", { goalId: "g1" }),
        seen: AT,
      },
    ]);
  });

  it("taken for gone and read back (polish lane data): what it was written over, and when", () => {
    const own = waits("j1", "Fast well", {
      ...{ why: "missing", was: entry("j1", "Fast"), seen: AT },
    });
    const read = unsentJournalsFrom({ waiting: [own, { ...own, id: "j2", was: { id: 2 } }] }, []);
    expect(read.waiting).toEqual([own, waits("j2", "Fast well", { why: "missing", seen: AT })]);
    // Kept by 1.4, without them: read as it was.
    const old = waits("j3", "Lent", { why: "missing" });
    expect(unsentJournalsFrom({ waiting: [old] }, []).waiting).toEqual([old]);
  });

  it("one that the account never had cannot have gone from there", () => {
    const before = all({ waiting: [waits("j3", "Give")] });
    expect(withoutEntry(before, "j3")).toBe(before);
  });
});

describe("the journals as the pages show them", () => {
  const entries = [entry("j2", "Pray", { date: "2026-11-30" }), entry("j1", "Fast")];

  it("are the account's own list while nothing waits", () => {
    expect(listWith(entries, [], [])).toBe(entries);
  });

  it("what was written here stands among them by its date, with the words of now", () => {
    const list = listWith(
      [entry("j1", "Fast", { isFavorite: true }), entries[0]!],
      [
        waits("j3", "Give", { at: "2026-12-02T08:00:00.000Z", goalId: "g1" }),
        waits("j2", "Pray well", {
          ...{ base: entries[0]!, fields: words("Pray well", { date: "2026-12-05" }) },
        }),
      ],
      [],
    );
    expect(list.map((e) => [e.title, e.date, e.waits])).toEqual([
      ["Pray well", "2026-12-05", { is: "change", why: null }],
      ["Give", "2026-12-01", { is: "new", why: null }],
      ["Fast", "2026-12-01", undefined],
    ]);
    expect(list[1]).toMatchObject({ id: "j3", isFavorite: false, goalId: "g1" });
  });

  it("one that was changed elsewhere too says what the account says", () => {
    const now = entry("j1", "Fast on Fridays");
    const own = waits("j1", "Fast well", { base: entry("j1", "Fast"), why: "changed" });
    expect(listWith([now], [own], [])).toEqual([
      { ...now, waits: { is: "change", why: "changed" } },
    ]);
  });

  it("one that was removed here is not there", () => {
    expect(listWith(entries, [], ["j1"])).toEqual([entries[0]]);
  });
});

describe("sending what waits", () => {
  let server: GoalsServer;
  const state = () => useJournals.getState();
  const titles = () => journalsHere(state()).map((e) => e.title);
  const making = (title: string, more: Partial<JournalFields> = {}) =>
    saveJournal({
      ...{ entry: null, id: null, goalId: null, key: NEW_DRAFT },
      ...{ fields: words(title, more), opened: words("") },
    });
  const changing = (id: string, changes: Partial<JournalFields>) => {
    const now = findJournal(state(), id)!;
    const opened = JOURNAL_WORDS.of(now);
    const fields = { ...opened, ...changes };
    return saveJournal({ entry: now, id, goalId: null, key: id, fields, opened });
  };
  const idOf = (title: string) => journalsHere(state()).find((e) => e.title === title)!.id;
  const online = () => {
    server.down = null;
    server.log = [];
  };

  beforeEach(() => {
    server = new GoalsServer();
    mockSend.mockReset().mockImplementation(server.send);
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: { id: "u1" } as never, agreementRequired: false, previous: null });
  });
  afterEach(() => {
    forgetGoals();
    forgetJournals();
  });

  it("any number of entries and changes arrive once, in the order they were saved", async () => {
    server.write({ id: "j1", title: "Fast" });
    await refreshJournals();
    server.down = OFFLINE;
    for (let i = 1; i <= 20; i++) {
      const saved = await making(`Day ${i}`, { body: `Words ${i}` });
      expect(saved).toMatchObject({ ok: true, value: { waits: { is: "new", why: null } } });
    }
    await changing("j1", { title: "Fast well" });
    await changing(idOf("Day 3"), { body: "Other words" });
    expect(titles()).toHaveLength(21);
    expect(await sendWaitingJournals()).toBe("offline");
    online();
    expect(await sendWaitingJournals()).toBe("done");
    expect(server.entries.map((e) => [e.title, e.body])).toEqual([
      ["Fast well", ""],
      ...Array.from({ length: 20 }, (_, i) => [
        `Day ${i + 1}`,
        i === 2 ? "Other words" : `Words ${i + 1}`,
      ]),
    ]);
    expect(server.asked("POST", "/me/journal")).toHaveLength(20);
    expect(server.asked("PATCH")).toHaveLength(1);
    expect(state().waiting).toEqual([]);
    // Nothing is left to ask for.
    server.log = [];
    expect(await sendWaitingJournals()).toBe("done");
    expect(server.log).toEqual([]);
  });

  it("an older list that arrives late takes nothing away that was saved meanwhile", async () => {
    server.write({ id: "j1", title: "Fast" });
    await refreshJournals();
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    const old = JSON.parse(JSON.stringify(await server.send("GET", "/me/journal"))) as unknown;
    mockSend.mockImplementationOnce(async () => {
      await gate;
      return old;
    });
    const reading = refreshJournals();
    expect(await making("Pray")).toMatchObject({ ok: true });
    expect(await changing("j1", { title: "Fast well" })).toMatchObject({ ok: true });
    expect(titles().sort()).toEqual(["Fast well", "Pray"]);
    go();
    await reading;
    expect(titles().sort()).toEqual(["Fast well", "Pray"]);
    // The next one, asked for after both, knows them.
    await refreshJournals();
    expect(titles().sort()).toEqual(["Fast well", "Pray"]);
  });

  it("and brings nothing back that was deleted meanwhile", async () => {
    server.write({ id: "j1", title: "Fast" });
    await refreshJournals();
    let go!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    const old = JSON.parse(JSON.stringify(await server.send("GET", "/me/journal"))) as unknown;
    mockSend.mockImplementationOnce(async () => {
      await gate;
      return old;
    });
    const reading = refreshJournals();
    expect(await deleteJournal("j1")).toMatchObject({ ok: true });
    go();
    await reading;
    expect(titles()).toEqual([]);
  });

  it.each([
    ["no internet", OFFLINE, "offline"],
    ["a login that has ended (401)", new ApiError("unauthorized", 401), "held"],
    [
      "the Terms & Conditions (403)",
      new ApiError("forbidden", 403, { reason: "agreement_required" }),
      "held",
    ],
    ["too many (429)", new ApiError("rate_limited", 429), "later"],
  ] as const)("%s: it stops after one request, and everything stays", async (_name, down, how) => {
    server.down = OFFLINE;
    await making("Fast");
    await making("Pray");
    online();
    server.down = down;
    expect(await sendWaitingJournals()).toBe(how);
    expect(server.log).toHaveLength(1);
    expect(titles().sort()).toEqual(["Fast", "Pray"]);
    expect(state().waiting).toHaveLength(2);
  });

  it("one that has to wait for the member does not hold up the others", async () => {
    server.write({ id: "j1", title: "Fast" });
    await refreshJournals();
    server.down = OFFLINE;
    await changing("j1", { title: "Fast well" });
    await making("Pray");
    server.revise("j1", { title: "Fast on Fridays" });
    online();
    expect(await sendWaitingJournals()).toBe("done");
    expect(server.entries.map((e) => e.title)).toEqual(["Fast on Fridays", "Pray"]);
    expect(findJournal(state(), "j1")).toMatchObject({
      title: "Fast on Fridays",
      waits: { is: "change", why: "changed" },
    });
    expect(state().waiting).toMatchObject([{ fields: { title: "Fast well" } }]);
  });

  it("a new one that is removed before it went is never made", async () => {
    server.down = OFFLINE;
    await making("Fast");
    expect(await deleteJournal(idOf("Fast"))).toMatchObject({ ok: true });
    expect(titles()).toEqual([]);
    expect(await sendWaitingJournals()).toBe("offline");
    online();
    expect(await sendWaitingJournals()).toBe("done");
    // The try that found no answer may have arrived: the account is told that it is gone.
    expect(server.log.map((l) => l.split(" ")[0])).toEqual(["DELETE"]);
    expect(server.entries).toEqual([]);
    expect(state().gone).toEqual([]);
  });

  it("what was typed in an entry that has gone from the account can be saved as a new one", async () => {
    server.write({ id: "j1", title: "Fast", body: "Bread." });
    await refreshJournals();
    keepDraft("u1", "j1", { ...draft("Fast well", words("Fast", { body: "Bread." })) });
    server.entries = [];
    expect(await loadJournal("j1")).toEqual({ ok: false, failure: "missing" });
    expect(findJournal(state(), "j1")).toMatchObject({
      title: "Fast well",
      waits: { is: "new", why: "missing" },
    });
    // It is the member who says so: by itself it does not come back there.
    expect(await sendWaitingJournals()).toBe("done");
    expect(server.entries).toEqual([]);
    expect(findJournal(state(), "j1")).toBeTruthy();
  });

  describe("what exists only on this phone", () => {
    const fill = async () => {
      server.write({ id: "j1", title: "Fast" });
      await refreshJournals();
      server.down = OFFLINE;
      await making("Pray");
      await changing("j1", { title: "Fast well" });
      keepDraft("u1", newDraftKey("g1"), draft("Day one"));
      await making("Vow");
      await deleteJournal(idOf("Vow"));
    };

    it("can be taken along when the member leaves, and given back when they are here again", async () => {
      expect(takeUnsentJournals()).toBeNull();
      await fill();
      const part = JSON.parse(JSON.stringify(takeUnsentJournals())) as Record<string, unknown>;
      // Not what the account has: that comes from there.
      expect(Object.keys(part).sort()).toEqual(["drafts", "gone", "owner", "waiting"]);
      const { drafts, waiting, gone } = state();
      forgetJournals();
      expect(takeUnsentJournals()).toBeNull();
      expect(titles()).toEqual([]);
      giveBackJournals(part);
      expect(state()).toMatchObject({ owner: "u1", drafts, waiting, gone });
      expect(titles().sort()).toEqual(["Fast well", "Pray"]);
      // Twice is once.
      giveBackJournals(part);
      expect(state()).toMatchObject({ owner: "u1", drafts, waiting, gone });
      online();
      await refreshJournals();
      expect(await sendWaitingJournals()).toBe("done");
      expect(server.entries.map((e) => e.title)).toEqual(["Fast well", "Pray"]);
      expect(state()).toMatchObject({ waiting: [], gone: [], drafts });
    });

    it("what is here already stands, and nothing is taken for another member, or that is none", async () => {
      await fill();
      const part = takeUnsentJournals() as { owner: string };
      await changing(idOf("Pray"), { title: "Pray daily" });
      keepDraft("u1", newDraftKey("g1"), draft("Day two"));
      giveBackJournals(part);
      expect(titles().sort()).toEqual(["Fast well", "Pray daily"]);
      expect(state().drafts[newDraftKey("g1")]).toMatchObject({ title: "Day two" });
      forgetJournals();
      useAccount.setState({ user: { id: "u2" } as never });
      for (const no of [part, null, 3, {}, { ...part, owner: "" }]) giveBackJournals(no);
      expect(state()).toMatchObject({ owner: null, waiting: [], drafts: {}, gone: [] });
    });
  });

  it("an older server gives a new one an id of its own: it is there once, and goes on under that", async () => {
    server.older = true;
    server.down = OFFLINE;
    await making("Fast");
    const id = idOf("Fast");
    // Typed over it, and not saved.
    keepDraft("u1", id, draft("Fast well", words("Fast")));
    online();
    expect(await sendWaitingJournals()).toBe("done");
    const [there] = server.entries;
    expect(there!.id).not.toBe(id);
    expect(state()).toMatchObject({ waiting: [], drafts: { [there!.id]: { title: "Fast well" } } });
    // What was opened under the first id goes on with the same entry.
    expect(findJournal(state(), id)).toMatchObject({ id: there!.id, title: "Fast" });
    keepDraft("u1", id, draft("Fast better", words("Fast")));
    expect(Object.keys(state().drafts)).toEqual([there!.id]);
    expect(await changing(id, { title: "Fast better" })).toMatchObject({ ok: true });
    expect(server.entries).toMatchObject([{ id: there!.id, title: "Fast better" }]);
    expect(state()).toMatchObject({ waiting: [], drafts: {} });
    // Saved with the internet there, it is told as saved.
    expect(await making("Pray")).toMatchObject({ ok: true, value: { title: "Pray" } });
    expect(server.entries.map((e) => e.title)).toEqual(["Fast better", "Pray"]);
    expect(titles().sort()).toEqual(["Fast better", "Pray"]);
  });

  it("Try again sends one that had gone there as a new one", async () => {
    server.write({ id: "c".padEnd(24, "1"), title: "Fast" });
    const id = server.entries[0]!.id;
    await refreshJournals();
    server.down = OFFLINE;
    await changing(id, { title: "Fast well" });
    server.entries = [];
    online();
    expect(await sendWaitingJournals()).toBe("done");
    expect(findJournal(state(), id)).toMatchObject({ waits: { why: "missing" } });
    expect(await sendAgain(id)).toMatchObject({ ok: true, value: { title: "Fast well" } });
    expect(server.entries).toMatchObject([{ title: "Fast well" }]);
    expect(state().waiting).toEqual([]);
  });
});
