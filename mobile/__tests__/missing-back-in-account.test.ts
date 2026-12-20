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
 *
 * Polish lane data (revived-overwrite): whether it was changed there is known from the account's
 * own times alone, the one it lists against the newest this phone had (`seen`), never from the
 * phone's clock: a phone whose clock was ahead sent what was written here over newer words, one
 * whose clock was behind asked the member about nothing. What it is a change of is what it was
 * written over (`was`), not the thing as it is listed now.
 *
 * Round 3: one kept by 1.4, without such a time, is never sent by itself over what the account
 * lists, nor when Save as a new journal (or goal) finds it there: nothing tells it from one that
 * was changed there since (the phone's copy may even have been behind the account's when it was
 * written over). The member says which words stand, and is told only what is known: that this
 * device cannot tell ("unsure"), never that it was changed elsewhere, nor that the account's
 * version is newer.
 *
 * Round 4: its form (Save, and Save as a new journal or goal there) made it a new one, made anew
 * under its id: the account that has it answered with it as it stood, and the words written here
 * were lost; without the internet, by itself later, with no word. It goes as the page's Save as
 * a new one does now: asked for by its id first, waiting as gone until then.
 *
 * Round 5 (checks that were missing): saved from its form, it is still a change of what it was
 * written over, so what the website changed of its other words meanwhile stands; and a goal's own
 * Save on its form, while its words wait for the member's choice, sends the form's words.
 */
import {
  addStep,
  completeGoal,
  discardMine as discardMyGoal,
  keepMine,
  refreshGoals,
  saveGoal,
  saveMine,
  sendGoalAgain,
  setArchived,
  writeStep,
} from "@/goals/actions";
import { fieldsOf, type GoalFields } from "@/goals/model";
import type { WaitingGoal } from "@/goals/unsent";
import { actionFailure, saveFailure as goalSaveFailure } from "@/goals/words";
import {
  discardMine,
  keepAsNew,
  refreshGoalJournals,
  refreshJournals,
  saveAsNew,
  saveJournal,
  sendAgain,
} from "@/journal/actions";
import { JOURNAL_WORDS, type JournalEntry, type JournalFields } from "@/journal/model";
import { sendJournal } from "@/journal/send";
import type { WaitingJournal } from "@/journal/unsent";
import { saveFailure as journalSaveFailure } from "@/journal/words";
import { useAccount } from "@/store/account";
import { findGoal, forgetGoals, sendWaitingGoals, useGoals } from "@/store/goals";
import { findJournal, forgetJournals, sendWaitingJournals, useJournals } from "@/store/journals";
import { ApiError } from "@/api/errors";
import { backInTheList, lastKnown, listedAgain } from "@/waiting/listed";
import { leftAsItWas } from "@/waiting/send";
import { commonReason, pressReason } from "@/waiting/words";

import { GoalsServer, OFFLINE, TOO_MANY } from "./support/goals-server";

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
/** The phone's clock set to `iso`, as on a phone set wrong: all else stays real. */
const phoneClockAt = (iso: string) =>
  jest.useFakeTimers({
    now: Date.parse(iso),
    doNotFake: [
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
    ],
  });

