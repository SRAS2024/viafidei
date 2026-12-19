/**
 * 1.5 review (outage-missing-journal-goal-state-not-cleared): while the website was down
 * (2026-12-14), 1.4 took the host's 404 for the account's own, and what was written in a journal
 * or goal waited as gone from the account ("missing"), to be saved anew. 1.5 left it so after the
 * account had it again: the page said "no longer in your account", and Save as a new journal made
 * it anew under its id, which the account answered with the entry as it stood: the words written
 * here were lost.
 *
 * Now, when the account lists it (or answers for it by its id), it is a change of it again
 * (src/waiting/listed.ts), and goes as any other: the words arrive, once, and nothing is made
 * twice. Changed there after it was written here, the member says which words stand.
 */
import { addStep, refreshGoals, saveGoal, sendGoalAgain, writeStep } from "@/goals/actions";
import { fieldsOf, type GoalFields } from "@/goals/model";
import type { WaitingGoal } from "@/goals/unsent";
import { saveFailure as goalSaveFailure } from "@/goals/words";
import { refreshGoalJournals, refreshJournals, saveJournal, sendAgain } from "@/journal/actions";
import { JOURNAL_WORDS, type JournalEntry, type JournalFields } from "@/journal/model";
import type { WaitingJournal } from "@/journal/unsent";
import { saveFailure as journalSaveFailure } from "@/journal/words";
import { useAccount } from "@/store/account";
import { findGoal, forgetGoals, sendWaitingGoals, useGoals } from "@/store/goals";
import { findJournal, forgetJournals, sendWaitingJournals, useJournals } from "@/store/journals";
import { backInTheList, listedAgain } from "@/waiting/listed";
import { commonReason } from "@/waiting/words";

import { GoalsServer, OFFLINE } from "./support/goals-server";

const mockSend = jest.fn();
jest.mock("@/api/index", () => ({
  getApiClient: () => ({ send: (...a: unknown[]) => mockSend(...a) }),
  getAccountApi: () => ({ logout: async () => undefined }),
  getSession: () => ({ signedIn: async () => true }),
  setOnSignedOut: () => undefined,
}));
jest.mock("@/milestones/changed", () => ({ milestonesChanged: jest.fn() }));

const AT = "2026-12-14T09:00:00.000Z";
const words = (title: string, more: Partial<JournalFields> = {}): JournalFields => ({
  ...{ title, body: "", date: "2026-12-01" },
  ...more,
});
const entry = (id: string, title: string, more: Partial<JournalEntry> = {}): JournalEntry => ({
  ...{ id, ...words(title), createdAt: AT, updatedAt: AT, isFavorite: false, goalId: null },
  ...more,
});
const waits = (id: string, title: string, more: Partial<WaitingJournal> = {}): WaitingJournal => ({
  ...{ id, fields: words(title), base: null, at: AT, sent: [], why: "missing", goalId: null },
  ...more,
});
const later = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

describe("listedAgain (pure)", () => {
  const listed = entry("j1", "Retreat");

  it("one that waited as gone is a change of the listed one, sent as any other", () => {
    expect(listedAgain(JOURNAL_WORDS, waits("j1", "Silent retreat"), listed)).toEqual(
      waits("j1", "Silent retreat", { base: listed, why: null }),
    );
  });

  it("changed there after it was written here: the member says which words stand", () => {
    const newer = { ...listed, title: "Retreat at the abbey", updatedAt: later(AT, 30) };
    expect(listedAgain(JOURNAL_WORDS, waits("j1", "Silent retreat"), newer)).toEqual(
      waits("j1", "Silent retreat", { base: newer, why: "changed" }),
    );
  });

  it("the account has its words already: nothing waits", () => {
    expect(listedAgain(JOURNAL_WORDS, waits("j1", "Retreat"), listed)).toBeNull();
  });

  it("anything else stays as it is: a change, another reason, another id", () => {
    const change = waits("j1", "Silent retreat", { base: listed, why: null });
    expect(listedAgain(JOURNAL_WORDS, change, listed)).toBe(change);
    const held = waits("j1", "Silent retreat", { why: "agreement" });
    expect(listedAgain(JOURNAL_WORDS, held, listed)).toBe(held);
    const other = waits("j2", "Silent retreat");
    expect(listedAgain(JOURNAL_WORDS, other, listed)).toBe(other);
  });

  it("backInTheList: only what the list has; the same array when nothing changes", () => {
    const all = [waits("j1", "Silent retreat"), waits("j2", "Lent"), waits("j3", "Retreat")];
    const back = backInTheList(JOURNAL_WORDS, all, [listed, entry("j3", "Retreat")]);
    expect(back).toEqual([waits("j1", "Silent retreat", { base: listed, why: null }), all[1]]);
    const none = [waits("j2", "Lent")];
    expect(backInTheList(JOURNAL_WORDS, none, [listed])).toBe(none);
  });
});