describe("listedAgain (pure)", () => {
  const listed = entry("j1", "Retreat");
  /** Taken for gone over `listed`, as this phone last had it (withoutEntry). */
  const gone = (title: string, more: Partial<WaitingJournal> = {}) =>
    waits("j1", title, { was: listed, seen: AT, ...more });
  const newer = { ...listed, title: "Retreat at the abbey", updatedAt: later(AT, 30) };
  const DAY = 24 * 60;

  it("one that waited as gone, not changed there since: a change of it, sent as any other", () => {
    expect(listedAgain(JOURNAL_WORDS, gone("Silent retreat"), listed)).toEqual(
      waits("j1", "Silent retreat", { base: listed, why: null }),
    );
  });

  it("changed there after this phone last had it: the member says which words stand", () => {
    // A change of what it was written over: what the member changed is told apart from the rest.
    expect(listedAgain(JOURNAL_WORDS, gone("Silent retreat"), newer)).toEqual(
      waits("j1", "Silent retreat", { base: listed, why: "changed" }),
    );
  });

  it("the phone's clock a month ahead: changed there is changed all the same (polish lane data)", () => {
    const ahead = gone("Silent retreat", { at: later(AT, 30 * DAY) });
    expect(listedAgain(JOURNAL_WORDS, ahead, newer)).toEqual(
      waits("j1", "Silent retreat", { at: later(AT, 30 * DAY), base: listed, why: "changed" }),
    );
  });

  it("the phone's clock a month behind: not changed there, it goes by itself (polish lane data)", () => {
    const behind = gone("Silent retreat", { at: later(AT, -30 * DAY) });
    expect(listedAgain(JOURNAL_WORDS, behind, listed)).toEqual(
      waits("j1", "Silent retreat", { at: later(AT, -30 * DAY), base: listed, why: null }),
    );
  });

  it("kept without the account's time (by 1.4): the member says, and is not told it was changed (round 3)", () => {
    expect(listedAgain(JOURNAL_WORDS, waits("j1", "Silent retreat"), listed)).toEqual(
      waits("j1", "Silent retreat", { base: listed, why: "unsure" }),
    );
    // A time that this phone kept and cannot read: it may have been changed there, as before.
    const unreadable = gone("Silent retreat", { seen: "soon" });
    expect(listedAgain(JOURNAL_WORDS, unreadable, listed)).toMatchObject({ why: "changed" });
  });

  it("kept by 1.4: whatever the phone's clock said of its saving, never sent by itself (round 3)", () => {
    // The phone's clock is never compared with the account's: days or weeks after the account's
    // time (the outage's own copies), within a day, a clock behind, or none at all.
    const ats = [later(AT, DAY), later(AT, 14 * DAY), later(AT, DAY - 1), later(AT, -30 * DAY), ""];
    for (const at of ats) {
      for (const thing of [listed, newer, { ...listed, updatedAt: "" }]) {
        expect(listedAgain(JOURNAL_WORDS, waits("j1", "Silent retreat", { at }), thing)).toEqual(
          waits("j1", "Silent retreat", { at, base: thing, why: "unsure" }),
        );
      }
    }
  });

  it("the account has its words already: nothing waits", () => {
    expect(listedAgain(JOURNAL_WORDS, waits("j1", "Retreat"), listed)).toBeNull();
    expect(listedAgain(JOURNAL_WORDS, gone("Retreat at the abbey"), newer)).toBeNull();
  });

  it("nothing of the words was changed here: the account's newer words stand, and nothing waits", () => {
    expect(listedAgain(JOURNAL_WORDS, gone("Retreat"), newer)).toBeNull();
  });

  it("lastKnown: what it was written over, and the newest of the account's times this phone had", () => {
    const later30 = { ...listed, updatedAt: later(AT, 30) };
    expect(lastKnown(listed, later30)).toEqual({ was: listed, seen: later(AT, 30) });
    expect(lastKnown(later30, listed)).toEqual({ was: later30, seen: later(AT, 30) });
    expect(lastKnown(listed, undefined, { id: "j1", updatedAt: "" })).toEqual({
      was: listed,
      seen: AT,
    });
    expect(lastKnown(null, null)).toEqual({});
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
    const all = [gone("Silent retreat"), waits("j2", "Lent"), waits("j3", "Retreat")];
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

  it("changed there during the outage, by a website clock behind the phone's: nothing newer is replaced (polish lane data)", async () => {
    await outage();
    expect(state().waiting).toMatchObject([
      { why: "missing", was: { title: "Retreat" }, seen: server.entries[0]!.updatedAt },
    ]);
    // The website's own clock: weeks behind the phone's (the test server's begins on December 1).
    server.revise(ID, { title: "Retreat at the abbey" });
    expect(Date.parse(server.entries[0]!.updatedAt)).toBeLessThan(Date.now());
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([{ title: "Retreat at the abbey" }]);
    expect(server.asked("PATCH")).toEqual([]);
    expect(findJournal(state(), ID)).toMatchObject({
      title: "Retreat at the abbey",
      waits: { is: "change", why: "changed" },
    });
    expect(state().waiting).toMatchObject([
      { fields: { title: "Silent retreat" }, base: { title: "Retreat" } },
    ]);
  });

  it("the phone's clock a month behind the website's: not changed there, the words go by themselves (polish lane data)", async () => {
    // Written anew with the phone's clock a month behind the website's.
    forgetJournals();
    phoneClockAt("2026-11-01T09:00:00.000Z");
    try {
      await refreshJournals();
      server.down = OFFLINE;
      await changing(ID, { title: "Silent retreat" });
      server.down = null;
      expect(state().waiting).toMatchObject([{ at: "2026-11-01T09:00:00.000Z" }]);
      await outage();
      await refreshJournals();
      await after();
      await sendWaitingJournals();
    } finally {
      jest.useRealTimers();
    }
    expect(server.entries).toMatchObject([
      { id: ID, title: "Silent retreat", body: "Quiet days." },
    ]);
    expect(server.asked("PATCH")).toEqual([`PATCH /me/journal/${ID}`]);
    expect(state().waiting).toEqual([]);
  });

  /**
   * As 1.4 kept it: the same copy without what this phone last had of the account; saved here by
   * the phone's clock at `at` (as it was, if not given).
   */
  const keptBy14 = (at?: (w: WaitingJournal) => string) =>
    useJournals.setState((s) => ({
      waiting: s.waiting.map(({ was: _was, seen: _seen, ...w }) => ({ ...w, at: at?.(w) ?? w.at })),
    }));
  /** The member's words, waiting for the member, as the account has the entry: nothing sent. */
  const choosing = (title: string, body: string) => {
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.asked("POST")).toEqual([]);
    expect(server.entries).toMatchObject([{ id: ID, title, body }]);
    // The page shows the account's words until the member has chosen (src/journal/unsent.ts).
    expect(findJournal(state(), ID)).toMatchObject({
      title,
      body,
      waits: { is: "change", why: "unsure" },
    });
    expect(state().waiting).toMatchObject([
      { id: ID, fields: { title: "Silent retreat" }, why: "unsure" },
    ]);
  };

  it("kept by 1.4, and in fact not changed there: not sent by itself; the member chooses (round 3)", async () => {
    await outage();
    keptBy14();
    // The website's time of the entry is weeks before the phone's of the saving here: that says
    // nothing (the phone's clock may be anything).
    expect(Date.parse(state().waiting[0]!.at)).toBeGreaterThan(
      Date.parse(server.entries[0]!.updatedAt),
    );
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    choosing("Retreat", "Quiet days.");
    // Try again, or a round of its own, still sends nothing: only the member's choice goes.
    expect(await sendJournal(ID)).toEqual({ id: ID, refused: { why: "unsure" } });
    await sendWaitingJournals();
    choosing("Retreat", "Quiet days.");
  });

  it("kept by 1.4, saved here an hour after the account's time, or changed there since: the same (round 3)", async () => {
    await outage();
    keptBy14(() => later(server.entries[0]!.updatedAt, 60));
    server.revise(ID, {
      title: "Retreat at the abbey",
      updatedAt: later(state().waiting[0]!.at, 5),
    });
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    choosing("Retreat at the abbey", "Quiet days.");
  });

  it("kept by 1.4 over a copy the website had changed since (verifier's probe): the website's words are not written over (round 3)", async () => {
    // On the website, before the outage: the body is rewritten; this phone does not read it.
    forgetJournals();
    await refreshJournals();
    server.revise(ID, { body: "Quiet days at the abbey, with the monks." });
    // The outage: the member changes only the title, over this phone's copy, behind the website's.
    server.down = OFFLINE;
    await changing(ID, { title: "Silent retreat" });
    server.down = null;
    await outage();
    keptBy14();
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    choosing("Retreat", "Quiet days at the abbey, with the monks.");
  });

  it("kept by 1.4, Save as a new journal pressed (asked for by its id): nothing is sent; the member chooses (round 3)", async () => {
    forgetJournals();
    await refreshJournals();
    server.revise(ID, { body: "Quiet days at the abbey, with the monks." });
    server.down = OFFLINE;
    await changing(ID, { title: "Silent retreat" });
    server.down = null;
    await outage();
    keptBy14();
    expect(await sendAgain(ID)).toEqual({ ok: false, failure: "unsure", id: ID });
    expect(server.log).toEqual([`GET /me/journal/${ID}`]);
    choosing("Retreat", "Quiet days at the abbey, with the monks.");
    // What the page says of it then: only what is known.
    expect(journalSaveFailure("unsure")).toBe("waits.unsure.journal");
  });

  it("kept by 1.4, then chosen: each of the member's choices goes, once (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshJournals();
    await after();
    // Keep my version as a new journal: the entry stays as the account has it.
    expect(await keepAsNew(ID)).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.asked("POST")).toEqual(["POST /me/journal"]);
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.entries).toMatchObject([
      { id: ID, title: "Retreat" },
      { title: "Silent retreat", body: "Quiet days." },
    ]);
    expect(state().waiting).toEqual([]);
  });

  it("kept by 1.4, then my version kept from its form, or let go of: only what the member chose (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshJournals();
    await after();
    // Open my version: the form has the member's words; Save there keeps them.
    const mine = state().waiting[0]!.fields;
    const now = findJournal(state(), ID)!;
    const saved = await saveJournal({
      ...{ entry: now, id: ID, goalId: null, key: ID },
      ...{ fields: mine, opened: mine },
    });
    expect(saved).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.asked("PATCH")).toEqual([`PATCH /me/journal/${ID}`]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
    expect(state().waiting).toEqual([]);
  });

  it("kept by 1.4, then Keep my version as a new journal from its form: a new one is made, once (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshJournals();
    await after();
    const mine = state().waiting[0]!.fields;
    const saved = await saveAsNew({
      ...{ entry: findJournal(state(), ID)!, id: ID, goalId: null, key: ID },
      ...{ fields: mine, opened: mine },
    });
    expect(saved).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.asked("POST")).toEqual(["POST /me/journal"]);
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.entries).toMatchObject([
      { id: ID, title: "Retreat" },
      { title: "Silent retreat" },
    ]);
    expect(state().waiting).toEqual([]);
  });

  it("kept by 1.4, then the version in the account kept: nothing is sent, and nothing waits (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshJournals();
    await after();
    discardMine(ID);
    expect(state().waiting).toEqual([]);
    expect(findJournal(state(), ID)).toMatchObject({ title: "Retreat" });
    expect(findJournal(state(), ID)).not.toHaveProperty("waits");
    expect(server.asked("PATCH")).toEqual([]);
    expect(server.asked("POST")).toEqual([]);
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

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), "server"],
    ["too many at once", TOO_MANY, "rate_limited"],
  ] as const)(
    "pressed while the look-up is refused for %s: it stays as it was, and says so (polish lane data)",
    async (_, refusal, failure) => {
      await outage();
      server.down = refusal;
      expect(await sendAgain(ID)).toEqual({ ok: false, failure, id: ID, asItWas: true });
      expect(server.log).toEqual([`GET /me/journal/${ID}`]);
      expect(findJournal(state(), ID)).toMatchObject({
        title: "Silent retreat",
        waits: { is: "new", why: "missing" },
      });
      // Pressed again once it answers: asked for by its id, the words arrive as a change.
      server.down = null;
      expect(await sendAgain(ID)).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
      expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
      expect(server.asked("POST")).toEqual([]);
    },
  );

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

  /**
   * Its form, opened while it waits as gone (Edit, or Open on its row): the member's words, with
   * Save as a new journal under them and Save in the bar, which both save what the form has
   * (src/journal/JournalForm.tsx). Round 4: they made it a new one, made anew under its id, which
   * the account that has it answered with the entry as it stood: the words were lost.
   */
  const fromItsForm = (changes: Partial<JournalFields> = {}) => {
    const mine = state().waiting[0]!.fields;
    return saveJournal({
      ...{ entry: findJournal(state(), ID)!, id: ID, goalId: null, key: ID },
      ...{ fields: { ...mine, ...changes }, opened: mine },
    });
  };

  it("saved from its form before the list was read: asked for by its id, the form's words arrive as a change (round 4)", async () => {
    await outage();
    expect(await fromItsForm({ body: "Quiet days, in silence." })).toMatchObject({
      ok: true,
      value: { title: "Silent retreat", body: "Quiet days, in silence." },
    });
    expect(server.log[0]).toBe(`GET /me/journal/${ID}`);
    expect(server.asked("POST")).toEqual([]);
    expect(server.asked("PATCH")).toEqual([`PATCH /me/journal/${ID}`]);
    expect(server.entries).toMatchObject([
      { id: ID, title: "Silent retreat", body: "Quiet days, in silence." },
    ]);
    expect(server.entries).toHaveLength(1);
    expect(state().waiting).toEqual([]);
    expect(findJournal(state(), ID)).not.toHaveProperty("waits");
  });

  it("kept by 1.4, saved from its form before the list was read: nothing is sent; the member chooses, with the form's words (round 4)", async () => {
    await outage();
    keptBy14();
    expect(await fromItsForm({ body: "Quiet days, in silence." })).toEqual({
      ok: false,
      failure: "unsure",
      id: ID,
    });
    expect(server.log).toEqual([`GET /me/journal/${ID}`]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Retreat", body: "Quiet days." }]);
    expect(findJournal(state(), ID)).toMatchObject({
      ...{ title: "Retreat", body: "Quiet days." },
      waits: { is: "change", why: "unsure" },
    });
    expect(state().waiting).toMatchObject([
      {
        id: ID,
        fields: { title: "Silent retreat", body: "Quiet days, in silence." },
        why: "unsure",
      },
    ]);
  });

  it("really gone, saved from its form: asked for by its id first, then made anew, once (round 4)", async () => {
    await outage();
    server.entries = [];
    expect(await fromItsForm()).toMatchObject({ ok: true, value: { title: "Silent retreat" } });
    expect(server.log).toEqual([`GET /me/journal/${ID}`, "POST /me/journal"]);
    expect(server.entries).toMatchObject([{ id: ID, title: "Silent retreat" }]);
    expect(state().waiting).toEqual([]);
  });

  it("saved from its form without the internet: it still waits as gone, with the form's words; nothing makes it anew under its id (round 4)", async () => {
    await outage();
    server.down = OFFLINE;
    expect(await fromItsForm({ body: "Quiet days, in silence." })).toEqual({
      ok: false,
      failure: "offline",
      id: ID,
    });
    expect(state().waiting).toMatchObject([
      {
        ...{ id: ID, why: "missing", base: null },
        fields: { title: "Silent retreat", body: "Quiet days, in silence." },
      },
    ]);
    expect(findJournal(state(), ID)).toMatchObject({
      ...{ title: "Silent retreat", body: "Quiet days, in silence." },
      waits: { is: "new", why: "missing" },
    });
    // Back online, a round leaves it to the list; read, the list makes it a change, and it goes.
    server.down = null;
    await sendWaitingJournals();
    expect(server.log.filter((l) => !l.startsWith("GET "))).toEqual([]);
    await refreshJournals();
    await after();
    await sendWaitingJournals();
    expect(server.entries).toMatchObject([
      { id: ID, title: "Silent retreat", body: "Quiet days, in silence." },
    ]);
    expect(server.entries).toHaveLength(1);
    expect(server.asked("POST")).toEqual([]);
    expect(state().waiting).toEqual([]);
  });

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), "server"],
    ["too many at once", TOO_MANY, "rate_limited"],
  ] as const)(
    "saved from its form while the look-up is refused for %s: it stays as it was, with the form's words (round 4)",
    async (_, refusal, failure) => {
      await outage();
      server.down = refusal;
      expect(await fromItsForm({ body: "Quiet days, in silence." })).toEqual({
        ...{ ok: false, failure, id: ID },
        asItWas: true,
      });
      expect(server.log).toEqual([`GET /me/journal/${ID}`]);
      expect(state().waiting).toMatchObject([
        { id: ID, why: "missing", base: null, fields: { body: "Quiet days, in silence." } },
      ]);
    },
  );

  /**
   * Round 5 (the verifier's probe): saved from its form, it is still a change of what it was
   * written over (`was`), which the form's words do not replace (the store's rewrite). Without
   * it, the entry as the account has it now stood for that, and the words changed there
   * meanwhile went back as the member's own: the website's newer body was overwritten.
   */
  it("saved from its form after the website changed its body: the member's title and the website's body both stand (round 5)", async () => {
    await outage();
    server.bodies = [];
    server.revise(ID, { body: "Quiet days at the abbey." });
    const changed = server.entries[0]!.updatedAt;
    expect(await fromItsForm()).toMatchObject({
      ok: true,
      value: { title: "Silent retreat", body: "Quiet days at the abbey." },
    });
    expect(server.log).toEqual([`GET /me/journal/${ID}`, `PATCH /me/journal/${ID}`]);
    // Only what was written here goes, over the entry as the account has it now.
    expect(server.sent("PATCH", `/me/journal/${ID}`)).toEqual([
      { title: "Silent retreat", baseUpdatedAt: changed },
    ]);
    expect(server.entries).toMatchObject([
      { id: ID, title: "Silent retreat", body: "Quiet days at the abbey." },
    ]);
    expect(server.entries).toHaveLength(1);
    expect(state().waiting).toEqual([]);
    expect(findJournal(state(), ID)).toMatchObject({
      title: "Silent retreat",
      body: "Quiet days at the abbey.",
    });
    expect(findJournal(state(), ID)).not.toHaveProperty("waits");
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

  it("changed there during the outage, by a website clock behind the phone's: nothing newer is replaced (polish lane data)", async () => {
    await outage();
    server.reword(ID, { title: "Fast on Fridays" });
    expect(Date.parse(server.goal(ID)!.updatedAt)).toBeLessThan(Date.now());
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    expect(server.rows[0]).toMatchObject({ title: "Fast on Fridays", description: "Fridays" });
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([]);
    expect(here(ID)).toMatchObject({ waits: { is: "change", why: "changed" } });
    expect(state().waiting).toMatchObject([
      { fields: { title: "Fast in Lent" }, base: { title: "Fast" } } as WaitingGoal,
    ]);
  });

  /** As 1.4 kept it: without what this phone last had of the account; saved at `at`, if given. */
  const keptBy14 = (at?: (w: WaitingGoal) => string) =>
    useGoals.setState((s) => ({
      waiting: s.waiting.map(({ was: _was, seen: _seen, ...w }) => ({ ...w, at: at?.(w) ?? w.at })),
    }));

  /** The member's words, waiting for the member, as the account has the goal: nothing sent. */
  const choosing = (title: string, description: string) => {
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([]);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({ id: ID, title, description, status: "active" });
    // The page shows the account's words until the member has chosen (src/goals/unsent.ts).
    expect(here(ID)).toMatchObject({ title, description, waits: { is: "change", why: "unsure" } });
    expect(state().waiting).toMatchObject([
      { id: ID, fields: { title: "Fast in Lent" }, why: "unsure" } as WaitingGoal,
    ]);
  };

  it("kept by 1.4, and in fact not changed there: its words are not sent by themselves; the member chooses (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    choosing("Fast", "Fridays");
    // Its new step is no change of anything there: it is in the goal, once.
    expect(server.rows[0]!.checklist).toMatchObject([{ label: "Fish" }, { label: "Bread" }]);
  });

  it("kept by 1.4, saved here an hour after the account's time: the same (round 3)", async () => {
    await outage();
    keptBy14(() => later(server.goal(ID)!.updatedAt, 60));
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    choosing("Fast", "Fridays");
  });

  it("kept by 1.4 over a copy the website had changed since (verifier's probe): the website's words are not written over (round 3)", async () => {
    forgetGoals();
    await refreshGoals("current");
    // On the website, before the outage: the description is rewritten; this phone does not read it.
    server.reword(ID, { description: "Fridays and Wednesdays in Lent" });
    server.down = OFFLINE;
    await changing(ID, { title: "Fast in Lent" });
    server.down = null;
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    choosing("Fast", "Fridays and Wednesdays in Lent");
  });

  it("kept by 1.4, Save as a new goal pressed (asked for by its id): nothing is sent; the member chooses (round 3)", async () => {
    forgetGoals();
    await refreshGoals("current");
    server.reword(ID, { description: "Fridays and Wednesdays in Lent" });
    server.down = OFFLINE;
    await changing(ID, { title: "Fast in Lent" });
    server.down = null;
    await outage();
    keptBy14();
    expect(await sendGoalAgain(ID)).toEqual({ ok: false, failure: "unsure", id: ID });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    choosing("Fast", "Fridays and Wednesdays in Lent");
    expect(goalSaveFailure("unsure")).toBe("waits.unsure.goal");
  });

  it("kept by 1.4: Complete waits for the member's choice too, and says only what is known (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    expect(await completeGoal(ID)).toEqual({ ok: false, failure: "unsure" });
    expect(actionFailure("unsure")).toBe("waits.unsure.goal");
    expect(server.asked("POST", `/me/goals/${ID}/complete`)).toEqual([]);
    choosing("Fast", "Fridays");
  });

  it("kept by 1.4, then Keep my version: the member's words go, once (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    expect(await keepMine(ID)).toMatchObject({ ok: true, value: { title: "Fast in Lent" } });
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([`PATCH /me/goals/${ID}`]);
    expect(server.rows[0]).toMatchObject({ title: "Fast in Lent", description: "Fridays" });
    expect(state().waiting).toEqual([]);
    expect(here(ID)).not.toHaveProperty("waits");
  });

  it("kept by 1.4, then Keep my version from its form: the form's words go, once (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    // The form opens with the member's words (src/goals/GoalForm.tsx).
    const mine = fieldsOf(state().waiting[0]!.fields);
    const saved = await saveMine({
      fields: mine,
      opened: mine,
      goal: here(ID),
      id: ID,
      completed: false,
    });
    expect(saved).toMatchObject({ ok: true, value: { title: "Fast in Lent" } });
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([`PATCH /me/goals/${ID}`]);
    expect(server.rows[0]).toMatchObject({ title: "Fast in Lent", description: "Fridays" });
    expect(state().waiting).toEqual([]);
  });

  it("kept by 1.4, then Keep the version in your account: nothing is sent, and nothing waits (round 3)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    server.log = [];
    discardMyGoal(ID);
    expect(state().waiting).toEqual([]);
    expect(here(ID)).toMatchObject({ title: "Fast", description: "Fridays" });
    expect(here(ID)).not.toHaveProperty("waits");
    expect(server.log).toEqual([]);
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

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), "server"],
    ["too many at once", TOO_MANY, "rate_limited"],
  ] as const)(
    "pressed while the look-up is refused for %s: it stays as it was, and says so (polish lane data)",
    async (_, refusal, failure) => {
      await outage();
      server.down = refusal;
      expect(await sendGoalAgain(ID)).toEqual({ ok: false, failure, id: ID, asItWas: true });
      expect(server.log).toEqual([`GET /me/goals/${ID}`]);
      expect(here(ID)).toMatchObject({
        title: "Fast in Lent",
        waits: { is: "new", why: "missing" },
      });
      expect(useGoals.getState().waiting).toMatchObject([{ id: ID, why: "missing" }]);
      server.down = null;
      expect(await sendGoalAgain(ID)).toMatchObject({ ok: true });
      expect(server.rows).toHaveLength(1);
      expect(server.rows[0]).toMatchObject({ title: "Fast in Lent" });
      expect(server.asked("POST", "/me/goals")).toEqual([]);
    },
  );

  /**
   * Its form, opened while it waits as gone (Edit): the member's words, with Save as a new goal
   * under them and Save, which both save what the form has (src/goals/GoalForm.tsx). Round 4:
   * they made it a new one, made anew under its id, which the account that has it answered with
   * the goal as it stood: its new step went in, its words were lost.
   */
  const fromItsForm = (changes: Partial<GoalFields> = {}) => {
    const mine = fieldsOf(state().waiting[0]!.fields);
    const fields = { ...mine, ...changes };
    return saveGoal({ fields, opened: mine, goal: here(ID), id: ID, completed: false });
  };

  it("saved from its form before the list was read: asked for by its id, the form's words and its new step arrive (round 4)", async () => {
    await outage();
    expect(await fromItsForm({ description: "Fridays in Lent" })).toMatchObject({
      ok: true,
      value: { title: "Fast in Lent", description: "Fridays in Lent" },
    });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([`PATCH /me/goals/${ID}`]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent", description: "Fridays in Lent" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(state().waiting).toEqual([]);
    expect(state().waitingSteps).toEqual([]);
    expect(here(ID)).not.toHaveProperty("waits");
  });

  it("kept by 1.4, saved from its form before the list was read: its words are not sent; the member chooses, with the form's words (round 4)", async () => {
    await outage();
    keptBy14();
    expect(await fromItsForm({ description: "Fridays in Lent" })).toEqual({
      ok: false,
      failure: "unsure",
      id: ID,
    });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([]);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({ id: ID, title: "Fast", description: "Fridays" });
    expect(here(ID)).toMatchObject({
      ...{ title: "Fast", description: "Fridays" },
      waits: { is: "change", why: "unsure" },
    });
    expect(state().waiting).toMatchObject([
      {
        ...{ id: ID, why: "unsure" },
        fields: { title: "Fast in Lent", description: "Fridays in Lent" },
      } as WaitingGoal,
    ]);
  });

  it("really gone, saved from its form: asked for by its id first, then made anew with its steps, once (round 4)", async () => {
    await outage();
    server.rows = [];
    expect(await fromItsForm()).toMatchObject({ ok: true, value: { title: "Fast in Lent" } });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    expect(server.asked("POST", "/me/goals")).toEqual(["POST /me/goals"]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(state().waiting).toEqual([]);
  });

  it("saved from its form without the internet: it still waits as gone, with the form's words; nothing makes it anew under its id (round 4)", async () => {
    await outage();
    server.down = OFFLINE;
    expect(await fromItsForm({ description: "Fridays in Lent" })).toEqual({
      ok: false,
      failure: "offline",
      id: ID,
    });
    expect(state().waiting).toMatchObject([
      {
        ...{ id: ID, why: "missing", base: null },
        fields: { title: "Fast in Lent", description: "Fridays in Lent" },
      } as WaitingGoal,
    ]);
    expect(here(ID)).toMatchObject({
      ...{ title: "Fast in Lent", description: "Fridays in Lent" },
      waits: { is: "new", why: "missing" },
    });
    // Back online, a round leaves it to the list; read, the list makes it a change, and it goes.
    server.down = null;
    await sendWaitingGoals();
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    await refreshGoals("current");
    await after();
    await sendWaitingGoals();
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent", description: "Fridays in Lent" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(state().waiting).toEqual([]);
  });

  it.each([
    ["a fault of the server", new ApiError("server_error", 500), "server"],
    ["too many at once", TOO_MANY, "rate_limited"],
  ] as const)(
    "saved from its form while the look-up is refused for %s: it stays as it was, with the form's words (round 4)",
    async (_, refusal, failure) => {
      await outage();
      server.down = refusal;
      expect(await fromItsForm({ description: "Fridays in Lent" })).toEqual({
        ...{ ok: false, failure, id: ID },
        asItWas: true,
      });
      expect(server.log).toEqual([`GET /me/goals/${ID}`]);
      expect(state().waiting).toMatchObject([
        { id: ID, why: "missing", base: null, fields: { description: "Fridays in Lent" } },
      ] as WaitingGoal[]);
    },
  );

  it("kept by 1.4: Archive goes, and the member's words still wait with what is known (round 4)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    expect(await setArchived(ID, true)).toMatchObject({ ok: true });
    expect(server.asked("POST", `/me/goals/${ID}/archive`)).toHaveLength(1);
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([]);
    expect(server.rows[0]).toMatchObject({ title: "Fast", description: "Fridays" });
    expect(server.rows[0]!.status).toBe("archived");
    expect(here(ID)).toMatchObject({
      ...{ title: "Fast", status: "archived" },
      waits: { is: "change", why: "unsure" },
    });
    expect(state().waiting).toMatchObject([
      { id: ID, fields: { title: "Fast in Lent" }, why: "unsure" } as WaitingGoal,
    ]);
  });

  it("kept by 1.4, changed there and read again before Keep my version from its form: the member's choice stands, and is not asked again (round 4)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    // On the website, after the list was read: the title is changed again; the phone reads it.
    server.reword(ID, { title: "Fast on Fridays" });
    await refreshGoals("current");
    await after();
    expect(here(ID)).toMatchObject({
      title: "Fast on Fridays",
      waits: { is: "change", why: "unsure" },
    });
    // The form opens with the member's words (src/goals/GoalForm.tsx): Keep my version there.
    const mine = fieldsOf(state().waiting[0]!.fields);
    const saved = await saveMine({
      fields: mine,
      opened: mine,
      goal: here(ID),
      id: ID,
      completed: false,
    });
    expect(saved).toMatchObject({ ok: true, value: { title: "Fast in Lent" } });
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([`PATCH /me/goals/${ID}`]);
    expect(server.rows[0]).toMatchObject({ title: "Fast in Lent", description: "Fridays" });
    expect(state().waiting).toEqual([]);
    expect(here(ID)).not.toHaveProperty("waits");
  });

  /**
   * Round 5: the goal's own Save, at the top of its form, while its copy waits for the member
   * ("unsure", kept by 1.4 and listed again), as a journal's (`kept by 1.4, then my version kept
   * from its form…`): the member has chosen. It is no copy taken for gone any more, so it is not
   * asked for again, nor held for the member's choice: the form's words go.
   */
  it("kept by 1.4, then the form's words saved with Save at its top: they go, once, as a change (round 5)", async () => {
    await outage();
    keptBy14();
    await refreshGoals("current");
    await after();
    expect(state().waiting).toMatchObject([{ id: ID, why: "unsure" } as WaitingGoal]);
    server.log = [];
    expect(await fromItsForm({ description: "Fridays in Lent" })).toMatchObject({
      ok: true,
      value: { title: "Fast in Lent", description: "Fridays in Lent" },
    });
    expect(server.asked("PATCH", `/me/goals/${ID}`)).toEqual([`PATCH /me/goals/${ID}`]);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent", description: "Fridays in Lent" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(state().waiting).toEqual([]);
    expect(here(ID)).not.toHaveProperty("waits");
  });

  /**
   * Round 5 (the verifier's probe), as for a journal: saved from its form, it is still a change
   * of what it was written over (`was`). Without it, the goal as the account has it now stood
   * for that, and its description, changed on the website meanwhile, went back as the member's.
   */
  it("saved from its form after the website changed its description: the member's title and the website's description both stand (round 5)", async () => {
    await outage();
    server.reword(ID, { description: "Fridays at the abbey" });
    expect(await fromItsForm()).toMatchObject({
      ok: true,
      value: { title: "Fast in Lent", description: "Fridays at the abbey" },
    });
    expect(server.log[0]).toBe(`GET /me/goals/${ID}`);
    expect(server.asked("POST", "/me/goals")).toEqual([]);
    // Only what was written here goes, over the goal as the account has it now.
    expect(server.sent("PATCH", `/me/goals/${ID}`)).toEqual([
      { title: "Fast in Lent", baseUpdatedAt: expect.any(String) },
    ]);
    expect(server.rows).toHaveLength(1);
    expect(server.rows[0]).toMatchObject({
      ...{ id: ID, title: "Fast in Lent", description: "Fridays at the abbey" },
      checklist: [{ label: "Fish" }, { label: "Bread" }],
    });
    expect(state().waiting).toEqual([]);
    expect(state().waitingSteps).toEqual([]);
    expect(here(ID)).toMatchObject({ title: "Fast in Lent", description: "Fridays at the abbey" });
    expect(here(ID)).not.toHaveProperty("waits");
  });
});

describe("words for what was pressed without an answer", () => {
  it("say that it needs the internet, in the words there are (waits.needsInternet)", () => {
    expect(commonReason("offline", true)).toBe("waits.needsInternet");
    expect(journalSaveFailure("offline", true)).toBe("waits.needsInternet");
    expect(goalSaveFailure("offline", true)).toBe("waits.needsInternet");
  });

  it("while the phone is online, that Via Fidei is not answering, never the internet (round 4, round 2)", () => {
    expect(commonReason("offline", false)).toBe("noAnswer.nothingChanged");
    expect(journalSaveFailure("offline", false)).toBe("noAnswer.nothingChanged");
    expect(goalSaveFailure("offline", false)).toBe("noAnswer.nothingChanged");
    expect(pressReason("offline", false)).toBe("noAnswer.nothingChanged");
  });

  it("pressReason: the internet only for no answer; the words there are for the refusals", () => {
    expect(pressReason("offline", true)).toBe("waits.needsInternet");
    expect(pressReason("rate_limited")).toBe("error.tooManyChanges");
    expect(pressReason("server")).toBe("error.generic");
    expect(pressReason("invalid")).toBe("error.generic");
  });

  it("leftAsItWas: no answer, or a look-up refused; not a refusal of what was sent", () => {
    expect(leftAsItWas({ ok: false, failure: "offline", id: "j1" })).toBe(true);
    expect(leftAsItWas({ ok: false, failure: "server", id: "j1", asItWas: true })).toBe(true);
    expect(leftAsItWas({ ok: false, failure: "rate_limited", id: "j1", asItWas: true })).toBe(true);
    expect(leftAsItWas({ ok: false, failure: "server", id: "j1" })).toBe(false);
    expect(leftAsItWas({ ok: false, failure: "signed_out" })).toBe(false);
    expect(leftAsItWas({ ok: true, value: null })).toBe(false);
  });
});