describe("a journal that waited as gone while the website was down", () => {
  let server: GoalsServer;
  const ID = "caaaaaaaaaaaaaaaaaaaaaaaa";
  const state = () => useJournals.getState();
  const changing = (id: string, changes: Partial<JournalFields>) => {
    const now = findJournal(state(), id)!;
    const opened = JOURNAL_WORDS.of(now);
    return saveJournal({
      ...{ entry: now, id, goalId: null, key: id },
      ...{ fields: { ...opened, ...changes }, opened },
    });
  };
  /** The outage, as 1.4 read it: the account's answers said the entry was not there. */
  async function outage(): Promise<JournalEntry[]> {
    const kept = server.entries;
    server.entries = [];
    await sendWaitingJournals();
    expect(findJournal(state(), ID)).toMatchObject({ waits: { is: "new", why: "missing" } });
    // The website is back: the entry is in the account, as it was.
    server.entries = kept;
    server.log = [];
    return kept;
  }
  /** Lets what was set going end. */
  const after = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(async () => {
    server = new GoalsServer();
    mockSend.mockReset().mockImplementation(server.send);
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: { id: "u1" } as never, agreementRequired: false, previous: null });
    server.write({ id: ID, title: "Retreat", body: "Quiet days." });
    await refreshJournals();
    server.down = OFFLINE;
    await changing(ID, { title: "Silent retreat" });
    server.down = null;
  });
  afterEach(() => {
    forgetGoals();
    forgetJournals();
  });

  it("the account's list has it: the words go by themselves, once, as a change", async () => {
    await outage();
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([
      { id: ID, title: "Silent retreat", body: "Quiet days." },
    ]);
    expect(server.asked("POST")).toEqual([]);
    expect(server.asked("PATCH")).toEqual([`PATCH /me/journal/${ID}`]);
    expect(state().waiting).toEqual([]);
    expect(findJournal(state(), ID)).toMatchObject({ title: "Silent retreat" });
    expect(findJournal(state(), ID)).not.toHaveProperty("waits");
  });

  it("changed there after it was written here: nothing newer is replaced; the member says", async () => {
    await outage();
    server.revise(ID, {
      title: "Retreat at the abbey",
      updatedAt: later(new Date().toISOString(), 5),
    });
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([{ title: "Retreat at the abbey" }]);
    expect(server.asked("POST")).toEqual([]);
    expect(findJournal(state(), ID)).toMatchObject({
      title: "Retreat at the abbey",
      waits: { is: "change", why: "changed" },
    });
    expect(state().waiting).toMatchObject([{ fields: { title: "Silent retreat" } }]);
  });

  it("the account has the same words: nothing waits, and nothing is sent", async () => {
    await outage();
    server.entries[0]!.title = "Silent retreat";
    await refreshJournals();
    await after();
    expect(state().waiting).toEqual([]);
    // The list was read; nothing was written.
    expect(server.log.every((l) => l.startsWith("GET /me/journal?"))).toBe(true);
  });

  it("Save as a new journal, before the list was read: asked for by its id, the words arrive", async () => {
    await outage();
    expect(await sendAgain(ID)).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.log[0]).toBe(`GET /me/journal/${ID}`);
    expect(server.asked("POST")).toEqual([]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
    expect(server.entries).toHaveLength(1);
    expect(state().waiting).toEqual([]);
  });

  it("pressed without the internet: it stays as it was, nothing is lost, and it says why", async () => {
    await outage();
    server.down = OFFLINE;
    expect(await sendAgain(ID)).toEqual({ ok: false, failure: "offline", id: ID });
    expect(findJournal(state(), ID)).toMatchObject({
      title: "Silent retreat",
      waits: { is: "new", why: "missing" },
    });
    // Back online, the list is read: it goes, as a change.
    server.down = null;
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
    expect(server.asked("POST")).toEqual([]);
  });

  it("a goal's own list has it: the same, from the goal's page", async () => {
    server.add({ id: "gaaaaaaaaaaaaaaaaaaaaaaaa", title: "Lent" });
    server.entries[0]!.goalId = "gaaaaaaaaaaaaaaaaaaaaaaaa";
    await refreshJournals();
    await outage();
    await refreshGoalJournals("gaaaaaaaaaaaaaaaaaaaaaaaa");
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
    expect(server.asked("POST")).toEqual([]);
    expect(state().waiting).toEqual([]);
  });

  it("really gone from the account: Save as a new journal makes it anew, as before", async () => {
    await outage();
    server.entries = [];
    expect(await sendAgain(ID)).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.asked("POST")).toEqual(["POST /me/journal"]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
  });
});

describe("a goal that waited as gone while the website was down", () => {
  let server: GoalsServer;
  const ID = "caaaaaaaaaaaaaaaaaaaaaaaa";
  const state = () => useGoals.getState();
  const here = (id: string) => findGoal(state(), id)!;
  const changing = (id: string, changes: Partial<GoalFields>) => {
    const goal = here(id);
    const opened = fieldsOf(goal);
    return saveGoal({ fields: { ...opened, ...changes }, opened, goal, id, completed: false });
  };
  const after = () => new Promise((resolve) => setTimeout(resolve, 0));
  async function outage(): Promise<void> {
    const kept = server.rows;
    server.rows = [];
    await sendWaitingGoals();
    expect(here(ID)).toMatchObject({ waits: { is: "new", why: "missing" } });
    server.rows = kept;
    server.log = [];
    server.bodies = [];
  }

  beforeEach(async () => {
    server = new GoalsServer();
    mockSend.mockReset().mockImplementation(server.send);
    forgetGoals();
    forgetJournals();
    useAccount.setState({ user: { id: "u1" } as never, agreementRequired: false, previous: null });
    server.add({
      ...{ id: ID, title: "Fast", description: "Fridays" },
      checklist: [{ id: `${ID}1`, label: "Fish", isCompleted: false }],
    });
    await refreshGoals("current");
    server.down = OFFLINE;
    await changing(ID, { title: "Fast in Lent" });
    writeStep(ID, "Bread");
    await addStep(ID);
    server.down = null;
  });
  afterEach(() => {
    forgetGoals();
    forgetJournals();
  });

  it("the account's list has it: its words and new step go, once; nothing is made twice", async () => {
    await outage();
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent", description: "Fridays" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(state().waiting).toEqual([]);
    expect(state().waitingSteps).toEqual([]);
    expect(here(ID)).toMatchObject({ title: "Fast in Lent" });
    expect(here(ID)).not.toHaveProperty("waits");
  });

  it("changed there after it was written here: the member says which words stand", async () => {
    await outage();
    server.reword(ID, { title: "Fast on Fridays" });
    server.goal(ID)!.updatedAt = later(new Date().toISOString(), 5);
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    expect(server.rows[0]).toMatchObject({ title: "Fast on Fridays" });
    expect(here(ID)).toMatchObject({ waits: { is: "change", why: "changed" } });
    expect(state().waiting).toMatchObject([{ fields: { title: "Fast in Lent" } } as WaitingGoal]);
  });

  it("Save as a new goal, before the list was read: asked for by its id, it arrives whole", async () => {
    await outage();
    expect(await sendGoalAgain(ID)).toMatchObject({ ok: true });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      title: "Fast in Lent",
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
  });

  it("pressed without the internet: it stays as it was, and it says why", async () => {
    await outage();
    server.down = OFFLINE;
    expect(await sendGoalAgain(ID)).toEqual({ ok: false, failure: "offline", id: ID });
    expect(here(ID)).toMatchObject({ title: "Fast in Lent", waits: { is: "new", why: "missing" } });
    expect(useGoals.getState().waiting).toMatchObject([{ id: ID, why: "missing" }]);
  });
});

describe("words for what was pressed without an answer", () => {
  it("say that it needs the internet, in the words there are (waits.needsInternet)", () => {
    expect(commonReason("offline")).toBe("waits.needsInternet");
    expect(journalSaveFailure("offline")).toBe("waits.needsInternet");
    expect(goalSaveFailure("offline")).toBe("waits.needsInternet");
  });
});
